package main

import (
	"context"
	"log"
	"os"
	"strings"
	"time"

	"querio/backend/internal/auth"
	"querio/backend/internal/database"
)

func main() {
	dsn := strings.TrimSpace(os.Getenv("MYSQL_DSN"))
	if dsn == "" {
		log.Fatal("MYSQL_DSN must be set")
	}
	for _, key := range []string{"ADMIN_BOOTSTRAP_EMAIL", "ADMIN_BOOTSTRAP_DISPLAY_NAME", "ADMIN_BOOTSTRAP_PASSWORD"} {
		if strings.TrimSpace(os.Getenv(key)) == "" {
			log.Fatalf("%s must be set", key)
		}
	}
	db, err := database.Open(dsn)
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	if err := database.Migrate(ctx, db); err != nil {
		log.Fatal(err)
	}
	if err := auth.BootstrapAdmin(ctx, db, os.Getenv("ADMIN_BOOTSTRAP_EMAIL"), os.Getenv("ADMIN_BOOTSTRAP_DISPLAY_NAME"), os.Getenv("ADMIN_BOOTSTRAP_PASSWORD")); err != nil {
		log.Fatal(err)
	}
	log.Print("Initial administrator created. Remove ADMIN_BOOTSTRAP_* values from the environment.")
}
