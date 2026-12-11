-- Suscripciones, pagos y webhooks (la lógica de cobro es de S5; PlanLogic ya la consulta).

CREATE TABLE subscriptions (
  id                       BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id                CHAR(36)     NOT NULL,
  user_id                  BIGINT UNSIGNED NOT NULL,
  plan_id                  BIGINT UNSIGNED NOT NULL,
  status                   ENUM('trial','activa','impaga','cancelada') NOT NULL,
  provider                 VARCHAR(20)  NOT NULL,
  provider_subscription_id VARCHAR(120) NULL,
  current_period_start     DATETIME(3)  NOT NULL,
  current_period_end       DATETIME(3)  NOT NULL,
  cancel_at_period_end     TINYINT(1)   NOT NULL DEFAULT 0,
  pending_plan_id          BIGINT UNSIGNED NULL,
  canceled_at              DATETIME(3)  NULL,
  created_at               DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at               DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_subscriptions_public_id (public_id),
  KEY ix_subscriptions_user (user_id, id),
  KEY ix_subscriptions_renewal (status, current_period_end),
  CONSTRAINT fk_subscriptions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_subscriptions_plan FOREIGN KEY (plan_id) REFERENCES plans (id),
  CONSTRAINT fk_subscriptions_pending_plan FOREIGN KEY (pending_plan_id) REFERENCES plans (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE payments (
  id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id           CHAR(36)     NOT NULL,
  user_id             BIGINT UNSIGNED NOT NULL,
  subscription_id     BIGINT UNSIGNED NULL,
  plan_id             BIGINT UNSIGNED NOT NULL,
  kind                ENUM('alta','renovacion','cambio') NOT NULL,
  amount_clp          INT UNSIGNED NOT NULL,
  status              ENUM('pendiente','aprobado','rechazado') NOT NULL DEFAULT 'pendiente',
  provider            VARCHAR(20)  NOT NULL,
  provider_payment_id VARCHAR(120) NULL,
  checkout_token      CHAR(43)     NULL,
  paid_at             DATETIME(3)  NULL,
  raw                 JSON         NULL,
  created_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_payments_public_id (public_id),
  UNIQUE KEY uq_payments_checkout_token (checkout_token),
  KEY ix_payments_user (user_id, created_at),
  KEY ix_payments_status (status, created_at),
  CONSTRAINT fk_payments_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_payments_subscription FOREIGN KEY (subscription_id) REFERENCES subscriptions (id) ON DELETE SET NULL,
  CONSTRAINT fk_payments_plan FOREIGN KEY (plan_id) REFERENCES plans (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Idempotencia: un mismo evento del proveedor se procesa una sola vez.
CREATE TABLE webhook_events (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  provider        VARCHAR(20)  NOT NULL,
  event_id        VARCHAR(120) NOT NULL,
  event_type      VARCHAR(60)  NOT NULL,
  signature_valid TINYINT(1)   NOT NULL,
  payload         JSON         NOT NULL,
  processed_at    DATETIME(3)  NULL,
  error           VARCHAR(500) NULL,
  created_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_webhook_events (provider, event_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
