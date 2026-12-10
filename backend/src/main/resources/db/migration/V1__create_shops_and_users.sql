-- Cada pastelería y su equipo. Todo lo demás cuelga de shops por shop_id.

CREATE TABLE shops (
    id         UUID         PRIMARY KEY,
    name       VARCHAR(120) NOT NULL,
    -- La parte final del link para clientes: #/p/<slug>.
    slug       VARCHAR(60)  NOT NULL UNIQUE,
    -- "Hoy" depende de dónde está la pastelería, no de dónde corre el servidor.
    time_zone  VARCHAR(60)  NOT NULL DEFAULT 'America/Mexico_City',
    created_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- "user" es una palabra reservada en PostgreSQL, por eso la tabla se llama users.
CREATE TABLE users (
    id         UUID         PRIMARY KEY,
    shop_id    UUID         NOT NULL REFERENCES shops (id),
    name       VARCHAR(120) NOT NULL,
    -- Se entra con correo o con celular; al menos uno de los dos.
    email      VARCHAR(254) UNIQUE,
    phone      VARCHAR(10)  UNIQUE,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT users_contact_required CHECK (email IS NOT NULL OR phone IS NOT NULL),
    CONSTRAINT users_phone_digits CHECK (phone IS NULL OR phone ~ '^[0-9]{10}$')
);

CREATE INDEX users_shop_idx ON users (shop_id);
