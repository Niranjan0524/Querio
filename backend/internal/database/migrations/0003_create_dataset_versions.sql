CREATE TABLE dataset_versions (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    version VARCHAR(80) NOT NULL,
    name VARCHAR(160) NOT NULL,
    dialect VARCHAR(32) NOT NULL DEFAULT 'SQLite',
    source_name VARCHAR(160) NOT NULL,
    source_url VARCHAR(512) NOT NULL,
    license_id VARCHAR(80) NOT NULL,
    checksum_sha256 CHAR(64) NOT NULL,
    status ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'draft',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_dataset_versions_version (version),
    KEY idx_dataset_versions_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
