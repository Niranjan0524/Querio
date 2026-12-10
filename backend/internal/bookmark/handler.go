package bookmark

import (
	"encoding/json"
	"io"
	"net/http"
	"sort"
	"strings"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
	"querio/backend/internal/auth"
	"querio/backend/internal/database"
)

type Handler struct{ db *mongo.Database }

type bookmarkRecord struct {
	QuestionID string             `json:"questionId" bson:"question_id"`
	Title      string             `json:"title" bson:"title"`
	Topic      string             `json:"topic" bson:"topic"`
	CreatedAt  time.Time          `json:"createdAt" bson:"created_at"`
	UserID     primitive.ObjectID `json:"-" bson:"user_id"`
}

type changeRequest struct {
	QuestionID string `json:"questionId"`
	Title      string `json:"title"`
	Topic      string `json:"topic"`
	Bookmarked *bool  `json:"bookmarked"`
}

func NewHandler(store *database.Store) *Handler { return &Handler{db: store.DB} }

func (h *Handler) RegisterRoutes(mux *http.ServeMux, authHandler *auth.Handler) {
	mux.Handle("GET /api/v1/bookmarks", authHandler.RequireUser(http.HandlerFunc(h.list)))
	mux.Handle("POST /api/v1/bookmarks", authHandler.RequireUser(http.HandlerFunc(h.set)))
}

func (h *Handler) list(w http.ResponseWriter, r *http.Request) {
	userID, ok := accountID(w, r)
	if !ok {
		return
	}
	cursor, err := h.db.Collection("question_bookmarks").Find(r.Context(), bson.M{"user_id": userID})
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "internal_error", "message": "Unable to load saved questions."})
		return
	}
	defer cursor.Close(r.Context())
	records := make([]bookmarkRecord, 0)
	if err := cursor.All(r.Context(), &records); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "internal_error", "message": "Unable to load saved questions."})
		return
	}
	sort.Slice(records, func(i, j int) bool { return records[i].CreatedAt.After(records[j].CreatedAt) })
	writeJSON(w, http.StatusOK, map[string]any{"bookmarks": records})
}

func (h *Handler) set(w http.ResponseWriter, r *http.Request) {
	userID, ok := accountID(w, r)
	if !ok {
		return
	}
	var request changeRequest
	if err := json.NewDecoder(io.LimitReader(r.Body, 16*1024)).Decode(&request); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_request", "message": "Send a valid saved-question update."})
		return
	}
	request.QuestionID = strings.TrimSpace(request.QuestionID)
	request.Title = strings.TrimSpace(request.Title)
	request.Topic = strings.TrimSpace(request.Topic)
	if request.QuestionID == "" || len(request.QuestionID) > 160 || request.Title == "" || len(request.Title) > 300 || request.Topic == "" || len(request.Topic) > 160 || request.Bookmarked == nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_request", "message": "Question ID, title, topic, and bookmarked state are required."})
		return
	}
	collection := h.db.Collection("question_bookmarks")
	filter := bson.M{"user_id": userID, "question_id": request.QuestionID}
	if !*request.Bookmarked {
		if _, err := collection.DeleteOne(r.Context(), filter); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "internal_error", "message": "Unable to update saved questions."})
			return
		}
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
		return
	}
	_, err := collection.UpdateOne(r.Context(), filter, bson.M{
		"$set":         bson.M{"title": request.Title, "topic": request.Topic},
		"$setOnInsert": bson.M{"created_at": time.Now().UTC()},
	}, options.Update().SetUpsert(true))
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "internal_error", "message": "Unable to update saved questions."})
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func accountID(w http.ResponseWriter, r *http.Request) (primitive.ObjectID, bool) {
	user, ok := auth.SessionUser(r.Context())
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthenticated", "message": "Sign in to continue."})
		return primitive.NilObjectID, false
	}
	userID, err := primitive.ObjectIDFromHex(user.ID)
	if err != nil {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthenticated", "message": "Sign in to continue."})
		return primitive.NilObjectID, false
	}
	return userID, true
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}
