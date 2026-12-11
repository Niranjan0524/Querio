package progress

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"sort"
	"strings"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"querio/backend/internal/auth"
	"querio/backend/internal/database"
)

type Handler struct{ db *mongo.Database }

type QuestionProgress struct {
	QuestionID     string  `json:"questionId" bson:"question_id"`
	Title          string  `json:"title" bson:"title"`
	Topic          string  `json:"topic" bson:"topic"`
	Attempted      bool    `json:"attempted" bson:"attempted"`
	Solved         bool    `json:"solved" bson:"solved"`
	AttemptCount   int     `json:"attemptCount" bson:"attempt_count"`
	FirstAttemptAt string  `json:"firstAttemptAt" bson:"first_attempt_at"`
	LastAttemptAt  string  `json:"lastAttemptAt" bson:"last_attempt_at"`
	SolvedAt       *string `json:"solvedAt" bson:"solved_at"`
}

type attemptRequest struct {
	AttemptID    string `json:"attemptId"`
	QuestionID   string `json:"questionId"`
	Title        string `json:"title"`
	Topic        string `json:"topic"`
	Solved       bool   `json:"solved"`
	AttemptedAt  string `json:"attemptedAt"`
	ActivityDate string `json:"activityDate"`
}

type ActivityDay struct {
	DateKey      string `json:"dateKey" bson:"date_key"`
	AttemptCount int    `json:"attemptCount" bson:"attempt_count"`
	SolvedCount  int    `json:"solvedCount" bson:"solved_count"`
}

type attemptDocument struct {
	UserID       primitive.ObjectID `bson:"user_id"`
	AttemptID    string             `bson:"attempt_id"`
	QuestionID   string             `bson:"question_id"`
	Title        string             `bson:"title"`
	Topic        string             `bson:"topic"`
	Solved       bool               `bson:"solved"`
	AttemptedAt  string             `bson:"attempted_at"`
	ActivityDate string             `bson:"activity_date,omitempty"`
}

type importRequest struct {
	Decision string             `json:"decision"`
	Progress []QuestionProgress `json:"progress"`
}

type importDocument struct {
	UserID    primitive.ObjectID `bson:"user_id"`
	ImportID  string             `bson:"import_id"`
	Progress  []QuestionProgress `bson:"progress"`
	CreatedAt time.Time          `bson:"created_at"`
}

type importDecisionDocument struct {
	UserID    primitive.ObjectID `bson:"user_id"`
	Decision  string             `bson:"decision"`
	Progress  []QuestionProgress `bson:"progress"`
	CreatedAt time.Time          `bson:"created_at"`
}

func NewHandler(store *database.Store) *Handler { return &Handler{db: store.DB} }

func (h *Handler) RegisterRoutes(mux *http.ServeMux, authHandler *auth.Handler) {
	mux.Handle("GET /api/v1/progress", authHandler.RequireUser(http.HandlerFunc(h.getProgress)))
	mux.Handle("POST /api/v1/progress/attempts", authHandler.RequireUser(http.HandlerFunc(h.recordAttempts)))
	mux.Handle("POST /api/v1/progress/import", authHandler.RequireUser(http.HandlerFunc(h.importProgress)))
}

func (h *Handler) getProgress(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.SessionUser(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthenticated", "Sign in to continue.")
		return
	}
	userID, err := primitive.ObjectIDFromHex(user.ID)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "unauthenticated", "Sign in to continue.")
		return
	}
	filter := bson.M{"user_id": userID}
	progressByQuestion := map[string]QuestionProgress{}
	activityByDate := map[string]ActivityDay{}
	if err := h.readAttempts(r, filter, progressByQuestion, activityByDate); err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to load account progress.")
		return
	}
	if err := h.readImports(r, filter, progressByQuestion); err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to load account progress.")
		return
	}
	decision, err := h.readImportDecision(r, userID, progressByQuestion)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to load account progress.")
		return
	}
	progress := make([]QuestionProgress, 0, len(progressByQuestion))
	for _, record := range progressByQuestion {
		progress = append(progress, record)
		for _, timestamp := range []string{record.FirstAttemptAt, record.LastAttemptAt} {
			if dateKey := timestampDateKey(timestamp); dateKey != "" {
				if _, exists := activityByDate[dateKey]; !exists {
					activityByDate[dateKey] = ActivityDay{DateKey: dateKey, AttemptCount: 1}
				}
			}
		}
		if record.SolvedAt != nil {
			if dateKey := timestampDateKey(*record.SolvedAt); dateKey != "" {
				if _, exists := activityByDate[dateKey]; !exists {
					activityByDate[dateKey] = ActivityDay{DateKey: dateKey, AttemptCount: 1, SolvedCount: 1}
				}
			}
		}
	}
	sort.Slice(progress, func(i, j int) bool { return progress[i].QuestionID < progress[j].QuestionID })
	activityDays := make([]ActivityDay, 0, len(activityByDate))
	for _, day := range activityByDate {
		activityDays = append(activityDays, day)
	}
	sort.Slice(activityDays, func(i, j int) bool { return activityDays[i].DateKey < activityDays[j].DateKey })
	writeJSON(w, http.StatusOK, map[string]any{"progress": progress, "activityDays": activityDays, "importDecision": decision})
}

func (h *Handler) readImportDecision(r *http.Request, userID primitive.ObjectID, result map[string]QuestionProgress) (string, error) {
	var decision importDecisionDocument
	err := h.db.Collection("question_progress_import_decisions").FindOne(r.Context(), bson.M{"user_id": userID}).Decode(&decision)
	if err == nil {
		if decision.Decision == "imported" {
			mergeProgress(result, decision.Progress)
		}
		return decision.Decision, nil
	}
	if !errors.Is(err, mongo.ErrNoDocuments) {
		return "", err
	}
	legacyCount, err := h.db.Collection("question_progress_imports").CountDocuments(r.Context(), bson.M{"user_id": userID})
	if err != nil {
		return "", err
	}
	if legacyCount > 0 {
		return "imported", nil
	}
	return "", nil
}

func (h *Handler) readAttempts(r *http.Request, filter bson.M, result map[string]QuestionProgress, activityByDate map[string]ActivityDay) error {
	dayKey := bson.M{"$dateToString": bson.M{"format": "%Y-%m-%d", "date": bson.M{"$toDate": "$attempted_at"}, "timezone": "UTC"}}
	activityKey := bson.M{"$cond": bson.A{
		bson.M{"$in": bson.A{bson.M{"$ifNull": bson.A{"$activity_date", ""}}, bson.A{""}}},
		dayKey,
		"$activity_date",
	}}
	formatTimestamp := func(field string) bson.M {
		return bson.M{"$dateToString": bson.M{"format": "%Y-%m-%dT%H:%M:%S.%LZ", "date": "$" + field, "timezone": "UTC"}}
	}
	progressPipeline := mongo.Pipeline{
		bson.D{{Key: "$group", Value: bson.M{
			"_id":                "$question_id",
			"title":              bson.M{"$last": "$title"},
			"topic":              bson.M{"$last": "$topic"},
			"attempt_count":      bson.M{"$sum": 1},
			"first_attempt_date": bson.M{"$min": bson.M{"$toDate": "$attempted_at"}},
			"last_attempt_date":  bson.M{"$max": bson.M{"$toDate": "$attempted_at"}},
			"solved":             bson.M{"$max": bson.M{"$cond": bson.A{"$solved", 1, 0}}},
			"solved_at_date": bson.M{"$min": bson.M{"$cond": bson.A{
				"$solved",
				bson.M{"$toDate": "$attempted_at"},
				bson.M{"$dateFromString": bson.M{"dateString": "9999-12-31T23:59:59Z"}},
			}}},
		}}},
		bson.D{{Key: "$project", Value: bson.M{
			"_id":              0,
			"question_id":      "$_id",
			"title":            1,
			"topic":            1,
			"attempted":        bson.M{"$literal": true},
			"attempt_count":    1,
			"first_attempt_at": formatTimestamp("first_attempt_date"),
			"last_attempt_at":  formatTimestamp("last_attempt_date"),
			"solved":           bson.M{"$gt": bson.A{"$solved", 0}},
			"solved_at": bson.M{"$cond": bson.A{
				bson.M{"$gt": bson.A{"$solved", 0}},
				formatTimestamp("solved_at_date"),
				nil,
			}},
		}}},
	}
	activityPipeline := mongo.Pipeline{
		bson.D{{Key: "$group", Value: bson.M{
			"_id":           activityKey,
			"attempt_count": bson.M{"$sum": 1},
			"solved_count":  bson.M{"$sum": bson.M{"$cond": bson.A{"$solved", 1, 0}}},
		}}},
		bson.D{{Key: "$project", Value: bson.M{"_id": 0, "date_key": "$_id", "attempt_count": 1, "solved_count": 1}}},
	}
	pipeline := mongo.Pipeline{
		bson.D{{Key: "$match", Value: filter}},
		bson.D{{Key: "$facet", Value: bson.D{{Key: "progress", Value: progressPipeline}, {Key: "activity", Value: activityPipeline}}}},
	}
	cursor, err := h.db.Collection("question_attempts").Aggregate(r.Context(), pipeline)
	if err != nil {
		return err
	}
	defer cursor.Close(r.Context())
	var batches []struct {
		Progress []QuestionProgress `bson:"progress"`
		Activity []ActivityDay      `bson:"activity"`
	}
	if err := cursor.All(r.Context(), &batches); err != nil {
		return err
	}
	if len(batches) == 0 {
		return nil
	}
	for _, record := range batches[0].Progress {
		result[record.QuestionID] = record
	}
	for _, day := range batches[0].Activity {
		activityByDate[day.DateKey] = day
	}
	return nil
}

func (h *Handler) readImports(r *http.Request, filter bson.M, result map[string]QuestionProgress) error {
	cursor, err := h.db.Collection("question_progress_imports").Find(r.Context(), filter)
	if err != nil {
		return err
	}
	defer cursor.Close(r.Context())
	for cursor.Next(r.Context()) {
		var imported importDocument
		if err := cursor.Decode(&imported); err != nil {
			return err
		}
		mergeProgress(result, imported.Progress)
	}
	return cursor.Err()
}

func mergeProgress(result map[string]QuestionProgress, incomingRecords []QuestionProgress) {
	for _, incoming := range incomingRecords {
		record, exists := result[incoming.QuestionID]
		if !exists {
			result[incoming.QuestionID] = incoming
			continue
		}
		record.Title, record.Topic = incoming.Title, incoming.Topic
		record.Attempted = record.Attempted || incoming.Attempted
		record.Solved = record.Solved || incoming.Solved
		record.AttemptCount += incoming.AttemptCount
		record.FirstAttemptAt = earliest(record.FirstAttemptAt, incoming.FirstAttemptAt)
		record.LastAttemptAt = latest(record.LastAttemptAt, incoming.LastAttemptAt)
		if incoming.SolvedAt != nil {
			record.SolvedAt = earliestPointer(record.SolvedAt, *incoming.SolvedAt)
		}
		result[incoming.QuestionID] = record
	}
}

func (h *Handler) recordAttempts(w http.ResponseWriter, r *http.Request) {
	userID, ok := currentUserID(w, r)
	if !ok {
		return
	}
	var input struct {
		Attempts []attemptRequest `json:"attempts"`
	}
	if !decodeJSON(w, r, &input) {
		return
	}
	if len(input.Attempts) == 0 || len(input.Attempts) > 250 {
		writeError(w, http.StatusBadRequest, "invalid_attempts", "Submit between 1 and 250 attempts.")
		return
	}
	collection := h.db.Collection("question_attempts")
	for _, attempt := range input.Attempts {
		if err := validateAttempt(attempt); err != nil {
			writeError(w, http.StatusBadRequest, "invalid_attempt", err.Error())
			return
		}
		if attempt.ActivityDate != "" && !validDateKey(attempt.ActivityDate) {
			writeError(w, http.StatusBadRequest, "invalid_attempt", "An activity date is invalid.")
			return
		}
		doc := attemptDocument{UserID: userID, AttemptID: attempt.AttemptID, QuestionID: attempt.QuestionID, Title: attempt.Title, Topic: attempt.Topic, Solved: attempt.Solved, AttemptedAt: attempt.AttemptedAt, ActivityDate: attempt.ActivityDate}
		if _, err := collection.InsertOne(r.Context(), doc); err != nil && !mongo.IsDuplicateKeyError(err) {
			writeError(w, http.StatusInternalServerError, "internal_error", "Unable to save account progress.")
			return
		}
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) importProgress(w http.ResponseWriter, r *http.Request) {
	userID, ok := currentUserID(w, r)
	if !ok {
		return
	}
	var input importRequest
	if !decodeJSON(w, r, &input) {
		return
	}
	input.Decision = strings.TrimSpace(input.Decision)
	if (input.Decision != "imported" && input.Decision != "kept_separate") || len(input.Progress) > 5000 || (input.Decision == "kept_separate" && len(input.Progress) != 0) {
		writeError(w, http.StatusBadRequest, "invalid_import", "The progress import is invalid.")
		return
	}
	for _, record := range input.Progress {
		if err := validateProgress(record); err != nil {
			writeError(w, http.StatusBadRequest, "invalid_import", err.Error())
			return
		}
	}
	doc := importDecisionDocument{UserID: userID, Decision: input.Decision, Progress: input.Progress, CreatedAt: time.Now().UTC()}
	_, err := h.db.Collection("question_progress_import_decisions").InsertOne(r.Context(), doc)
	if err != nil && !mongo.IsDuplicateKeyError(err) {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to import browser progress.")
		return
	}
	var stored importDecisionDocument
	if err := h.db.Collection("question_progress_import_decisions").FindOne(r.Context(), bson.M{"user_id": userID}).Decode(&stored); err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to confirm the progress import.")
		return
	}
	if stored.Decision != input.Decision {
		writeError(w, http.StatusConflict, "decision_resolved", "A progress import decision was already saved for this account.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"decision": stored.Decision})
}

func currentUserID(w http.ResponseWriter, r *http.Request) (primitive.ObjectID, bool) {
	user, ok := auth.SessionUser(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthenticated", "Sign in to continue.")
		return primitive.NilObjectID, false
	}
	userID, err := primitive.ObjectIDFromHex(user.ID)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "unauthenticated", "Sign in to continue.")
		return primitive.NilObjectID, false
	}
	return userID, true
}

func validateAttempt(value attemptRequest) error {
	if strings.TrimSpace(value.AttemptID) == "" || len(value.AttemptID) > 100 || strings.TrimSpace(value.QuestionID) == "" || len(value.QuestionID) > 200 || strings.TrimSpace(value.Title) == "" || len(value.Title) > 300 || len(value.Topic) > 200 {
		return errors.New("An attempt is missing required fields or exceeds the allowed size.")
	}
	if _, err := time.Parse(time.RFC3339Nano, value.AttemptedAt); err != nil {
		return errors.New("An attempt timestamp is invalid.")
	}
	if value.ActivityDate != "" && !validDateKey(value.ActivityDate) {
		return errors.New("An activity date is invalid.")
	}
	return nil
}

func validDateKey(value string) bool {
	parsed, err := time.Parse("2006-01-02", value)
	return err == nil && parsed.Format("2006-01-02") == value
}

func timestampDateKey(value string) string {
	parsed, err := time.Parse(time.RFC3339Nano, value)
	if err != nil {
		return ""
	}
	return parsed.UTC().Format("2006-01-02")
}

func validateProgress(value QuestionProgress) error {
	if strings.TrimSpace(value.QuestionID) == "" || len(value.QuestionID) > 200 || strings.TrimSpace(value.Title) == "" || len(value.Title) > 300 || len(value.Topic) > 200 || value.AttemptCount < 1 || value.AttemptCount > 1000000 || !value.Attempted {
		return errors.New("A progress record is missing required fields or exceeds the allowed size.")
	}
	if _, err := time.Parse(time.RFC3339Nano, value.FirstAttemptAt); err != nil {
		return errors.New("A progress timestamp is invalid.")
	}
	if _, err := time.Parse(time.RFC3339Nano, value.LastAttemptAt); err != nil {
		return errors.New("A progress timestamp is invalid.")
	}
	if value.SolvedAt != nil {
		if _, err := time.Parse(time.RFC3339Nano, *value.SolvedAt); err != nil {
			return errors.New("A solved timestamp is invalid.")
		}
	}
	return nil
}

func earliest(a, b string) string {
	if a == "" || b < a {
		return b
	}
	return a
}
func latest(a, b string) string {
	if b > a {
		return b
	}
	return a
}
func earliestPointer(a *string, b string) *string {
	if a == nil || b < *a {
		value := b
		return &value
	}
	return a
}

func decodeJSON(w http.ResponseWriter, r *http.Request, target any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, 2<<20)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "Request body must be valid JSON.")
		return false
	}
	if decoder.Decode(&struct{}{}) != io.EOF {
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
