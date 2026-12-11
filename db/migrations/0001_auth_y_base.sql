-- S0: autenticación, auditoría, correo saliente, configuración y planes.
-- Regla: una migración aplicada NO se edita. Los cambios van en una migración nueva.

CREATE TABLE users (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id         CHAR(36)     NOT NULL,
  email             VARCHAR(254) NOT NULL,
  password_hash     VARCHAR(255) NOT NULL,
  name              VARCHAR(80)  NOT NULL,
  role              ENUM('user','admin') NOT NULL DEFAULT 'user',
  email_verified_at DATETIME(3)  NULL,
  last_login_at     DATETIME(3)  NULL,
  created_at        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  deleted_at        DATETIME(3)  NULL,
  UNIQUE KEY uq_users_public_id (public_id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Refresh tokens rotativos. family_id agrupa la cadena de rotaciones de una sesión:
-- si se reutiliza un token ya rotado, se revoca toda la familia (posible robo).
CREATE TABLE refresh_tokens (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id        BIGINT UNSIGNED NOT NULL,
  family_id      CHAR(36)     NOT NULL,
  token_hash     CHAR(64)     NOT NULL,
  expires_at     DATETIME(3)  NOT NULL,
  revoked_at     DATETIME(3)  NULL,
  replaced_by_id BIGINT UNSIGNED NULL,
  ip             VARCHAR(45)  NULL,
  user_agent     VARCHAR(255) NULL,
  created_at     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_refresh_tokens_hash (token_hash),
  KEY ix_refresh_tokens_family (family_id),
  KEY ix_refresh_tokens_user (user_id),
  CONSTRAINT fk_refresh_tokens_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE email_tokens (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    BIGINT UNSIGNED NOT NULL,
  type       ENUM('verificar_correo','restablecer_clave') NOT NULL,
  token_hash CHAR(64)    NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  used_at    DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_email_tokens_hash (token_hash),
  KEY ix_email_tokens_user_type (user_id, type, created_at),
  CONSTRAINT fk_email_tokens_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Intentos de ingreso: base del bloqueo por fuerza bruta (por correo y por IP).
CREATE TABLE auth_attempts (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email      VARCHAR(254) NOT NULL,
  ip         VARCHAR(45)  NOT NULL,
  success    TINYINT(1)   NOT NULL,
  created_at DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_auth_attempts_email (email, created_at),
  KEY ix_auth_attempts_ip (ip, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE audit_logs (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    BIGINT UNSIGNED NULL,
  actor      ENUM('usuario','admin','sistema') NOT NULL,
  action     VARCHAR(80)  NOT NULL,
  entity     VARCHAR(60)  NULL,
  entity_id  VARCHAR(64)  NULL,
  meta       JSON         NULL,
  ip         VARCHAR(45)  NULL,
  created_at DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_audit_logs_user (user_id, created_at),
  KEY ix_audit_logs_action (action, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Correos "enviados". En local (MAIL_PROVIDER=console) es la única salida.
CREATE TABLE outbox_emails (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  to_email   VARCHAR(254) NOT NULL,
  subject    VARCHAR(200) NOT NULL,
  template   VARCHAR(60)  NOT NULL,
  body_text  TEXT         NOT NULL,
  provider   VARCHAR(30)  NOT NULL,
  status     ENUM('enviado','fallido') NOT NULL,
  created_at DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_outbox_emails_to (to_email, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE app_settings (
  setting_key VARCHAR(80) PRIMARY KEY,
  value       JSON        NOT NULL,
  updated_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Planes configurables desde el admin. Precios en CLP con IVA incluido.
CREATE TABLE plans (
  id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code             VARCHAR(30)  NOT NULL,
  name             VARCHAR(60)  NOT NULL,
  description      VARCHAR(255) NOT NULL,
  price_clp        INT UNSIGNED NOT NULL DEFAULT 0,
  billing_interval ENUM('mes')  NOT NULL DEFAULT 'mes',
  features         JSON         NOT NULL,
  bullets          JSON         NOT NULL,
  limits           JSON         NOT NULL,
  highlighted      TINYINT(1)   NOT NULL DEFAULT 0,
  active           TINYINT(1)   NOT NULL DEFAULT 1,
  sort_order       INT          NOT NULL DEFAULT 0,
  created_at       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_plans_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
