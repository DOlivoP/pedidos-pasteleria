-- Los pedidos y lo que cuelga de ellos: productos, pisos de pastel, extras y pagos.
-- Las tablas hijas no llevan shop_id: pertenecen a un pedido, y el pedido ya dice de qué pastelería es.

CREATE TABLE orders (
    id               UUID          PRIMARY KEY,
    shop_id          UUID          NOT NULL REFERENCES shops (id),

    -- El cliente va dentro del pedido (en Java es un @Embeddable).
    customer_name    VARCHAR(120)  NOT NULL,
    customer_phone   VARCHAR(20)   NOT NULL,
    channel          VARCHAR(20)   NOT NULL
        CHECK (channel IN ('WHATSAPP', 'FACEBOOK', 'IN_PERSON', 'LINK')),

    decoration       VARCHAR(20)   NOT NULL
        CHECK (decoration IN ('SIMPLE', 'MEDIUM', 'ELABORATE')),
    design           VARCHAR(2000) NOT NULL DEFAULT '',

    delivery_at      TIMESTAMPTZ   NOT NULL,
    delivery_method  VARCHAR(20)   NOT NULL
        CHECK (delivery_method IN ('PICKUP', 'DELIVERY')),
    delivery_address VARCHAR(300),
    -- A domicilio necesita dirección; si pasan por él, no lleva.
    CONSTRAINT orders_delivery_address CHECK (
        (delivery_method = 'DELIVERY' AND delivery_address IS NOT NULL AND btrim(delivery_address) <> '')
        OR (delivery_method = 'PICKUP' AND delivery_address IS NULL)
    ),

    -- Dinero siempre en NUMERIC, nunca en float: 0.1 + 0.2 tiene que dar 0.3.
    total_price      NUMERIC(10, 2) NOT NULL CHECK (total_price > 0),
    status           VARCHAR(20)   NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'DELIVERED', 'CANCELLED')),

    created_by       UUID          NOT NULL REFERENCES users (id),
    created_at       TIMESTAMPTZ   NOT NULL DEFAULT now(),
    -- Bloqueo optimista: sube en cada cambio. Si dos personas editan a la vez, la segunda recibe un error.
    version          BIGINT        NOT NULL DEFAULT 0
);

-- La consulta más común: los pedidos de una pastelería entre dos fechas.
CREATE INDEX orders_shop_delivery_idx ON orders (shop_id, delivery_at);

-- Los tres tipos de producto en una sola tabla. kind dice cuál es (en Java, herencia SINGLE_TABLE).
CREATE TABLE order_items (
    id       UUID        PRIMARY KEY,
    order_id UUID        NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
    -- El orden en que se muestran dentro del pedido.
    position INTEGER     NOT NULL,
    kind     VARCHAR(20) NOT NULL CHECK (kind IN ('CAKE', 'CUPCAKE', 'INDIVIDUAL')),

    -- Solo pasteles.
    people   INTEGER,
    shape    VARCHAR(10) CHECK (shape IN ('ROUND', 'SHEET')),

    -- Solo cupcakes e individuales.
    quantity INTEGER,
    flavor   VARCHAR(80),
    filling  VARCHAR(80),

    -- Cada tipo llena sus columnas y deja vacías las del otro.
    CONSTRAINT order_items_columns_by_kind CHECK (
        (kind = 'CAKE'
            AND people > 0 AND shape IS NOT NULL
            AND quantity IS NULL AND flavor IS NULL AND filling IS NULL)
        OR (kind IN ('CUPCAKE', 'INDIVIDUAL')
            AND quantity > 0 AND flavor IS NOT NULL AND filling IS NOT NULL
            AND people IS NULL AND shape IS NULL)
    )
);

CREATE INDEX order_items_order_idx ON order_items (order_id);

-- Los pisos de un pastel, de abajo hacia arriba.
CREATE TABLE cake_tiers (
    item_id  UUID        NOT NULL REFERENCES order_items (id) ON DELETE CASCADE,
    position INTEGER     NOT NULL,
    flavor   VARCHAR(80) NOT NULL,
    filling  VARCHAR(80) NOT NULL,
    PRIMARY KEY (item_id, position)
);

-- Los extras se guardan con su nombre copiado: si la lista de precios cambia, el pedido no.
CREATE TABLE order_extras (
    order_id UUID        NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
    position INTEGER     NOT NULL,
    name     VARCHAR(80) NOT NULL,
    PRIMARY KEY (order_id, position)
);

CREATE TABLE payments (
    id          UUID           PRIMARY KEY,
    order_id    UUID           NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
    amount      NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
    paid_at     TIMESTAMPTZ    NOT NULL DEFAULT now(),
    received_by UUID           NOT NULL REFERENCES users (id)
);

CREATE INDEX payments_order_idx ON payments (order_id);
