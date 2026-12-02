package analytics

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"go.mongodb.org/mongo-driver/mongo"
	"net/http"
	"net/url"
	"querio/backend/internal/database"
	"strconv"
	"strings"
	"time"

	"querio/backend/internal/config"
)

const overviewQuery = `SELECT
	countIf(event = 'page_view') AS page_views,
	uniqIf(if(person_id IS NULL, distinct_id, toString(person_id)), event = 'page_view') AS unique_visitors,
	uniqIf(distinct_id, event = 'page_view' AND properties.is_authenticated = false) AS anonymous_visitors,
	countIf(event = 'query_run') AS queries_run,
	countIf(event = 'question_solved') AS solved_submissions,
	uniqIf(if(person_id IS NULL, distinct_id, toString(person_id)), event = 'question_solved') AS unique_solvers,
	sumIf(toInt64OrZero(toString(properties.active_seconds)), event = 'question_solved') AS solve_time_seconds
FROM events
WHERE timestamp >= now() - INTERVAL 30 DAY`

type Handler struct {
	db        *mongo.Database
	host      string
	projectID string
	apiKey    string
	client    *http.Client
}

type overview struct {
	PageViews          int64 `json:"page_views"`
	UniqueVisitors     int64 `json:"unique_visitors"`
	AnonymousVisitors  int64 `json:"anonymous_visitors"`
	QueriesRun         int64 `json:"queries_run"`
	SolvedSubmissions  int64 `json:"solved_submissions"`
	UniqueSolvers      int64 `json:"unique_solvers"`
	SolveTimeSeconds   int64 `json:"solve_time_seconds"`
	RegisteredAccounts int64 `json:"registered_accounts"`
	Days               int   `json:"days"`
}

type queryResponse struct {
	Results [][]json.RawMessage `json:"results"`
	Error   string              `json:"error"`
}

func NewHandler(store *database.Store, cfg config.Config) *Handler {
	return &Handler{
		db:        store.DB,
		host:      strings.TrimRight(cfg.PostHogHost, "/"),
		projectID: cfg.PostHogProjectID,
		apiKey:    cfg.PostHogAPIKey,
		client:    &http.Client{Timeout: 12 * time.Second},
	}
}

func (h *Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if h.projectID == "" || h.apiKey == "" {
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{
			"error":   "analytics_unconfigured",
			"message": "Set POSTHOG_PROJECT_ID and POSTHOG_PERSONAL_API_KEY on the API service to enable this report.",
		})
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 14*time.Second)
	defer cancel()
	metrics, err := h.fetchOverview(ctx)
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "analytics_unavailable", "message": "Analytics data is temporarily unavailable."})
		return
	}
	count, err := h.db.Collection("users").CountDocuments(ctx, nil)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "analytics_unavailable", "message": "Unable to load registered account count."})
		return
	}
	metrics.RegisteredAccounts = count
	metrics.Days = 30
	writeJSON(w, http.StatusOK, metrics)
}

func (h *Handler) fetchOverview(ctx context.Context) (overview, error) {
	var metrics overview
	projectID, err := strconv.ParseInt(h.projectID, 10, 64)
	if err != nil || projectID < 1 {
		return metrics, fmt.Errorf("invalid PostHog project id")
	}
	base, err := url.Parse(h.host)
	if err != nil || base.Host == "" || base.User != nil || (base.Scheme != "https" && base.Hostname() != "localhost" && base.Hostname() != "127.0.0.1") {
		return metrics, fmt.Errorf("invalid PostHog host")
	}
	base.Path = "/api/projects/" + strconv.FormatInt(projectID, 10) + "/query/"
	base.RawQuery = ""
	endpoint := base.String()
	body, err := json.Marshal(map[string]any{"query": map[string]string{"kind": "HogQLQuery", "query": overviewQuery}})
	if err != nil {
		return metrics, err
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
	if err != nil {
		return metrics, err
	}
	request.Header.Set("Authorization", "Bearer "+h.apiKey)
	request.Header.Set("Content-Type", "application/json")
	response, err := h.client.Do(request)
	if err != nil {
		return metrics, err
	}
	defer response.Body.Close()
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return metrics, fmt.Errorf("PostHog query returned HTTP %d", response.StatusCode)
	}
	var result queryResponse
	if err := json.NewDecoder(response.Body).Decode(&result); err != nil {
		return metrics, err
	}
	if result.Error != "" {
		return metrics, fmt.Errorf("PostHog query failed")
	}
	if len(result.Results) == 0 || len(result.Results[0]) < 7 {
		return metrics, fmt.Errorf("PostHog returned no overview row")
	}
	values := []*int64{&metrics.PageViews, &metrics.UniqueVisitors, &metrics.AnonymousVisitors, &metrics.QueriesRun, &metrics.SolvedSubmissions, &metrics.UniqueSolvers, &metrics.SolveTimeSeconds}
	for index, target := range values {
		if err := json.Unmarshal(result.Results[0][index], target); err != nil {
			return overview{}, fmt.Errorf("decode PostHog overview value: %w", err)
		}
	}
	return metrics, nil
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}
