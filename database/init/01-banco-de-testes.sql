-- Cria o banco usado pelos testes automatizados (npm test).
CREATE DATABASE IF NOT EXISTS financas_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
GRANT ALL PRIVILEGES ON financas_test.* TO 'financas'@'%';
