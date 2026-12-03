package main

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"time"

	"querio/backend/internal/analytics"
	"querio/backend/internal/auth"
	"querio/backend/internal/config"
	"querio/backend/internal/database"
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
		problem.NewHandler(store).RegisterRoutes(mux)
		log.Printf("MongoDB connected to database %q; authentication routes enabled", cfg.MongoDatabase)
	} else {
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
		mux.Handle("GET /api/v1/admin/analytics", authHandler.RequireRole("admin", analyticsHandler))
	} else {
		mux.HandleFunc("/api/v1/auth/", serviceUnavailable)
		mux.HandleFunc("/api/v1/users/", serviceUnavailable)
		mux.HandleFunc("/api/v1/topics", serviceUnavailable)
		mux.HandleFunc("/api/v1/problems", serviceUnavailable)
		mux.HandleFunc("/api/v1/problems/", serviceUnavailable)
		mux.HandleFunc("/api/v1/progress", serviceUnavailable)
		mux.HandleFunc("/api/v1/progress/", serviceUnavailable)
	}

	server := &http.Server{
		Addr:              cfg.APIAddr,
		Handler:           corsMiddleware(cfg.AllowedOrigin, mux),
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

func serviceUnavailable(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "service_unavailable", "message": "Account services are not configured."})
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
