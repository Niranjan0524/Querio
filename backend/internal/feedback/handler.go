package feedback

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net"
	"net/http"
	"net/mail"
	"strings"
	"time"
	"unicode/utf8"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

const (
	collectionName  = "feedback_submissions"
	maxMessageRunes = 4000
)

type Handler struct {
	db         *mongo.Database
	trustProxy bool
}

type submission struct {
	Category   string `json:"category"`
	Message    string `json:"message"`
	Email      string `json:"email"`
	PagePath   string `json:"page_path"`
	QuestionID string `json:"question_id"`
	Website    string `json:"website"` // Honeypot field; real users leave it blank.
}

type feedbackDocument struct {
	Category   string    `bson:"category"`
	Message    string    `bson:"message"`
	Email      string    `bson:"email,omitempty"`
	PagePath   string    `bson:"page_path"`
	QuestionID string    `bson:"question_id,omitempty"`
	CreatedAt  time.Time `bson:"created_at"`
}

func NewHandler(db *mongo.Database, trustProxy bool) *Handler {
	return &Handler{
		db:         db,
		trustProxy: trustProxy,
	}
}

func (h *Handler) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("POST /api/v1/feedback", h.submit)
}

func (h *Handler) submit(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 20*1024)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	var input submission
	if err := decoder.Decode(&input); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"message": "Please check the feedback form and try again."})
		return
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"message": "Please send one feedback form at a time."})
		return
	}
	if strings.TrimSpace(input.Website) != "" {
		writeJSON(w, http.StatusAccepted, map[string]string{"status": "received"})
		return
	}

	input.Category = strings.TrimSpace(input.Category)
	input.Message = strings.TrimSpace(input.Message)
	input.Email = strings.TrimSpace(input.Email)
	input.PagePath = strings.TrimSpace(input.PagePath)
	input.QuestionID = strings.TrimSpace(input.QuestionID)
	if !validCategory(input.Category) || utf8.RuneCountInString(input.Message) < 10 || utf8.RuneCountInString(input.Message) > maxMessageRunes {
		writeJSON(w, http.StatusBadRequest, map[string]string{"message": "Choose a category and enter a message between 10 and 4,000 characters."})
		return
	}
	if input.Email != "" && !validEmail(input.Email) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"message": "Enter a valid email address or leave the field blank."})
		return
	}
	if input.PagePath == "" {
		input.PagePath = "/"
	}
	if len(input.PagePath) > 500 || !strings.HasPrefix(input.PagePath, "/") || strings.HasPrefix(input.PagePath, "//") || strings.ContainsAny(input.PagePath, "\r\n") {
		writeJSON(w, http.StatusBadRequest, map[string]string{"message": "The page context is invalid. Refresh and try again."})
		return
	}
	if len(input.QuestionID) > 120 || strings.ContainsAny(input.QuestionID, "\r\n") {
		writeJSON(w, http.StatusBadRequest, map[string]string{"message": "The question reference is invalid."})
		return
	}
	if !h.allowSubmission(w, r) {
		return
	}

	doc := feedbackDocument{
		Category:   input.Category,
		Message:    input.Message,
		Email:      input.Email,
		PagePath:   input.PagePath,
		QuestionID: input.QuestionID,
		CreatedAt:  time.Now().UTC(),
	}
	_, err := h.db.Collection(collectionName).InsertOne(r.Context(), doc)
	if err != nil {
		log.Printf("store feedback submission: %v", err)
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"message": "Feedback could not be saved right now. Please try again shortly."})
		return
	}

	writeJSON(w, http.StatusCreated, map[string]string{"status": "received"})
}

func (h *Handler) allowSubmission(w http.ResponseWriter, r *http.Request) bool {
	const window = time.Hour
	windowStart := time.Now().UTC().Truncate(window)
	digest := sha256.Sum256([]byte("feedback:" + requestIP(r, h.trustProxy) + ":" + windowStart.Format(time.RFC3339)))
	id := hex.EncodeToString(digest[:])
	var rate struct {
		Count int64 `bson:"count"`
	}
	err := h.db.Collection("feedback_rate_limits").FindOneAndUpdate(r.Context(), bson.M{"_id": id}, bson.M{
		"$inc":         bson.M{"count": 1},
		"$setOnInsert": bson.M{"expires_at": windowStart.Add(2 * window)},
	}, options.FindOneAndUpdate().SetUpsert(true).SetReturnDocument(options.After)).Decode(&rate)
	if err != nil {
		log.Printf("check feedback submission rate limit: %v", err)
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"message": "Feedback is temporarily unavailable. Please try again shortly."})
		return false
	}
	if rate.Count > 5 {
		writeJSON(w, http.StatusTooManyRequests, map[string]string{"message": "That’s a lot of notes for one hour. Please try again later."})
		return false
	}
	return true
}

func validCategory(value string) bool {
	switch value {
	case "bug", "content", "idea", "other":
		return true
	default:
		return false
	}
}

func validEmail(value string) bool {
	if len(value) > 254 || strings.ContainsAny(value, "\r\n") {
		return false
	}
	parsed, err := mail.ParseAddress(value)
	return err == nil && parsed.Address == value
}

func requestIP(r *http.Request, trustProxy bool) string {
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

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}
