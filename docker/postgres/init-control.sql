-- Endurecimento de segurança do PostgreSQL:
-- Nenhum role comum (ex.: usr_loja_*) herda permissão de conectar em postgres ou amg_control via PUBLIC.
REVOKE ALL ON DATABASE postgres FROM PUBLIC;
REVOKE ALL ON DATABASE amg_control FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
