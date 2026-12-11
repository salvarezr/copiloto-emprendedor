-- Registro e ingreso con Google.
-- Una cuenta creada con Google no tiene contraseña (puede crear una con "recuperar contraseña").

ALTER TABLE users MODIFY password_hash VARCHAR(255) NULL;

-- Identidades externas vinculadas a un usuario. Hoy solo Google.
CREATE TABLE user_identities (
  id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id          BIGINT UNSIGNED NOT NULL,
  provider         ENUM('google') NOT NULL,
  provider_subject VARCHAR(255) NOT NULL,
  email            VARCHAR(254) NOT NULL,
  last_used_at     DATETIME(3)  NULL,
  created_at       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_user_identities_provider_subject (provider, provider_subject),
  KEY ix_user_identities_user (user_id),
  CONSTRAINT fk_user_identities_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
