-- Las fotos, el catálogo de modelos y las fotos de cada pedido y solicitud.

-- Una fila por foto. El archivo vive en el almacenamiento S3; aquí solo se guarda dónde.
CREATE TABLE photos (
    id           UUID         PRIMARY KEY,
    shop_id      UUID         NOT NULL REFERENCES shops (id),
    -- La ruta del archivo dentro del bucket, por ejemplo "shops/<id de la pastelería>/<uuid>".
    storage_key  VARCHAR(200) NOT NULL UNIQUE,
    -- El tipo lo decide el servidor leyendo los primeros bytes, no lo que diga el navegador.
    content_type VARCHAR(20)  NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
    size_bytes   INTEGER      NOT NULL CHECK (size_bytes > 0),
    -- false mientras nadie la usa: recién subida, antes de guardar el modelo, pedido o solicitud.
    -- Las que siguen sin usarse un día después se borran solas cada noche.
    attached     BOOLEAN      NOT NULL DEFAULT false,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- Para la limpieza de cada noche: solo indexa las fotos sin usar, que son pocas.
CREATE INDEX photos_unattached_idx ON photos (created_at) WHERE NOT attached;

-- Los modelos del catálogo: pasteles que la pastelería ya hizo, con su foto.
CREATE TABLE catalog_models (
    id          UUID          PRIMARY KEY,
    shop_id     UUID          NOT NULL REFERENCES shops (id),
    name        VARCHAR(120)  NOT NULL CHECK (btrim(name) <> ''),
    description VARCHAR(2000) NOT NULL,
    photo_id    UUID          NOT NULL UNIQUE REFERENCES photos (id),
    decoration  VARCHAR(20)   NOT NULL CHECK (decoration IN ('SIMPLE', 'MEDIUM', 'ELABORATE')),
    -- Productos y extras del modelo, con la misma forma JSON que en los pedidos. Nunca se busca
    -- por ellos, así que no necesitan tablas propias.
    content     JSONB         NOT NULL,
    -- Si sale en el link para clientes.
    visible     BOOLEAN       NOT NULL,
    -- El orden en que se muestran. Al subir o bajar un modelo, dos filas intercambian su número;
    -- a la mitad del cambio estarían repetidos, por eso la regla se revisa al hacer commit.
    position    INTEGER       NOT NULL,
    CONSTRAINT catalog_models_position_unique UNIQUE (shop_id, position) DEFERRABLE INITIALLY DEFERRED
);

-- Las fotos de cada pedido: las de referencia y las del pastel terminado.
CREATE TABLE order_photos (
    order_id UUID        NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
    position INTEGER     NOT NULL,
    photo_id UUID        NOT NULL REFERENCES photos (id),
    kind     VARCHAR(20) NOT NULL CHECK (kind IN ('REFERENCE', 'FINISHED')),
    PRIMARY KEY (order_id, position),
    -- Al quitar una foto de en medio, Hibernate recorre las siguientes un lugar hacia arriba con
    -- UPDATE, y a la mitad una foto aparece dos veces. Por eso se revisa al hacer commit.
    CONSTRAINT order_photos_photo_unique UNIQUE (photo_id) DEFERRABLE INITIALLY DEFERRED
);

-- La foto que sube el cliente y el modelo del que partió. El modelo no lleva llave foránea:
-- la pastelería puede borrarlo después, y la solicitud conserva su nombre.
ALTER TABLE order_requests
    ADD COLUMN reference_photo_id UUID UNIQUE REFERENCES photos (id),
    ADD COLUMN model_id           UUID,
    ADD COLUMN model_name         VARCHAR(120);
