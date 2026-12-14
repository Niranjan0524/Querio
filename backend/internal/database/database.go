package database

import (
	"context"
	"fmt"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

// Store owns the shared MongoDB client and the application database.
type Store struct {
	Client *mongo.Client
	DB     *mongo.Database
}

func Open(ctx context.Context, uri, databaseName string) (*Store, error) {
	client, err := mongo.Connect(ctx, options.Client().ApplyURI(uri).SetServerSelectionTimeout(10*time.Second))
	if err != nil {
		return nil, fmt.Errorf("configure MongoDB connection: %w", err)
	}
	pingCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	if err := client.Ping(pingCtx, nil); err != nil {
		_ = client.Disconnect(context.Background())
		return nil, fmt.Errorf("connect to MongoDB: %w", err)
	}
	store := &Store{Client: client, DB: client.Database(databaseName)}
	if err := store.EnsureIndexes(pingCtx); err != nil {
		_ = client.Disconnect(context.Background())
		return nil, err
	}
	return store, nil
}

func (s *Store) Close(ctx context.Context) error { return s.Client.Disconnect(ctx) }

func (s *Store) Ping(ctx context.Context) error { return s.Client.Ping(ctx, nil) }

// EnsureIndexes creates the uniqueness and cleanup guarantees expected by the API.
func (s *Store) EnsureIndexes(ctx context.Context) error {
	indexes := []struct {
		collection string
		model      mongo.IndexModel
	}{
		{"users", mongo.IndexModel{Keys: bson.D{{Key: "email", Value: 1}}, Options: options.Index().SetUnique(true)}},
		{"auth_sessions", mongo.IndexModel{Keys: bson.D{{Key: "token_hash", Value: 1}}, Options: options.Index().SetUnique(true)}},
		{"auth_sessions", mongo.IndexModel{Keys: bson.D{{Key: "expires_at", Value: 1}}, Options: options.Index().SetExpireAfterSeconds(0)}},
		{"active_sessions", mongo.IndexModel{Keys: bson.D{{Key: "session_id", Value: 1}}, Options: options.Index().SetUnique(true)}},
		{"active_sessions", mongo.IndexModel{Keys: bson.D{{Key: "last_seen", Value: 1}}}},
		{"auth_rate_limits", mongo.IndexModel{Keys: bson.D{{Key: "expires_at", Value: 1}}, Options: options.Index().SetExpireAfterSeconds(0)}},
		{"feedback_rate_limits", mongo.IndexModel{Keys: bson.D{{Key: "expires_at", Value: 1}}, Options: options.Index().SetExpireAfterSeconds(0)}},
		{"topics", mongo.IndexModel{Keys: bson.D{{Key: "slug", Value: 1}}, Options: options.Index().SetUnique(true)}},
		{"dataset_versions", mongo.IndexModel{Keys: bson.D{{Key: "version", Value: 1}}, Options: options.Index().SetUnique(true)}},
		{"problems", mongo.IndexModel{Keys: bson.D{{Key: "slug", Value: 1}}, Options: options.Index().SetUnique(true)}},
		{"problems", mongo.IndexModel{Keys: bson.D{{Key: "status", Value: 1}, {Key: "difficulty", Value: 1}, {Key: "title", Value: 1}}}},
		{"problems", mongo.IndexModel{Keys: bson.D{{Key: "topic_slugs", Value: 1}, {Key: "status", Value: 1}}}},
		{"question_attempts", mongo.IndexModel{Keys: bson.D{{Key: "user_id", Value: 1}, {Key: "attempt_id", Value: 1}}, Options: options.Index().SetUnique(true)}},
		{"question_attempts", mongo.IndexModel{Keys: bson.D{{Key: "user_id", Value: 1}, {Key: "question_id", Value: 1}}}},
		{"question_progress_imports", mongo.IndexModel{Keys: bson.D{{Key: "user_id", Value: 1}, {Key: "import_id", Value: 1}}, Options: options.Index().SetUnique(true)}},
		{"question_progress_import_decisions", mongo.IndexModel{Keys: bson.D{{Key: "user_id", Value: 1}}, Options: options.Index().SetUnique(true)}},
		{"question_bookmarks", mongo.IndexModel{Keys: bson.D{{Key: "user_id", Value: 1}, {Key: "question_id", Value: 1}}, Options: options.Index().SetUnique(true)}},
	}
	for _, item := range indexes {
		if _, err := s.DB.Collection(item.collection).Indexes().CreateOne(ctx, item.model); err != nil {
			return fmt.Errorf("create MongoDB index on %s: %w", item.collection, err)
		}
	}
	return nil
}
