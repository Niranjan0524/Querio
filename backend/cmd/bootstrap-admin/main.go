package main

import (
	"context"
	"log"
	"os"
	"strings"
	"time"

	"querio/backend/internal/auth"
	"querio/backend/internal/config"
	"querio/backend/internal/database"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatal(err)
	}
	if cfg.MongoURI == "" {
		log.Fatal("MONGODB_URI must be set")
	}
	for _, key := range []string{"ADMIN_BOOTSTRAP_EMAIL", "ADMIN_BOOTSTRAP_DISPLAY_NAME", "ADMIN_BOOTSTRAP_PASSWORD"} {
		if strings.TrimSpace(os.Getenv(key)) == "" {
			log.Fatalf("%s must be set", key)
		}
	}
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	store, err := database.Open(ctx, cfg.MongoURI, cfg.MongoDatabase)
	if err != nil {
		log.Fatal(err)
	}
	defer func() { _ = store.Close(context.Background()) }()
	if err := auth.BootstrapAdmin(ctx, store, os.Getenv("ADMIN_BOOTSTRAP_EMAIL"), os.Getenv("ADMIN_BOOTSTRAP_DISPLAY_NAME"), os.Getenv("ADMIN_BOOTSTRAP_PASSWORD")); err != nil {
		log.Fatal(err)
	}
	log.Print("Initial administrator created. Remove ADMIN_BOOTSTRAP_* values from the environment.")
}
