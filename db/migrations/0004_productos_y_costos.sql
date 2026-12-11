-- S2: catálogo, materiales, proveedores, gastos fijos, canales de venta y cálculos de precio.
-- Montos en pesos enteros (INT). Cantidades y costos unitarios con decimales.

CREATE TABLE product_categories (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id   CHAR(36)    NOT NULL,
  business_id BIGINT UNSIGNED NOT NULL,
  name        VARCHAR(80) NOT NULL,
  created_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_product_categories_public_id (public_id),
  UNIQUE KEY uq_product_categories_name (business_id, name),
  CONSTRAINT fk_product_categories_business FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE suppliers (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id   CHAR(36)     NOT NULL,
  business_id BIGINT UNSIGNED NOT NULL,
  name        VARCHAR(120) NOT NULL,
  contact     VARCHAR(200) NULL,
  notes       VARCHAR(500) NULL,
  created_at  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_suppliers_public_id (public_id),
  KEY ix_suppliers_business (business_id),
  CONSTRAINT fk_suppliers_business FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Material: se compra en un formato (ej: 1 kg a $6.000) y se usa en la misma unidad (ej: 0,18 kg).
CREATE TABLE materials (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id      CHAR(36)      NOT NULL,
  business_id    BIGINT UNSIGNED NOT NULL,
  supplier_id    BIGINT UNSIGNED NULL,
  name           VARCHAR(120)  NOT NULL,
  unit           VARCHAR(20)   NOT NULL,
  purchase_qty   DECIMAL(12,4) NOT NULL,
  purchase_cost  INT UNSIGNED  NOT NULL,
  unit_cost      DECIMAL(14,4) NOT NULL,
  deleted_at     DATETIME(3)   NULL,
  created_at     DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at     DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_materials_public_id (public_id),
  KEY ix_materials_business (business_id, deleted_at),
  CONSTRAINT fk_materials_business FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE,
  CONSTRAINT fk_materials_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Historial de costos: permite detectar insumos que subieron de precio.
CREATE TABLE material_price_history (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  material_id BIGINT UNSIGNED NOT NULL,
  unit_cost   DECIMAL(14,4) NOT NULL,
  recorded_at DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_material_price_history (material_id, recorded_at),
  CONSTRAINT fk_material_price_history_material FOREIGN KEY (material_id) REFERENCES materials (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE products (
  id                      BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id               CHAR(36)      NOT NULL,
  business_id             BIGINT UNSIGNED NOT NULL,
  category_id             BIGINT UNSIGNED NULL,
  type                    ENUM('producto','servicio') NOT NULL DEFAULT 'producto',
  name                    VARCHAR(120)  NOT NULL,
  description             VARCHAR(1000) NULL,
  units_per_batch         DECIMAL(10,2) NOT NULL DEFAULT 1,
  labor_minutes_per_batch INT UNSIGNED  NOT NULL DEFAULT 0,
  waste_pct               DECIMAL(5,2)  NOT NULL DEFAULT 0,
  packaging_cost          INT UNSIGNED  NOT NULL DEFAULT 0,
  other_costs             INT UNSIGNED  NOT NULL DEFAULT 0,
  current_price           INT UNSIGNED  NULL,
  status                  ENUM('activo','borrador') NOT NULL DEFAULT 'activo',
  deleted_at              DATETIME(3)   NULL,
  created_at              DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at              DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_products_public_id (public_id),
  KEY ix_products_business (business_id, deleted_at),
  CONSTRAINT fk_products_business FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE,
  CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES product_categories (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE product_materials (
  product_id  BIGINT UNSIGNED NOT NULL,
  material_id BIGINT UNSIGNED NOT NULL,
  quantity    DECIMAL(12,4)   NOT NULL,
  PRIMARY KEY (product_id, material_id),
  CONSTRAINT fk_product_materials_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT fk_product_materials_material FOREIGN KEY (material_id) REFERENCES materials (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE product_images (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id   CHAR(36)     NOT NULL,
  product_id  BIGINT UNSIGNED NOT NULL,
  storage_key VARCHAR(255) NOT NULL,
  mime        VARCHAR(40)  NOT NULL,
  size_bytes  INT UNSIGNED NOT NULL,
  created_at  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_product_images_public_id (public_id),
  KEY ix_product_images_product (product_id),
  CONSTRAINT fk_product_images_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE fixed_costs (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id      CHAR(36)     NOT NULL,
  business_id    BIGINT UNSIGNED NOT NULL,
  name           VARCHAR(120) NOT NULL,
  monthly_amount INT UNSIGNED NOT NULL,
  created_at     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_fixed_costs_public_id (public_id),
  KEY ix_fixed_costs_business (business_id),
  CONSTRAINT fk_fixed_costs_business FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE sales_channels (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id      CHAR(36)     NOT NULL,
  business_id    BIGINT UNSIGNED NOT NULL,
  name           VARCHAR(80)  NOT NULL,
  commission_pct DECIMAL(5,2) NOT NULL DEFAULT 0,
  fixed_fee      INT UNSIGNED NOT NULL DEFAULT 0,
  is_default     TINYINT(1)   NOT NULL DEFAULT 0,
  created_at     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_sales_channels_public_id (public_id),
  KEY ix_sales_channels_business (business_id),
  CONSTRAINT fk_sales_channels_business FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Foto de cada cálculo: entradas, resultados y versión del motor (auditable y reproducible).
CREATE TABLE price_calculations (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id      CHAR(36)     NOT NULL,
  business_id    BIGINT UNSIGNED NOT NULL,
  product_id     BIGINT UNSIGNED NOT NULL,
  channel_name   VARCHAR(80)  NULL,
  unit_cost      INT UNSIGNED NOT NULL,
  chosen_price   INT UNSIGNED NULL,
  inputs         JSON         NOT NULL,
  outputs        JSON         NOT NULL,
  engine_version VARCHAR(10)  NOT NULL,
  created_by     ENUM('usuario','copiloto') NOT NULL,
  created_at     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_price_calculations_public_id (public_id),
  KEY ix_price_calculations_product (product_id, created_at),
  CONSTRAINT fk_price_calculations_business FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE,
  CONSTRAINT fk_price_calculations_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
