CREATE TABLE IF NOT EXISTS readers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(30) NOT NULL,
  display_name VARCHAR(100) NULL,
  password_hash VARCHAR(255) NOT NULL,
  balance BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_readers_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS library (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reader_id BIGINT UNSIGNED NOT NULL,
  comic_slug VARCHAR(255) NOT NULL,
  comic_title VARCHAR(255) NOT NULL,
  cover_url TEXT NULL,
  note VARCHAR(500) NULL,
  status ENUM('want', 'reading', 'done') NOT NULL DEFAULT 'want',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_library_reader_comic (reader_id, comic_slug),
  KEY idx_library_reader (reader_id),
  CONSTRAINT fk_library_reader FOREIGN KEY (reader_id) REFERENCES readers (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS unlocks (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reader_id BIGINT UNSIGNED NOT NULL,
  comic_slug VARCHAR(255) NOT NULL,
  comic_title VARCHAR(255) NOT NULL,
  price BIGINT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_unlocks_reader_comic (reader_id, comic_slug),
  KEY idx_unlocks_reader (reader_id),
  CONSTRAINT fk_unlocks_reader FOREIGN KEY (reader_id) REFERENCES readers (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS readings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reader_id BIGINT UNSIGNED NOT NULL,
  comic_slug VARCHAR(255) NOT NULL,
  chapter_slug VARCHAR(255) NOT NULL,
  source ENUM('scrape', 'cache', 'free') NOT NULL,
  pages INT NOT NULL DEFAULT 0,
  bandwidth_mb DECIMAL(8, 2) NOT NULL DEFAULT 0.00,
  charge BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_readings_reader_comic_chapter (reader_id, comic_slug, chapter_slug),
  KEY idx_readings_reader (reader_id),
  CONSTRAINT fk_readings_reader FOREIGN KEY (reader_id) REFERENCES readers (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS transactions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reader_id BIGINT UNSIGNED NOT NULL,
  type ENUM('topup', 'read', 'unlock') NOT NULL,
  amount BIGINT NOT NULL,
  balance_after BIGINT NOT NULL,
  reference VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_transactions_reader (reader_id),
  KEY idx_transactions_type (type),
  CONSTRAINT fk_transactions_reader FOREIGN KEY (reader_id) REFERENCES readers (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
