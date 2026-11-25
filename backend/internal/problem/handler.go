package problem

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
)

type Handler struct{ db *sql.DB }

type problemSummary struct {
	Slug       string   `json:"slug"`
	Title      string   `json:"title"`
	Statement  string   `json:"statement_md"`
	Difficulty string   `json:"difficulty"`
	Topics     []string `json:"topics"`
}

type problemDetail struct {
	problemSummary
	DatasetVersion string          `json:"dataset_version"`
	Hints          json.RawMessage `json:"hints"`
	ReferenceSQL   string          `json:"reference_sql"`
	Evaluation     json.RawMessage `json:"evaluation_policy"`
	Explanation    string          `json:"explanation_md"`
}

func NewHandler(db *sql.DB) *Handler { return &Handler{db: db} }

func (h *Handler) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/v1/topics", h.listTopics)
	mux.HandleFunc("GET /api/v1/problems", h.listProblems)
	mux.HandleFunc("GET /api/v1/problems/{slug}", h.getProblem)
}

func (h *Handler) listTopics(w http.ResponseWriter, r *http.Request) {
	rows, err := h.db.QueryContext(r.Context(), `
		SELECT t.slug, t.name, COUNT(DISTINCT pt.problem_id)
		FROM topics t
		JOIN problem_topics pt ON pt.topic_id = t.id
		JOIN problems p ON p.id = pt.problem_id AND p.status = 'published'
		JOIN dataset_versions dv ON dv.id = p.dataset_version_id AND dv.status = 'published'
		WHERE t.status = 'published'
		GROUP BY t.id, t.slug, t.name ORDER BY t.name
	`)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to load topics.")
		return
	}
	defer rows.Close()
	type topic struct {
		Slug         string `json:"slug"`
		Name         string `json:"name"`
		ProblemCount int    `json:"problem_count"`
	}
	topics := make([]topic, 0)
	for rows.Next() {
		var item topic
		if err := rows.Scan(&item.Slug, &item.Name, &item.ProblemCount); err != nil {
			writeError(w, http.StatusInternalServerError, "internal_error", "Unable to load topics.")
			return
		}
		topics = append(topics, item)
	}
	if rows.Err() != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to load topics.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"topics": topics})
}

func (h *Handler) listProblems(w http.ResponseWriter, r *http.Request) {
	query := `SELECT p.slug, p.title, p.statement_md, p.difficulty, COALESCE(GROUP_CONCAT(t.slug ORDER BY t.slug SEPARATOR ','), '')
		FROM problems p LEFT JOIN problem_topics pt ON pt.problem_id = p.id
		LEFT JOIN topics t ON t.id = pt.topic_id AND t.status = 'published'
		JOIN dataset_versions dv ON dv.id = p.dataset_version_id AND dv.status = 'published'
		WHERE p.status = 'published'`
	args := make([]any, 0, 4)
	if topic := strings.TrimSpace(r.URL.Query().Get("topic")); topic != "" {
		query += " AND EXISTS (SELECT 1 FROM problem_topics px JOIN topics tx ON tx.id = px.topic_id WHERE px.problem_id = p.id AND tx.slug = ? AND tx.status = 'published')"
		args = append(args, topic)
	}
	if difficulty := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("difficulty"))); difficulty != "" {
		if difficulty != "easy" && difficulty != "medium" && difficulty != "hard" {
			writeError(w, http.StatusBadRequest, "invalid_difficulty", "Difficulty must be easy, medium, or hard.")
			return
		}
		query += " AND p.difficulty = ?"
		args = append(args, difficulty)
	}
	limit := 100
	if rawLimit := r.URL.Query().Get("limit"); rawLimit != "" {
		parsed, err := strconv.Atoi(rawLimit)
		if err != nil || parsed < 1 || parsed > 200 {
			writeError(w, http.StatusBadRequest, "invalid_limit", "Limit must be between 1 and 200.")
			return
		}
		limit = parsed
	}
	query += " GROUP BY p.id ORDER BY p.title LIMIT ?"
	args = append(args, limit)
	rows, err := h.db.QueryContext(r.Context(), query, args...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to load problems.")
		return
	}
	defer rows.Close()
	items := make([]problemSummary, 0)
	for rows.Next() {
		var item problemSummary
		var topicSlugs string
		if err := rows.Scan(&item.Slug, &item.Title, &item.Statement, &item.Difficulty, &topicSlugs); err != nil {
			writeError(w, http.StatusInternalServerError, "internal_error", "Unable to load problems.")
			return
		}
		if topicSlugs != "" {
			item.Topics = strings.Split(topicSlugs, ",")
		} else {
			item.Topics = []string{}
		}
		items = append(items, item)
	}
	if rows.Err() != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to load problems.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"problems": items, "count": len(items)})
}

func (h *Handler) getProblem(w http.ResponseWriter, r *http.Request) {
	var item problemDetail
	var topicSlugs string
	err := h.db.QueryRowContext(r.Context(), `
		SELECT p.slug, p.title, p.statement_md, p.difficulty, dv.version,
		       CAST(p.hints AS CHAR), p.reference_sql, CAST(p.evaluation_policy AS CHAR), p.explanation_md,
	       COALESCE(GROUP_CONCAT(t.slug ORDER BY t.slug SEPARATOR ','), '')
		FROM problems p LEFT JOIN problem_topics pt ON pt.problem_id = p.id
		LEFT JOIN topics t ON t.id = pt.topic_id AND t.status = 'published'
		JOIN dataset_versions dv ON dv.id = p.dataset_version_id AND dv.status = 'published'
		WHERE p.slug = ? AND p.status = 'published'
		GROUP BY p.id, dv.version
	`, r.PathValue("slug")).Scan(&item.Slug, &item.Title, &item.Statement, &item.Difficulty, &item.DatasetVersion, &item.Hints, &item.ReferenceSQL, &item.Evaluation, &item.Explanation, &topicSlugs)
	if err == sql.ErrNoRows {
		writeError(w, http.StatusNotFound, "not_found", "Problem not found.")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "Unable to load this problem.")
		return
	}
	if topicSlugs != "" {
		item.Topics = strings.Split(topicSlugs, ",")
	} else {
		item.Topics = []string{}
	}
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
