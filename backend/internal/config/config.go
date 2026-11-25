package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"
)

type Config struct {
	APIAddr       string
	MySQLDSN      string
	AllowedOrigin string
	CookieSecure  bool
	SessionHours  int
}

func Load() (Config, error) {
	cfg := Config{
		APIAddr:       envOr("API_ADDR", ":8080"),
		MySQLDSN:      strings.TrimSpace(os.Getenv("MYSQL_DSN")),
		AllowedOrigin: strings.TrimRight(envOr("API_ALLOWED_ORIGIN", "http://localhost:3000"), "/"),
		CookieSecure:  true,
		SessionHours:  24,
	}
	if value := os.Getenv("SESSION_COOKIE_SECURE"); value != "" {
		parsed, err := strconv.ParseBool(value)
		if err != nil {
			return Config{}, fmt.Errorf("SESSION_COOKIE_SECURE must be true or false")
		}
		cfg.CookieSecure = parsed
	}
	if value := os.Getenv("SESSION_TTL_HOURS"); value != "" {
		hours, err := strconv.Atoi(value)
		if err != nil || hours < 1 || hours > 720 {
			return Config{}, fmt.Errorf("SESSION_TTL_HOURS must be between 1 and 720")
		}
		cfg.SessionHours = hours
	}
	if cfg.AllowedOrigin == "" {
		return Config{}, fmt.Errorf("API_ALLOWED_ORIGIN must not be empty")
	}
	return cfg, nil
}

func envOr(key, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	return fallback
}
