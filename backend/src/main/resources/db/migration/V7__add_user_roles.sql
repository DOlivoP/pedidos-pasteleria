-- Roles del equipo: la dueña (OWNER) cambia precios, marca y equipo; el resto (STAFF), no.

ALTER TABLE users
    ADD COLUMN role VARCHAR(10) NOT NULL DEFAULT 'STAFF'
        CONSTRAINT users_role_valid CHECK (role IN ('OWNER', 'STAFF')),
    -- Quitar a alguien del equipo no borra su fila: sus pedidos y pagos la siguen apuntando
    -- (created_by, received_by). Se marca cuándo salió y ya no puede entrar.
    ADD COLUMN removed_at TIMESTAMPTZ;

-- En cada pastelería que ya existía, la primera persona que se registró queda como dueña.
-- DISTINCT ON se queda con la primera fila de cada shop_id según el ORDER BY.
UPDATE users SET role = 'OWNER'
WHERE id IN (SELECT DISTINCT ON (shop_id) id FROM users ORDER BY shop_id, created_at, id);

-- El DEFAULT solo servía para las filas que ya existían. De aquí en adelante, quien crea un
-- usuario tiene que decir su rol.
ALTER TABLE users ALTER COLUMN role DROP DEFAULT;
