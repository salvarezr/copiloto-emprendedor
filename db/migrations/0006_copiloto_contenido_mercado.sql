-- S3/S4: copiloto (conversaciones, acciones por confirmar, consumo de IA),
-- ideas de negocio, contenido comercial e investigación de mercado.

CREATE TABLE conversations (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id       CHAR(36)     NOT NULL,
  business_id     BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  title           VARCHAR(120) NOT NULL,
  summary         VARCHAR(2000) NULL,
  last_message_at DATETIME(3)  NULL,
  created_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_conversations_public_id (public_id),
  KEY ix_conversations_business (business_id, last_message_at),
  CONSTRAINT fk_conversations_business FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE,
  CONSTRAINT fk_conversations_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE messages (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id       CHAR(36)    NOT NULL,
  conversation_id BIGINT UNSIGNED NOT NULL,
  role            ENUM('user','assistant') NOT NULL,
  content         TEXT        NOT NULL,
  tool_calls      JSON        NULL,
  tool_results    JSON        NULL,
  ui_blocks       JSON        NULL,
  model           VARCHAR(80) NULL,
  created_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_messages_public_id (public_id),
  KEY ix_messages_conversation (conversation_id, id),
  CONSTRAINT fk_messages_conversation FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Lo que el copiloto propone escribir y el usuario debe aceptar.
CREATE TABLE pending_actions (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id       CHAR(36)    NOT NULL,
  business_id     BIGINT UNSIGNED NOT NULL,
  conversation_id BIGINT UNSIGNED NULL,
  kind            ENUM('crear_producto','actualizar_precio','confirmar_dato') NOT NULL,
  payload         JSON        NOT NULL,
  status          ENUM('pendiente','aceptada','rechazada') NOT NULL DEFAULT 'pendiente',
  resolved_at     DATETIME(3) NULL,
  created_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_pending_actions_public_id (public_id),
  KEY ix_pending_actions_business (business_id, status),
  CONSTRAINT fk_pending_actions_business FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE,
  CONSTRAINT fk_pending_actions_conversation FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Consumo de IA por operación. simulated = 1 en modo mock (costo estimado "como si" fuera el modelo real).
CREATE TABLE ai_usage (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id           BIGINT UNSIGNED NOT NULL,
  business_id       BIGINT UNSIGNED NULL,
  conversation_id   BIGINT UNSIGNED NULL,
  operation         VARCHAR(40)  NOT NULL,
  tier              ENUM('economico','avanzado') NOT NULL,
  provider          VARCHAR(20)  NOT NULL,
  model             VARCHAR(80)  NOT NULL,
  input_tokens      INT UNSIGNED NOT NULL DEFAULT 0,
  output_tokens     INT UNSIGNED NOT NULL DEFAULT 0,
  cache_read_tokens INT UNSIGNED NOT NULL DEFAULT 0,
  credits           SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  cost_usd_micros   BIGINT UNSIGNED NOT NULL DEFAULT 0,
  simulated         TINYINT(1)   NOT NULL DEFAULT 0,
  created_at        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_ai_usage_user (user_id, created_at),
  KEY ix_ai_usage_created (created_at),
  CONSTRAINT fk_ai_usage_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Precios por millón de tokens (editables desde el admin).
CREATE TABLE ai_model_prices (
  id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  provider            VARCHAR(20)   NOT NULL,
  model               VARCHAR(80)   NOT NULL,
  input_per_mtok      DECIMAL(10,4) NOT NULL,
  output_per_mtok     DECIMAL(10,4) NOT NULL,
  cache_read_per_mtok DECIMAL(10,4) NOT NULL DEFAULT 0,
  active              TINYINT(1)    NOT NULL DEFAULT 1,
  updated_at          DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_ai_model_prices (provider, model)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Precios de lista al 03-11-2026 (USD por millón de tokens). Revisar antes de activar la IA real.
INSERT INTO ai_model_prices (provider, model, input_per_mtok, output_per_mtok, cache_read_per_mtok) VALUES
  ('anthropic', 'claude-haiku-5-5', 0.10, 0.50, 0.01),
  ('anthropic', 'claude-sonnet-5-5', 2.00, 10.00, 0.10),
  ('mock', 'mock-economico', 0, 0, 0),
  ('mock', 'mock-avanzado', 0, 0, 0);

CREATE TABLE business_ideas (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id       CHAR(36)      NOT NULL,
  business_id     BIGINT UNSIGNED NOT NULL,
  title           VARCHAR(160)  NOT NULL,
  what            VARCHAR(600)  NOT NULL,
  who             VARCHAR(600)  NOT NULL,
  need            VARCHAR(600)  NOT NULL,
  investment_level ENUM('baja','media','alta') NOT NULL,
  investment_note VARCHAR(600)  NOT NULL,
  competition     VARCHAR(600)  NOT NULL,
  differentiation VARCHAR(600)  NOT NULL,
  price_reference VARCHAR(600)  NOT NULL,
  validation_plan JSON          NOT NULL,
  assumptions     JSON          NOT NULL,
  status          ENUM('sugerida','me_interesa','validando','descartada') NOT NULL DEFAULT 'sugerida',
  created_at      DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at      DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_business_ideas_public_id (public_id),
  KEY ix_business_ideas_business (business_id, status),
  CONSTRAINT fk_business_ideas_business FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE generated_contents (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id   CHAR(36)    NOT NULL,
  business_id BIGINT UNSIGNED NOT NULL,
  product_id  BIGINT UNSIGNED NULL,
  type        ENUM('instagram','facebook','whatsapp','descripcion','promocion','cotizacion','respuesta','argumentos') NOT NULL,
  tone        VARCHAR(30) NOT NULL,
  body        TEXT        NOT NULL,
  model       VARCHAR(80) NOT NULL,
  created_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_generated_contents_public_id (public_id),
  KEY ix_generated_contents_business (business_id, created_at),
  CONSTRAINT fk_generated_contents_business FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE,
  CONSTRAINT fk_generated_contents_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE market_research (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id   CHAR(36)     NOT NULL,
  business_id BIGINT UNSIGNED NOT NULL,
  product_id  BIGINT UNSIGNED NULL,
  title       VARCHAR(160) NOT NULL,
  attributes  JSON         NOT NULL,
  created_at  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_market_research_public_id (public_id),
  KEY ix_market_research_business (business_id, updated_at),
  CONSTRAINT fk_market_research_business FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE,
  CONSTRAINT fk_market_research_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Referencias de precio. Siempre con fuente, fecha y tipo (publicado ≠ vendido).
CREATE TABLE market_price_refs (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id     CHAR(36)     NOT NULL,
  research_id   BIGINT UNSIGNED NOT NULL,
  title         VARCHAR(200) NOT NULL,
  price         INT UNSIGNED NOT NULL,
  price_type    ENUM('publicado','vendido') NOT NULL DEFAULT 'publicado',
  source_name   VARCHAR(120) NOT NULL,
  url           VARCHAR(500) NULL,
  attributes    JSON         NULL,
  is_comparable TINYINT(1)   NOT NULL DEFAULT 1,
  reason        VARCHAR(300) NULL,
  origin        ENUM('usuario','busqueda','busqueda_simulada') NOT NULL,
  observed_at   DATE         NOT NULL,
  created_at    DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_market_price_refs_public_id (public_id),
  KEY ix_market_price_refs_research (research_id),
  CONSTRAINT fk_market_price_refs_research FOREIGN KEY (research_id) REFERENCES market_research (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Uso de búsquedas de mercado (cuota mensual por plan) y caché compartido de resultados.
CREATE TABLE market_search_cache (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  cache_key  CHAR(64)    NOT NULL,
  provider   VARCHAR(20) NOT NULL,
  results    JSON        NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_market_search_cache (cache_key, provider)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
