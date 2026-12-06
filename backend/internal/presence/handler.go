package presence

import (
	"encoding/json"
	"net/http"
	"regexp"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

const activeWindow = time.Minute

var uuidPattern = regexp.MustCompile(`(?i)^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)

type Handler struct{ db *mongo.Database }

func NewHandler(db *mongo.Database) *Handler { return &Handler{db: db} }

func (h *Handler) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("POST /api/presence/heartbeat", h.heartbeat)
	mux.HandleFunc("GET /api/presence/count", h.count)
}

func (h *Handler) heartbeat(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 1024)
	var payload struct {
		SessionID string `json:"session_id"`
	}
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil || !uuidPattern.MatchString(payload.SessionID) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_session_id", "message": "A valid session ID is required."})
		return
	}
	now := time.Now().UTC()
	_, err := h.db.Collection("active_sessions").UpdateOne(r.Context(), bson.M{"session_id": payload.SessionID}, bson.M{"$set": bson.M{"last_seen": now}}, options.Update().SetUpsert(true))
	if err != nil {
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "presence_unavailable", "message": "Live learner count is temporarily unavailable."})
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (h *Handler) count(w http.ResponseWriter, r *http.Request) {
	cutoff := time.Now().UTC().Add(-activeWindow)
	count, err := h.db.Collection("active_sessions").CountDocuments(r.Context(), bson.M{"last_seen": bson.M{"$gte": cutoff}})
	if err != nil {
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "presence_unavailable", "message": "Live learner count is temporarily unavailable."})
		return
	}
	writeJSON(w, http.StatusOK, map[string]int64{"count": count})
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}
