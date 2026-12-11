-- Ejecutar UNA sola vez como root (Workbench o CLI).
-- Crea los schemas del proyecto y un usuario que solo tiene permisos sobre ellos.
-- Reemplaza __PASSWORD__ por la misma contraseña que pongas en DB_PASSWORD de .env.local.

CREATE DATABASE IF NOT EXISTS copiloto_dev  CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE DATABASE IF NOT EXISTS copiloto_test CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

CREATE USER IF NOT EXISTS 'copiloto_app'@'localhost' IDENTIFIED BY '__PASSWORD__';
CREATE USER IF NOT EXISTS 'copiloto_app'@'127.0.0.1' IDENTIFIED BY '__PASSWORD__';

GRANT ALL PRIVILEGES ON copiloto_dev.*  TO 'copiloto_app'@'localhost';
GRANT ALL PRIVILEGES ON copiloto_test.* TO 'copiloto_app'@'localhost';
GRANT ALL PRIVILEGES ON copiloto_dev.*  TO 'copiloto_app'@'127.0.0.1';
GRANT ALL PRIVILEGES ON copiloto_test.* TO 'copiloto_app'@'127.0.0.1';
