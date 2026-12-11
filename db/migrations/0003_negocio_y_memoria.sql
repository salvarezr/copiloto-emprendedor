-- S1: emprendimiento y memoria estructurada.

CREATE TABLE businesses (
  id                      BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id               CHAR(36)      NOT NULL,
  user_id                 BIGINT UNSIGNED NOT NULL,
  name                    VARCHAR(120)  NOT NULL,
  stage                   ENUM('idea','activo') NOT NULL,
  onboarding_path         ENUM('A','B') NOT NULL,
  category                VARCHAR(80)   NULL,
  description             VARCHAR(1000) NULL,
  target_customer         VARCHAR(500)  NULL,
  comuna                  VARCHAR(80)   NULL,
  region                  VARCHAR(80)   NULL,
  weekly_hours            SMALLINT UNSIGNED NULL,
  budget_clp              INT UNSIGNED  NULL,
  -- Configuración de precios
  hourly_rate_clp         INT UNSIGNED  NULL,
  target_margin_pct       DECIMAL(5,2)  NOT NULL DEFAULT 40.00,
  premium_margin_pct      DECIMAL(5,2)  NOT NULL DEFAULT 55.00,
  monthly_units_estimate  INT UNSIGNED  NULL,
  vat_mode                ENUM('sin_iva','con_iva') NOT NULL DEFAULT 'sin_iva',
  round_prices            TINYINT(1)    NOT NULL DEFAULT 1,
  onboarding_completed_at DATETIME(3)   NULL,
  created_at              DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at              DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_businesses_public_id (public_id),
  KEY ix_businesses_user (user_id, created_at),
  CONSTRAINT fk_businesses_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Memoria del copiloto. El estado separa lo confirmado de supuestos, inferencias e investigación.
CREATE TABLE memory_facts (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id   CHAR(36)     NOT NULL,
  business_id BIGINT UNSIGNED NOT NULL,
  topic       ENUM('perfil','habilidad','interes','recurso','objetivo','preferencia','decision','cliente','producto','mercado') NOT NULL,
  fact_key    VARCHAR(80)   NOT NULL,
  label       VARCHAR(120)  NOT NULL,
  value_text  VARCHAR(1000) NOT NULL,
  status      ENUM('confirmado','supuesto','inferido','investigado') NOT NULL,
  source      ENUM('onboarding','usuario','copiloto','investigacion','calculo') NOT NULL,
  confidence  DECIMAL(3,2)  NULL,
  created_at  DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at  DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_memory_facts_public_id (public_id),
  UNIQUE KEY uq_memory_facts_key (business_id, fact_key),
  KEY ix_memory_facts_topic (business_id, topic),
  CONSTRAINT fk_memory_facts_business FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
