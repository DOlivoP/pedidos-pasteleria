-- La lista de precios de cada pastelería y las solicitudes que mandan los clientes desde el link.

-- Una fila por pastelería con los precios fijos. Si una pastelería todavía no guarda su lista,
-- la API usa la de ejemplo.
CREATE TABLE price_lists (
    shop_id              UUID           PRIMARY KEY REFERENCES shops (id) ON DELETE CASCADE,
    cake_round           NUMERIC(10, 2) NOT NULL CHECK (cake_round > 0),
    cake_sheet           NUMERIC(10, 2) NOT NULL CHECK (cake_sheet > 0),
    extra_tier           NUMERIC(10, 2) NOT NULL CHECK (extra_tier >= 0),
    cupcake              NUMERIC(10, 2) NOT NULL CHECK (cupcake > 0),
    individual           NUMERIC(10, 2) NOT NULL CHECK (individual > 0),
    decoration_simple    NUMERIC(10, 2) NOT NULL CHECK (decoration_simple >= 0),
    decoration_medium    NUMERIC(10, 2) NOT NULL CHECK (decoration_medium >= 0),
    decoration_elaborate NUMERIC(10, 2) NOT NULL CHECK (decoration_elaborate >= 0),
    delivery             NUMERIC(10, 2) NOT NULL CHECK (delivery >= 0),
    updated_at           TIMESTAMPTZ    NOT NULL DEFAULT now()
);

-- Sabores, rellenos y extras de la lista, en el orden en que se muestran.
CREATE TABLE price_options (
    shop_id  UUID           NOT NULL REFERENCES price_lists (shop_id) ON DELETE CASCADE,
    position INTEGER        NOT NULL,
    kind     VARCHAR(10)    NOT NULL CHECK (kind IN ('FLAVOR', 'FILLING', 'EXTRA')),
    name     VARCHAR(80)    NOT NULL CHECK (btrim(name) <> ''),
    -- Lo que cuesta de más por porción (sabor y relleno) o su precio fijo (extra).
    amount   NUMERIC(10, 2) NOT NULL CHECK (amount >= 0),
    PRIMARY KEY (shop_id, position),
    -- DEFERRABLE INITIALLY DEFERRED: se revisa al hacer commit, no en cada UPDATE. Al reordenar,
    -- Hibernate cambia las filas una por una, y a la mitad dos podrían tener el mismo nombre.
    CONSTRAINT price_options_unique_name UNIQUE (shop_id, kind, name) DEFERRABLE INITIALLY DEFERRED
);

-- Lo que manda un cliente desde el link público. No es un pedido hasta que la pastelería lo acepta.
CREATE TABLE order_requests (
    id              UUID           PRIMARY KEY,
    shop_id         UUID           NOT NULL REFERENCES shops (id),

    -- Columnas para lo que se busca, se ordena o se muestra en la bandeja.
    customer_name   VARCHAR(120)   NOT NULL,
    customer_phone  VARCHAR(20)    NOT NULL,
    delivery_at     TIMESTAMPTZ    NOT NULL,
    estimated_price NUMERIC(10, 2) NOT NULL CHECK (estimated_price >= 0),

    -- Productos, decoración, extras, diseño y entrega, tal como los mandó el cliente. Una
    -- solicitud nunca se edita: al aceptarla, estos datos se copian a un pedido con sus tablas.
    content         JSONB          NOT NULL,

    status          VARCHAR(20)    NOT NULL DEFAULT 'NEW'
        CHECK (status IN ('NEW', 'ACCEPTED', 'REJECTED')),
    reviewed_by     UUID           REFERENCES users (id),
    reviewed_at     TIMESTAMPTZ,
    order_id        UUID           REFERENCES orders (id),
    created_at      TIMESTAMPTZ    NOT NULL DEFAULT now(),
    -- Si dos personas aceptan la misma solicitud a la vez, la segunda recibe un 409.
    version         BIGINT         NOT NULL DEFAULT 0,

    -- Una solicitud nueva no tiene revisión; una revisada sí. Solo la aceptada tiene pedido.
    CONSTRAINT order_requests_review CHECK (
        (status = 'NEW' AND reviewed_by IS NULL AND reviewed_at IS NULL AND order_id IS NULL)
        OR (status = 'REJECTED' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND order_id IS NULL)
        OR (status = 'ACCEPTED' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND order_id IS NOT NULL)
    )
);

-- La bandeja: las solicitudes de una pastelería, de la más nueva a la más vieja.
CREATE INDEX order_requests_shop_created_idx ON order_requests (shop_id, created_at DESC);
