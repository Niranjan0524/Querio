package feedback

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"html"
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
	"querio/backend/internal/config"
)

const (
	collectionName  = "feedback_submissions"
	maxMessageRunes = 4000
)

type Handler struct {
	db         *mongo.Database
	toEmail    string
	fromEmail  string
	resendKey  string
	trustProxy bool
	mailClient *http.Client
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
	Category           string    `bson:"category"`
	Message            string    `bson:"message"`
	Email              string    `bson:"email,omitempty"`
	PagePath           string    `bson:"page_path"`
	QuestionID         string    `bson:"question_id,omitempty"`
	CreatedAt          time.Time `bson:"created_at"`
	NotificationStatus string    `bson:"notification_status"`
	NotificationSentAt time.Time `bson:"notification_sent_at,omitempty"`
}

func NewHandler(db *mongo.Database, cfg config.Config) *Handler {
	return &Handler{
		db:         db,
		toEmail:    cfg.FeedbackToEmail,
		fromEmail:  cfg.FeedbackFrom,
		resendKey:  cfg.ResendAPIKey,
		trustProxy: cfg.TrustProxy,
		mailClient: &http.Client{Timeout: 8 * time.Second},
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
		writeJSON(w, http.StatusAccepted, map[string]any{"status": "received", "notification_status": "not_sent"})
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
		Category:           input.Category,
		Message:            input.Message,
		Email:              input.Email,
		PagePath:           input.PagePath,
		QuestionID:         input.QuestionID,
		CreatedAt:          time.Now().UTC(),
		NotificationStatus: "not_configured",
	}
	if h.mailReady() {
		doc.NotificationStatus = "pending"
	}
	result, err := h.db.Collection(collectionName).InsertOne(r.Context(), doc)
	if err != nil {
		log.Printf("store feedback submission: %v", err)
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"message": "Feedback could not be saved right now. Please try again shortly."})
		return
	}

	notificationStatus := doc.NotificationStatus
	if h.mailReady() {
		if err := h.sendNotification(context.Background(), input); err != nil {
			notificationStatus = "failed"
			log.Printf("send feedback notification: %v", err)
		} else {
			notificationStatus = "sent"
		}
		update := bson.M{"$set": bson.M{"notification_status": notificationStatus}}
		if notificationStatus == "sent" {
			update["$set"].(bson.M)["notification_sent_at"] = time.Now().UTC()
		}
		updateCtx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		_, updateErr := h.db.Collection(collectionName).UpdateByID(updateCtx, result.InsertedID, update)
		cancel()
		if updateErr != nil {
			log.Printf("update feedback notification status: %v", updateErr)
		}
	}

	writeJSON(w, http.StatusCreated, map[string]any{"status": "received", "notification_status": notificationStatus})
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

func (h *Handler) mailReady() bool {
	return strings.TrimSpace(h.resendKey) != "" && strings.TrimSpace(h.fromEmail) != "" && strings.TrimSpace(h.toEmail) != ""
}

func (h *Handler) sendNotification(ctx context.Context, input submission) error {
	category := map[string]string{"bug": "Bug report", "content": "Content feedback", "idea": "Feature idea", "other": "Other feedback"}[input.Category]
	textBody := fmt.Sprintf("%s\n\n%s\n\nPage: %s", category, input.Message, input.PagePath)
	if input.QuestionID != "" {
		textBody += "\nQuestion: " + input.QuestionID
	}
	if input.Email != "" {
		textBody += "\nReply to: " + input.Email
	}
	htmlBody := "<h2>" + html.EscapeString(category) + "</h2><p>" + strings.ReplaceAll(html.EscapeString(input.Message), "\n", "<br>") + "</p><p><strong>Page:</strong> " + html.EscapeString(input.PagePath) + "</p>"
	if input.QuestionID != "" {
		htmlBody += "<p><strong>Question:</strong> " + html.EscapeString(input.QuestionID) + "</p>"
	}
	if input.Email != "" {
		htmlBody += "<p><strong>Reply to:</strong> " + html.EscapeString(input.Email) + "</p>"
	}
	providerMessage := map[string]any{
		"from":    h.fromEmail,
		"to":      []string{h.toEmail},
		"subject": "Querio feedback · " + category,
		"text":    textBody,
		"html":    htmlBody,
	}
	if input.Email != "" {
		providerMessage["reply_to"] = input.Email
	}
	body, err := json.Marshal(providerMessage)
	if err != nil {
		return fmt.Errorf("encode notification: %w", err)
	}
	requestCtx, cancel := context.WithTimeout(ctx, 8*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(requestCtx, http.MethodPost, "https://api.resend.com/emails", strings.NewReader(string(body)))
	if err != nil {
		return fmt.Errorf("build notification request: %w", err)
	}
	req.Header.Set("Authorization", "Bearer "+h.resendKey)
	req.Header.Set("Content-Type", "application/json")
	response, err := h.mailClient.Do(req)
	if err != nil {
		return fmt.Errorf("send notification request: %w", err)
	}
	defer response.Body.Close()
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		_, _ = io.Copy(io.Discard, io.LimitReader(response.Body, 2048))
		return fmt.Errorf("email provider returned status %d", response.StatusCode)
	}
	_, _ = io.Copy(io.Discard, io.LimitReader(response.Body, 2048))
	return nil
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
