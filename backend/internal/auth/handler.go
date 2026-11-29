package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/mail"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/go-sql-driver/mysql"
	"querio/backend/internal/config"
)

const sessionCookieName = "querio_session"

type Handler struct {
	db                *sql.DB
	cfg               config.Config
	dummyPasswordHash string
}

type User struct {
	ID          int64     `json:"id"`
	Email       string    `json:"email"`
	DisplayName string    `json:"display_name"`
	Role        string    `json:"role"`
	CreatedAt   time.Time `json:"created_at"`
}

type registerRequest struct {
	Email       string `json:"email"`
	DisplayName string `json:"display_name"`
	Password    string `json:"password"`
}

type loginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type sessionUserContextKey struct{}

// RequireRole protects a handler with the current server-side session and role.
func (h *Handler) RequireRole(role string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		user, err := h.sessionUser(r)
		if err != nil {
			h.clearSessionCookie(w)
			writeError(w, http.StatusUnauthorized, "unauthenticated", "Sign in to continue.")
			return
		}
		if user.Role != role {
			writeError(w, http.StatusForbidden, "forbidden", "You do not have access to this resource.")
			return
		}
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), sessionUserContextKey{}, user)))
	})
}

// SessionUser returns the authenticated account attached by RequireRole.
func SessionUser(ctx context.Context) (User, bool) {
	user, ok := ctx.Value(sessionUserContextKey{}).(User)
	return user, ok
}

// BootstrapAdmin creates the first administrator. It fails if the email already exists.
func BootstrapAdmin(ctx context.Context, db *sql.DB, email, displayName, password string) error {
	email = normalizeEmail(email)
	displayName = strings.TrimSpace(displayName)
	if err := validateEmail(email); err != nil {
		return err
	}
	if count := utf8.RuneCountInString(displayName); count < 2 || count > 80 {
		return errors.New("display name must be between 2 and 80 characters")
	}
	if len(password) < 12 || len(password) > 128 {
		return errors.New("password must be between 12 and 128 bytes")
	}
	var admins int
	if err := db.QueryRowContext(ctx, "SELECT COUNT(*) FROM users WHERE role = 'admin'").Scan(&admins); err != nil {
		return errors.New("unable to check for an existing administrator")
	}
	if admins > 0 {
		return errors.New("an administrator already exists; bootstrap is only for initial setup")
	}
	hash, err := hashPassword(password)
	if err != nil {
		return err
	}
	_, err = db.ExecContext(ctx, "INSERT INTO users (email, display_name, password_hash, role) VALUES (?, ?, ?, 'admin')", email, displayName, hash)
	if err != nil {
		var mysqlErr *mysql.MySQLError
		if errors.As(err, &mysqlErr) && mysqlErr.Number == 1062 {
			return errors.New("an account with that email already exists; bootstrap does not modify existing accounts")
		}
		return errors.New("unable to create the administrator account")
	}
	return nil
}

func NewHandler(db *sql.DB, cfg config.Config) *Handler {
	dummyHash, _ := hashPassword("querio-unmatched-account-password")
	return &Handler{db: db, cfg: cfg, dummyPasswordHash: dummyHash}
}

func (h *Handler) Ping(ctx context.Context) error {
	return h.db.PingContext(ctx)
}

func (h *Handler) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("POST /api/v1/auth/register", h.register)
	mux.HandleFunc("POST /api/v1/auth/login", h.login)
	mux.HandleFunc("POST /api/v1/auth/logout", h.logout)
	mux.HandleFunc("GET /api/v1/users/me", h.currentUser)
}

func (h *Handler) register(w http.ResponseWriter, r *http.Request) {
	if !h.checkOrigin(w, r) {
		return
	}
	var input registerRequest
	if !decodeJSON(w, r, &input) {
		return
	}
	input.Email = normalizeEmail(input.Email)
	input.DisplayName = strings.TrimSpace(input.DisplayName)
	if err := validateEmail(input.Email); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_email", err.Error())
		return
	}
	if runeCount := utf8.RuneCountInString(input.DisplayName); runeCount < 2 || runeCount > 80 {
		writeError(w, http.StatusBadRequest, "invalid_display_name", "Display name must be between 2 and 80 characters.")
		return
	}
	if !validPasswordPolicy(input.Password) {
		writeError(w, http.StatusBadRequest, "invalid_password", "Password must be at least 6 characters, no more than 128 bytes, and include an uppercase letter, a lowercase letter, and a special character.")
		return
	}
	passwordHash, err := hashPassword(input.Password)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to create account.")
		return
	}
	result, err := h.db.ExecContext(r.Context(),
		"INSERT INTO users (email, display_name, password_hash) VALUES (?, ?, ?)",
		input.Email, input.DisplayName, passwordHash,
	)
	if err != nil {
		var mysqlErr *mysql.MySQLError
		if errors.As(err, &mysqlErr) && mysqlErr.Number == 1062 {
			writeError(w, http.StatusConflict, "email_unavailable", "An account with that email already exists.")
			return
		}
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to create account.")
		return
	}
	userID, err := result.LastInsertId()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to create account.")
		return
	}
	user, err := h.getUserByID(r.Context(), userID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to create account.")
		return
	}
	if err := h.startSession(w, r, user.ID); err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Account created, but sign-in could not be started. Please log in.")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"user": user})
}

func (h *Handler) login(w http.ResponseWriter, r *http.Request) {
	if !h.checkOrigin(w, r) {
		return
	}
	var input loginRequest
	if !decodeJSON(w, r, &input) {
		return
	}
	email := normalizeEmail(input.Email)
	if err := validateEmail(email); err != nil || len(input.Password) == 0 || len(input.Password) > 128 {
		writeError(w, http.StatusUnauthorized, "invalid_credentials", "Email or password is incorrect.")
		return
	}
	var user User
	var passwordHash string
	err := h.db.QueryRowContext(r.Context(),
		"SELECT id, email, display_name, role, created_at, password_hash FROM users WHERE email = ?",
		email,
	).Scan(&user.ID, &user.Email, &user.DisplayName, &user.Role, &user.CreatedAt, &passwordHash)
	if err != nil {
		_ = verifyPassword(h.dummyPasswordHash, input.Password)
		writeError(w, http.StatusUnauthorized, "invalid_credentials", "Email or password is incorrect.")
		return
	}
	if !verifyPassword(passwordHash, input.Password) {
		writeError(w, http.StatusUnauthorized, "invalid_credentials", "Email or password is incorrect.")
		return
	}
	if err := h.startSession(w, r, user.ID); err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to start a session.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"user": user})
}

func (h *Handler) logout(w http.ResponseWriter, r *http.Request) {
	if !h.checkOrigin(w, r) {
		return
	}
	if cookie, err := r.Cookie(sessionCookieName); err == nil && cookie.Value != "" {
		_, _ = h.db.ExecContext(r.Context(), "DELETE FROM auth_sessions WHERE token_hash = ?", sessionHash(cookie.Value))
	}
	h.clearSessionCookie(w)
	writeJSON(w, http.StatusOK, map[string]string{"status": "signed_out"})
}

func (h *Handler) currentUser(w http.ResponseWriter, r *http.Request) {
	user, err := h.sessionUser(r)
	if err != nil {
		h.clearSessionCookie(w)
		writeError(w, http.StatusUnauthorized, "unauthenticated", "Sign in to continue.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"user": user})
}

func (h *Handler) sessionUser(r *http.Request) (User, error) {
	cookie, err := r.Cookie(sessionCookieName)
	if err != nil || cookie.Value == "" {
		return User{}, errors.New("missing session")
	}
	var user User
	err = h.db.QueryRowContext(r.Context(), `
		SELECT u.id, u.email, u.display_name, u.role, u.created_at
		FROM users u JOIN auth_sessions s ON s.user_id = u.id
		WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP(6)
	`, sessionHash(cookie.Value)).Scan(&user.ID, &user.Email, &user.DisplayName, &user.Role, &user.CreatedAt)
	if err != nil {
		return User{}, errors.New("invalid session")
	}
	return user, nil
}

func (h *Handler) startSession(w http.ResponseWriter, r *http.Request, userID int64) error {
	tokenBytes := make([]byte, 32)
	if _, err := rand.Read(tokenBytes); err != nil {
		return err
	}
	token := base64.RawURLEncoding.EncodeToString(tokenBytes)
	expiresAt := time.Now().UTC().Add(time.Duration(h.cfg.SessionHours) * time.Hour)
	if _, err := h.db.ExecContext(r.Context(),
		"INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
		sessionHash(token), userID, expiresAt,
	); err != nil {
		return err
	}
	http.SetCookie(w, &http.Cookie{
		Name: sessionCookieName, Value: token, Path: "/api/v1", Expires: expiresAt,
		MaxAge: h.cfg.SessionHours * 60 * 60, HttpOnly: true, Secure: h.cfg.CookieSecure,
		SameSite: http.SameSiteLaxMode,
	})
	return nil
}

func (h *Handler) clearSessionCookie(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{
		Name: sessionCookieName, Value: "", Path: "/api/v1", MaxAge: -1,
		Expires: time.Unix(0, 0), HttpOnly: true, Secure: h.cfg.CookieSecure,
		SameSite: http.SameSiteLaxMode,
	})
}

func (h *Handler) checkOrigin(w http.ResponseWriter, r *http.Request) bool {
	if r.Header.Get("Origin") != h.cfg.AllowedOrigin {
		writeError(w, http.StatusForbidden, "origin_not_allowed", "Request origin is not allowed.")
		return false
	}
	return true
}

func (h *Handler) getUserByID(ctx context.Context, id int64) (User, error) {
	var user User
	err := h.db.QueryRowContext(ctx,
		"SELECT id, email, display_name, role, created_at FROM users WHERE id = ?", id,
	).Scan(&user.ID, &user.Email, &user.DisplayName, &user.Role, &user.CreatedAt)
	return user, err
}

func normalizeEmail(value string) string { return strings.ToLower(strings.TrimSpace(value)) }

func validateEmail(value string) error {
	if len(value) > 254 || strings.ContainsAny(value, "\r\n\x00") {
		return errors.New("Enter a valid email address.")
	}
	address, err := mail.ParseAddress(value)
	if err != nil || address.Address != value {
		return errors.New("Enter a valid email address.")
	}
	return nil
}

func sessionHash(token string) string {
	hash := sha256.Sum256([]byte(token))
	return hex.EncodeToString(hash[:])
}

func decodeJSON(w http.ResponseWriter, r *http.Request, target any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, 16*1024)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "Request body must be valid JSON.")
		return false
	}
	if err := decoder.Decode(&struct{}{}); err != io.EOF {
		writeError(w, http.StatusBadRequest, "invalid_request", "Request body must contain one JSON object.")
		return false
	}
	return true
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, map[string]string{"error": code, "message": message})
}
