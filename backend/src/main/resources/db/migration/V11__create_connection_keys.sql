-- Llaves de conexión: con una, un cliente de IA (como Claude) usa el servidor MCP en nombre de
-- una persona del equipo. Cada persona tiene a lo más una; crear otra reemplaza la anterior.

CREATE TABLE connection_keys (
    id           UUID PRIMARY KEY,
    user_id      UUID NOT NULL UNIQUE REFERENCES users (id) ON DELETE CASCADE,
    -- SHA-256 de la llave, en hexadecimal. La llave nunca se guarda: solo se muestra al crearla.
    key_hash     VARCHAR(64) NOT NULL UNIQUE,
    -- El principio de la llave, para que la persona reconozca cuál tiene conectada.
    key_prefix   VARCHAR(16) NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL,
    last_used_at TIMESTAMPTZ
);
