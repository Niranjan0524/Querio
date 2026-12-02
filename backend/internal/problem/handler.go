package problem

import (
	"encoding/json"
	"net/http"
	"sort"
	"strconv"
	"strings"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
	"querio/backend/internal/database"
)

type Handler struct{ db *mongo.Database }

type problemSummary struct {
	Slug       string   `json:"slug" bson:"slug"`
	Title      string   `json:"title" bson:"title"`
	Statement  string   `json:"statement_md" bson:"statement_md"`
	Difficulty string   `json:"difficulty" bson:"difficulty"`
	Topics     []string `json:"topics" bson:"topic_slugs"`
}
type problemDocument struct {
	problemSummary `bson:",inline"`
	Status         string `bson:"status"`
	DatasetVersion string `bson:"dataset_version"`
	DatasetStatus  string `bson:"dataset_status"`
	Hints          any    `json:"-" bson:"hints"`
	ReferenceSQL   string `bson:"reference_sql"`
	Evaluation     any    `json:"-" bson:"evaluation_policy"`
	Explanation    string `bson:"explanation_md"`
}
type problemDetail struct {
	problemSummary
	DatasetVersion string `json:"dataset_version"`
	Hints          any    `json:"hints"`
	ReferenceSQL   string `json:"reference_sql"`
	Evaluation     any    `json:"evaluation_policy"`
	Explanation    string `json:"explanation_md"`
}

func NewHandler(store *database.Store) *Handler { return &Handler{db: store.DB} }
func (h *Handler) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/v1/topics", h.listTopics)
	mux.HandleFunc("GET /api/v1/problems", h.listProblems)
	mux.HandleFunc("GET /api/v1/problems/{slug}", h.getProblem)
}

func (h *Handler) listTopics(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	cursor, err := h.db.Collection("topics").Find(ctx, bson.M{"status": "published"}, options.Find().SetSort(bson.D{{Key: "name", Value: 1}}))
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to load topics.")
		return
	}
	defer cursor.Close(ctx)
	type topicDoc struct {
		Slug string `bson:"slug"`
		Name string `bson:"name"`
	}
	type topic struct {
		Slug         string `json:"slug"`
		Name         string `json:"name"`
		ProblemCount int    `json:"problem_count"`
	}
	topics := make([]topic, 0)
	for cursor.Next(ctx) {
		var item topicDoc
		if err := cursor.Decode(&item); err != nil {
			writeError(w, http.StatusInternalServerError, "internal_error", "Unable to load topics.")
			return
		}
		count, err := h.db.Collection("problems").CountDocuments(ctx, bson.M{"status": "published", "dataset_status": "published", "topic_slugs": item.Slug})
		if err != nil {
			writeError(w, http.StatusInternalServerError, "internal_error", "Unable to load topics.")
			return
		}
		topics = append(topics, topic{Slug: item.Slug, Name: item.Name, ProblemCount: int(count)})
	}
	if cursor.Err() != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to load topics.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"topics": topics})
}

func (h *Handler) listProblems(w http.ResponseWriter, r *http.Request) {
	filter := bson.M{"status": "published", "dataset_status": "published"}
	if topic := strings.TrimSpace(r.URL.Query().Get("topic")); topic != "" {
		filter["topic_slugs"] = topic
	}
	if difficulty := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("difficulty"))); difficulty != "" {
		if difficulty != "easy" && difficulty != "medium" && difficulty != "hard" {
			writeError(w, http.StatusBadRequest, "invalid_difficulty", "Difficulty must be easy, medium, or hard.")
			return
		}
		filter["difficulty"] = difficulty
	}
	limit := int64(100)
	if raw := r.URL.Query().Get("limit"); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if err != nil || parsed < 1 || parsed > 200 {
			writeError(w, http.StatusBadRequest, "invalid_limit", "Limit must be between 1 and 200.")
			return
		}
		limit = int64(parsed)
	}
	ctx := r.Context()
	cursor, err := h.db.Collection("problems").Find(ctx, filter, options.Find().SetSort(bson.D{{Key: "title", Value: 1}}).SetLimit(limit))
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to load problems.")
		return
	}
	defer cursor.Close(ctx)
	items := make([]problemSummary, 0)
	for cursor.Next(ctx) {
		var doc problemDocument
		if err := cursor.Decode(&doc); err != nil {
			writeError(w, http.StatusInternalServerError, "internal_error", "Unable to load problems.")
			return
		}
		sort.Strings(doc.Topics)
		items = append(items, doc.problemSummary)
	}
	if cursor.Err() != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to load problems.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"problems": items, "count": len(items)})
}

func (h *Handler) getProblem(w http.ResponseWriter, r *http.Request) {
	var doc problemDocument
	err := h.db.Collection("problems").FindOne(r.Context(), bson.M{"slug": r.PathValue("slug"), "status": "published", "dataset_status": "published"}).Decode(&doc)
	if err == mongo.ErrNoDocuments {
		writeError(w, http.StatusNotFound, "not_found", "Problem not found.")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to load this problem.")
		return
	}
	sort.Strings(doc.Topics)
	item := problemDetail{problemSummary: doc.problemSummary, DatasetVersion: doc.DatasetVersion, Hints: doc.Hints, ReferenceSQL: doc.ReferenceSQL, Evaluation: doc.Evaluation, Explanation: doc.Explanation}
	writeJSON(w, http.StatusOK, map[string]any{"problem": item})
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}
func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, map[string]string{"error": code, "message": message})
}
