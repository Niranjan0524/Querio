package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"net/mail"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
	"querio/backend/internal/config"
	"querio/backend/internal/database"
)

const sessionCookieName = "querio_session"

type Handler struct {
	db                *mongo.Database
	cfg               config.Config
	dummyPasswordHash string
}

type User struct {
	ID          string    `json:"id"`
	Email       string    `json:"email"`
	DisplayName string    `json:"display_name"`
	Role        string    `json:"role"`
	CreatedAt   time.Time `json:"created_at"`
}

type userDocument struct {
	ID           primitive.ObjectID `bson:"_id,omitempty"`
	Email        string             `bson:"email"`
	DisplayName  string             `bson:"display_name"`
	PasswordHash string             `bson:"password_hash"`
	Role         string             `bson:"role"`
	CreatedAt    time.Time          `bson:"created_at"`
	UpdatedAt    time.Time          `bson:"updated_at"`
}

type sessionDocument struct {
	TokenHash string             `bson:"token_hash"`
	UserID    primitive.ObjectID `bson:"user_id"`
	ExpiresAt time.Time          `bson:"expires_at"`
	CreatedAt time.Time          `bson:"created_at"`
}

type authRateLimitDocument struct {
	Count int64 `bson:"count"`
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

func publicUser(doc userDocument) User {
	return User{ID: doc.ID.Hex(), Email: doc.Email, DisplayName: doc.DisplayName, Role: doc.Role, CreatedAt: doc.CreatedAt}
}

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

// RequireUser protects a handler with the current server-side session.
func (h *Handler) RequireUser(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && !h.checkOrigin(w, r) {
			return
		}
		user, err := h.sessionUser(r)
		if err != nil {
			h.clearSessionCookie(w)
			writeError(w, http.StatusUnauthorized, "unauthenticated", "Sign in to continue.")
			return
		}
		if expectedUser := r.Header.Get("X-Querio-Expected-User"); expectedUser != "" && expectedUser != user.ID {
			writeError(w, http.StatusConflict, "session_changed", "The active account changed. Refresh and try again.")
			return
		}
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), sessionUserContextKey{}, user)))
	})
}

func SessionUser(ctx context.Context) (User, bool) {
	user, ok := ctx.Value(sessionUserContextKey{}).(User)
	return user, ok
}

func BootstrapAdmin(ctx context.Context, store *database.Store, email, displayName, password string) error {
	email, displayName = normalizeEmail(email), strings.TrimSpace(displayName)
	if err := validateEmail(email); err != nil {
		return err
	}
	if n := utf8.RuneCountInString(displayName); n < 2 || n > 80 {
		return errors.New("display name must be between 2 and 80 characters")
	}
	if !validPasswordPolicy(password) {
		return errors.New("password must contain at least 15 characters and no more than 128 bytes")
	}
	users := store.DB.Collection("users")
	count, err := users.CountDocuments(ctx, bson.M{"role": "admin"})
	if err != nil {
		return errors.New("unable to check for an existing administrator")
	}
	if count > 0 {
		return errors.New("an administrator already exists; bootstrap is only for initial setup")
	}
	hash, err := hashPassword(password)
	if err != nil {
		return err
	}
	now := time.Now().UTC()
	_, err = users.InsertOne(ctx, userDocument{Email: email, DisplayName: displayName, PasswordHash: hash, Role: "admin", CreatedAt: now, UpdatedAt: now})
	if mongo.IsDuplicateKeyError(err) {
		return errors.New("an account with that email already exists; bootstrap does not modify existing accounts")
	}
	if err != nil {
		return errors.New("unable to create the administrator account")
	}
	return nil
}

func NewHandler(store *database.Store, cfg config.Config) *Handler {
	dummyHash, _ := hashPassword("querio-unmatched-account-password")
	return &Handler{db: store.DB, cfg: cfg, dummyPasswordHash: dummyHash}
}

func (h *Handler) Ping(ctx context.Context) error { return h.db.Client().Ping(ctx, nil) }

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
	input.Email, input.DisplayName = normalizeEmail(input.Email), strings.TrimSpace(input.DisplayName)
	if !h.allowAuthAttempt(w, r, "register", input.Email) {
		return
	}
	if err := validateEmail(input.Email); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_email", err.Error())
		return
	}
	if n := utf8.RuneCountInString(input.DisplayName); n < 2 || n > 80 {
		writeError(w, http.StatusBadRequest, "invalid_display_name", "Display name must be between 2 and 80 characters.")
		return
	}
	if !validPasswordPolicy(input.Password) {
		writeError(w, http.StatusBadRequest, "invalid_password", "Use a passphrase with at least 15 characters and no more than 128 bytes.")
		return
	}
	hash, err := hashPassword(input.Password)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to create account.")
		return
	}
	now := time.Now().UTC()
	doc := userDocument{Email: input.Email, DisplayName: input.DisplayName, PasswordHash: hash, Role: "user", CreatedAt: now, UpdatedAt: now}
	result, err := h.db.Collection("users").InsertOne(r.Context(), doc)
	if mongo.IsDuplicateKeyError(err) {
		writeError(w, http.StatusConflict, "email_unavailable", "An account with that email already exists.")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to create account.")
		return
	}
	doc.ID, _ = result.InsertedID.(primitive.ObjectID)
	user := publicUser(doc)
	if err := h.startSession(w, r, doc.ID); err != nil {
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
	if !h.allowAuthAttempt(w, r, "login", email) {
		return
	}
	if validateEmail(email) != nil || len(input.Password) == 0 || len(input.Password) > 128 {
		writeError(w, http.StatusUnauthorized, "invalid_credentials", "Email or password is incorrect.")
		return
	}
	var doc userDocument
	err := h.db.Collection("users").FindOne(r.Context(), bson.M{"email": email}).Decode(&doc)
	if err != nil || !verifyPassword(doc.PasswordHash, input.Password) {
		_ = verifyPassword(h.dummyPasswordHash, input.Password)
		writeError(w, http.StatusUnauthorized, "invalid_credentials", "Email or password is incorrect.")
		return
	}
	if err := h.startSession(w, r, doc.ID); err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to start a session.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"user": publicUser(doc)})
}

// allowAuthAttempt enforces shared fixed-window limits using MongoDB, so limits
// apply across API instances. The identifier is hashed before it is persisted.
func (h *Handler) allowAuthAttempt(w http.ResponseWriter, r *http.Request, action, email string) bool {
	const window = 15 * time.Minute
	now := time.Now().UTC()
	windowStart := now.Truncate(window)
	windowEnd := windowStart.Add(window)
	identifiers := []struct {
		kind  string
		value string
		limit int64
	}{{kind: "ip", value: remoteIP(r, h.cfg.TrustProxy), limit: 30}}
	if email != "" {
		identifiers = append(identifiers, struct {
			kind  string
			value string
			limit int64
		}{kind: "email", value: email, limit: 8})
	}

	for _, identifier := range identifiers {
		key := sessionHash(action + ":" + identifier.kind + ":" + identifier.value + ":" + windowStart.Format(time.RFC3339))
		var count authRateLimitDocument
		filter := bson.M{"_id": key}
		update := bson.M{
			"$inc":         bson.M{"count": 1},
			"$setOnInsert": bson.M{"expires_at": windowEnd.Add(window).UTC()},
		}
		err := h.db.Collection("auth_rate_limits").FindOneAndUpdate(r.Context(), filter, update,
			options.FindOneAndUpdate().SetUpsert(true).SetReturnDocument(options.After)).Decode(&count)
		if err != nil {
			writeError(w, http.StatusServiceUnavailable, "rate_limit_unavailable", "Sign-in is temporarily unavailable. Please try again shortly.")
			return false
		}
		if count.Count > identifier.limit {
			retryAfter := int(time.Until(windowEnd).Seconds())
			if retryAfter < 1 {
				retryAfter = 1
			}
			w.Header().Set("Retry-After", strconv.Itoa(retryAfter))
			writeError(w, http.StatusTooManyRequests, "rate_limited", "Too many account requests. Please wait before trying again.")
			return false
		}
	}
	return true
}

func remoteIP(r *http.Request, trustProxy bool) string {
	if trustProxy {
		if forwarded := net.ParseIP(strings.TrimSpace(r.Header.Get("X-Real-IP"))); forwarded != nil {
			return forwarded.String()
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err == nil {
		return host
	}
	return r.RemoteAddr
}

func (h *Handler) logout(w http.ResponseWriter, r *http.Request) {
	if !h.checkOrigin(w, r) {
		return
	}
	if cookie, err := r.Cookie(sessionCookieName); err == nil && cookie.Value != "" {
		_, _ = h.db.Collection("auth_sessions").DeleteOne(r.Context(), bson.M{"token_hash": sessionHash(cookie.Value)})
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
	var session sessionDocument
	err = h.db.Collection("auth_sessions").FindOne(r.Context(), bson.M{"token_hash": sessionHash(cookie.Value), "expires_at": bson.M{"$gt": time.Now().UTC()}}).Decode(&session)
	if err != nil {
		return User{}, errors.New("invalid session")
	}
	var doc userDocument
	if err := h.db.Collection("users").FindOne(r.Context(), bson.M{"_id": session.UserID}).Decode(&doc); err != nil {
		return User{}, errors.New("invalid session")
	}
	return publicUser(doc), nil
}

func (h *Handler) startSession(w http.ResponseWriter, r *http.Request, userID primitive.ObjectID) error {
	tokenBytes := make([]byte, 32)
	if _, err := rand.Read(tokenBytes); err != nil {
		return err
	}
	token := base64.RawURLEncoding.EncodeToString(tokenBytes)
	expiresAt := time.Now().UTC().Add(time.Duration(h.cfg.SessionHours) * time.Hour)
	_, err := h.db.Collection("auth_sessions").InsertOne(r.Context(), sessionDocument{TokenHash: sessionHash(token), UserID: userID, ExpiresAt: expiresAt, CreatedAt: time.Now().UTC()})
	if err != nil {
		return err
	}
	http.SetCookie(w, &http.Cookie{Name: sessionCookieName, Value: token, Path: "/api/v1", Expires: expiresAt, MaxAge: h.cfg.SessionHours * 3600, HttpOnly: true, Secure: h.cfg.CookieSecure, SameSite: http.SameSiteLaxMode})
	return nil
}

func (h *Handler) clearSessionCookie(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{Name: sessionCookieName, Value: "", Path: "/api/v1", MaxAge: -1, Expires: time.Unix(0, 0), HttpOnly: true, Secure: h.cfg.CookieSecure, SameSite: http.SameSiteLaxMode})
}

func (h *Handler) checkOrigin(w http.ResponseWriter, r *http.Request) bool {
	if r.Header.Get("Origin") != h.cfg.AllowedOrigin {
		writeError(w, http.StatusForbidden, "origin_not_allowed", "Request origin is not allowed.")
		return false
	}
	return true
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
