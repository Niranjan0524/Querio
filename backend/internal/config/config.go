package config

import (
	"bufio"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

type Config struct {
	APIAddr          string
	MongoURI         string
	MongoDatabase    string
	AllowedOrigin    string
	CookieSecure     bool
	TrustProxy       bool
	SessionHours     int
	PostHogHost      string
	PostHogProjectID string
	PostHogAPIKey    string
	FeedbackToEmail  string
	FeedbackFrom     string
	ResendAPIKey     string
}

func Load() (Config, error) {
	if err := loadDotEnv(); err != nil {
		return Config{}, err
	}

	cfg := Config{
		APIAddr:          envOr("API_ADDR", ":8080"),
		MongoURI:         strings.TrimSpace(os.Getenv("MONGODB_URI")),
		MongoDatabase:    envOr("MONGODB_DATABASE", "querio"),
		AllowedOrigin:    strings.TrimRight(envOr("API_ALLOWED_ORIGIN", "http://localhost:3000"), "/"),
		CookieSecure:     true,
		SessionHours:     24,
		PostHogHost:      envOr("POSTHOG_HOST", "https://us.posthog.com"),
		PostHogProjectID: strings.TrimSpace(os.Getenv("POSTHOG_PROJECT_ID")),
		PostHogAPIKey:    strings.TrimSpace(os.Getenv("POSTHOG_PERSONAL_API_KEY")),
		FeedbackToEmail:  envOr("FEEDBACK_TO_EMAIL", "niranjanalase05@gmail.com"),
		FeedbackFrom:     strings.TrimSpace(os.Getenv("FEEDBACK_FROM_EMAIL")),
		ResendAPIKey:     strings.TrimSpace(os.Getenv("RESEND_API_KEY")),
	}
	if value := os.Getenv("SESSION_COOKIE_SECURE"); value != "" {
		parsed, err := strconv.ParseBool(value)
		if err != nil {
			return Config{}, fmt.Errorf("SESSION_COOKIE_SECURE must be true or false")
		}
		cfg.CookieSecure = parsed
	}
	if value := os.Getenv("API_TRUST_PROXY"); value != "" {
		parsed, err := strconv.ParseBool(value)
		if err != nil {
			return Config{}, fmt.Errorf("API_TRUST_PROXY must be true or false")
		}
		cfg.TrustProxy = parsed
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

// loadDotEnv loads a local .env file without overriding variables already set
// in the process environment. It supports launching from either backend/ or
// the repository root.
func loadDotEnv() error {
	workingDir, err := os.Getwd()
	if err != nil {
		return fmt.Errorf("find working directory for .env: %w", err)
	}

	for _, candidate := range []string{filepath.Join(workingDir, ".env"), filepath.Join(workingDir, "backend", ".env")} {
		if _, err := os.Stat(candidate); err == nil {
			return loadDotEnvFile(candidate)
		} else if !os.IsNotExist(err) {
			return fmt.Errorf("check %s: %w", candidate, err)
		}
	}
	return nil
}

func loadDotEnvFile(path string) error {
	file, err := os.Open(path)
	if err != nil {
		return fmt.Errorf("open local environment file: %w", err)
	}
	defer file.Close()

	scanner := bufio.NewScanner(file)
	for lineNumber := 1; scanner.Scan(); lineNumber++ {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}

		key, value, found := strings.Cut(line, "=")
		key = strings.TrimSpace(key)
		if !found || key == "" {
			return fmt.Errorf("invalid entry in local environment file at line %d", lineNumber)
		}
		if _, exists := os.LookupEnv(key); exists {
			continue
		}

		value = strings.TrimSpace(value)
		if strings.HasPrefix(value, "\"") {
			unquoted, err := strconv.Unquote(value)
			if err != nil {
				return fmt.Errorf("invalid quoted value in local environment file at line %d", lineNumber)
			}
			value = unquoted
		} else if len(value) >= 2 && strings.HasPrefix(value, "'") && strings.HasSuffix(value, "'") {
			value = value[1 : len(value)-1]
		} else if comment := strings.Index(value, " #"); comment >= 0 {
			value = strings.TrimSpace(value[:comment])
		}

		if err := os.Setenv(key, value); err != nil {
			return fmt.Errorf("load local environment variable %s: %w", key, err)
		}
	}
	if err := scanner.Err(); err != nil {
		return fmt.Errorf("read local environment file: %w", err)
	}
	return nil
}

func envOr(key, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	return fallback
}
