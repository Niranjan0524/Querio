package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"log"
	"net"
	"net/http"
	"strconv"
	"strings"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
	"querio/backend/internal/analytics"
	"querio/backend/internal/auth"
	"querio/backend/internal/bookmark"
	"querio/backend/internal/config"
	"querio/backend/internal/database"
	"querio/backend/internal/feedback"
	"querio/backend/internal/presence"
	"querio/backend/internal/problem"
	"querio/backend/internal/progress"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatal(err)
	}

	mux := http.NewServeMux()
	var authHandler *auth.Handler
	var analyticsHandler *analytics.Handler
	var progressHandler *progress.Handler
	var bookmarkHandler *bookmark.Handler
	var store *database.Store
	if cfg.MongoURI != "" {
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		store, err = database.Open(ctx, cfg.MongoURI, cfg.MongoDatabase)
		cancel()
		if err != nil {
			log.Fatal(err)
		}
		defer func() {
			ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			_ = store.Close(ctx)
		}()
		authHandler = auth.NewHandler(store, cfg)
		analyticsHandler = analytics.NewHandler(store, cfg)
		progressHandler = progress.NewHandler(store)
		bookmarkHandler = bookmark.NewHandler(store)
		presence.NewHandler(store.DB).RegisterRoutes(mux)
		feedback.NewHandler(store.DB, cfg).RegisterRoutes(mux)
		problem.NewHandler(store).RegisterRoutes(mux)
		log.Printf("MongoDB connected to database %q; authentication routes enabled", cfg.MongoDatabase)
	} else {
		mux.HandleFunc("/api/presence/", serviceUnavailable)
		log.Print("MONGODB_URI is unset; authentication routes will return service unavailable")
	}

	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})
	mux.HandleFunc("GET /readyz", func(w http.ResponseWriter, r *http.Request) {
		if authHandler == nil {
			writeJSON(w, http.StatusServiceUnavailable, map[string]string{"status": "not_ready", "reason": "database_unconfigured"})
			return
		}
		if err := authHandler.Ping(r.Context()); err != nil {
			writeJSON(w, http.StatusServiceUnavailable, map[string]string{"status": "not_ready", "reason": "database_unavailable"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]string{"status": "ready"})
	})
	if authHandler != nil {
		authHandler.RegisterRoutes(mux)
		progressHandler.RegisterRoutes(mux, authHandler)
		bookmarkHandler.RegisterRoutes(mux, authHandler)
		mux.Handle("GET /api/v1/admin/analytics", authHandler.RequireRole("admin", analyticsHandler))
	} else {
		mux.HandleFunc("/api/v1/auth/", serviceUnavailable)
		mux.HandleFunc("/api/v1/feedback", feedbackUnavailable)
		mux.HandleFunc("/api/v1/users/", serviceUnavailable)
		mux.HandleFunc("/api/v1/topics", serviceUnavailable)
		mux.HandleFunc("/api/v1/problems", serviceUnavailable)
		mux.HandleFunc("/api/v1/problems/", serviceUnavailable)
		mux.HandleFunc("/api/v1/progress", serviceUnavailable)
		mux.HandleFunc("/api/v1/progress/", serviceUnavailable)
		mux.HandleFunc("/api/v1/bookmarks", serviceUnavailable)
	}

	apiHandler := http.Handler(mux)
	if store != nil {
		apiHandler = apiRateLimitMiddleware(store.DB, cfg.TrustProxy, apiHandler)
	}
	server := &http.Server{
		Addr:              cfg.APIAddr,
		Handler:           securityHeadersMiddleware(corsMiddleware(cfg.AllowedOrigin, apiHandler)),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      20 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	log.Printf("Querio API listening on %s", cfg.APIAddr)
	if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatal(err)
	}
}

func apiRateLimitMiddleware(db *mongo.Database, trustProxy bool, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/v1" && !strings.HasPrefix(r.URL.Path, "/api/v1/") {
			next.ServeHTTP(w, r)
			return
		}

		const window = time.Minute
		windowStart := time.Now().UTC().Truncate(window)
		windowEnd := windowStart.Add(window)
		ip := clientIP(r, trustProxy)
		digest := sha256.Sum256([]byte("api:" + ip + ":" + windowStart.Format(time.RFC3339)))
		id := hex.EncodeToString(digest[:])
		var rateLimit struct {
			Count int64 `bson:"count"`
		}
		err := db.Collection("auth_rate_limits").FindOneAndUpdate(r.Context(), bson.M{"_id": id}, bson.M{
			"$inc":         bson.M{"count": 1},
			"$setOnInsert": bson.M{"expires_at": windowEnd.Add(window)},
		}, options.FindOneAndUpdate().SetUpsert(true).SetReturnDocument(options.After)).Decode(&rateLimit)
		if err != nil {
			writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "rate_limit_unavailable", "message": "The API is temporarily unavailable. Please try again shortly."})
			return
		}
		if rateLimit.Count > 300 {
			retryAfter := int(time.Until(windowEnd).Seconds())
			if retryAfter < 1 {
				retryAfter = 1
			}
			w.Header().Set("Retry-After", strconv.Itoa(retryAfter))
			writeJSON(w, http.StatusTooManyRequests, map[string]string{"error": "rate_limited", "message": "Too many API requests. Please wait before trying again."})
			return
		}
		next.ServeHTTP(w, r)
	})
}

func clientIP(r *http.Request, trustProxy bool) string {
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

func securityHeadersMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
		w.Header().Set("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
		w.Header().Set("Strict-Transport-Security", "max-age=31536000")
		next.ServeHTTP(w, r)
	})
}

func serviceUnavailable(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "service_unavailable", "message": "Account services are not configured."})
}

func feedbackUnavailable(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "feedback_unavailable", "message": "Feedback storage is temporarily unavailable. Please try again later."})
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func corsMiddleware(allowedOrigin string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin != "" {
			w.Header().Add("Vary", "Origin")
			if origin == allowedOrigin {
				w.Header().Set("Access-Control-Allow-Origin", allowedOrigin)
				w.Header().Set("Access-Control-Allow-Credentials", "true")
				w.Header().Set("Access-Control-Allow-Headers", "Content-Type, X-Querio-Expected-User")
				w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
			} else {
				http.Error(w, "origin not allowed", http.StatusForbidden)
				return
			}
		}
		if r.Method == http.MethodOptions && origin != "" {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}
