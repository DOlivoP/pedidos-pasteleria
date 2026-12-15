-- Cada pastelería define sus productos con grupos de opciones (Tamaño, Sabor, Relleno...) en
-- lugar de tener pastel y cupcakes fijos. Esta migración crea las tablas nuevas, convierte la
-- lista de precios de cada pastelería en productos y pasa los pedidos, las solicitudes y los
-- modelos del catálogo al formato nuevo. Al final borra las tablas de antes.

-- 1. Tablas nuevas -----------------------------------------------------------------------------

-- El envío a domicilio era parte de la lista de precios; ahora es un dato de la pastelería.
ALTER TABLE shops
    ADD COLUMN delivery_fee NUMERIC(10, 2) NOT NULL DEFAULT 80 CHECK (delivery_fee >= 0);

CREATE TABLE products (
    id          UUID           PRIMARY KEY,
    shop_id     UUID           NOT NULL REFERENCES shops (id),
    name        VARCHAR(80)    NOT NULL CHECK (btrim(name) <> ''),
    category    VARCHAR(40)    NOT NULL DEFAULT '',
    description VARCHAR(2000)  NOT NULL DEFAULT '',
    photo_id    UUID           UNIQUE REFERENCES photos (id),
    -- El precio por pieza cuando ningún grupo define el precio (por ejemplo, un cupcake).
    base_price  NUMERIC(10, 2) NOT NULL CHECK (base_price >= 0),
    -- Si sale en el link para clientes.
    visible     BOOLEAN        NOT NULL DEFAULT true,
    position    INTEGER        NOT NULL,
    -- El asistente de IA busca los productos por nombre, así que no puede haber dos iguales.
    CONSTRAINT products_name_unique UNIQUE (shop_id, name),
    CONSTRAINT products_position_unique UNIQUE (shop_id, position) DEFERRABLE INITIALLY DEFERRED
);

CREATE INDEX products_shop_idx ON products (shop_id);

-- Los grupos de opciones de un producto, en el orden en que se muestran.
CREATE TABLE option_groups (
    id         UUID        PRIMARY KEY,
    product_id UUID        NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    position   INTEGER     NOT NULL,
    name       VARCHAR(60) NOT NULL CHECK (btrim(name) <> ''),
    -- Si hay que escoger al menos una opción.
    required   BOOLEAN     NOT NULL,
    -- Si se pueden escoger varias (como los extras) o solo una (como el tamaño).
    multiple   BOOLEAN     NOT NULL,
    -- Si la opción escogida es el precio completo de la pieza, como el tamaño de un pastel. Si no,
    -- cada opción suma su precio al de la pieza.
    sets_price BOOLEAN     NOT NULL,
    -- Un grupo que define el precio necesita exactamente una opción: obligatorio y de una sola.
    CONSTRAINT option_groups_price_setter CHECK (NOT sets_price OR (required AND NOT multiple))
);

CREATE INDEX option_groups_product_idx ON option_groups (product_id);

CREATE TABLE product_options (
    id       UUID           PRIMARY KEY,
    group_id UUID           NOT NULL REFERENCES option_groups (id) ON DELETE CASCADE,
    position INTEGER        NOT NULL,
    name     VARCHAR(80)    NOT NULL CHECK (btrim(name) <> ''),
    price    NUMERIC(10, 2) NOT NULL CHECK (price >= 0)
);

CREATE INDEX product_options_group_idx ON product_options (group_id);

-- Los renglones de un pedido. Guardan una copia del producto como estaba al hacer el pedido:
-- si la pastelería lo renombra, le cambia el precio o lo borra, el pedido no cambia.
CREATE TABLE order_lines (
    id           UUID           PRIMARY KEY,
    order_id     UUID           NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
    position     INTEGER        NOT NULL,
    -- De qué producto salió, para las estadísticas y para editarlo. Si el producto se borra, el
    -- renglón se queda con su copia y este campo pasa a NULL.
    product_id   UUID           REFERENCES products (id) ON DELETE SET NULL,
    product_name VARCHAR(80)    NOT NULL,
    quantity     INTEGER        NOT NULL CHECK (quantity > 0),
    -- El precio de una pieza con sus opciones. NULL en los pedidos de antes de los productos, que
    -- solo guardaban el total.
    unit_price   NUMERIC(10, 2) CHECK (unit_price >= 0)
);

CREATE INDEX order_lines_order_idx ON order_lines (order_id);
CREATE INDEX order_lines_product_idx ON order_lines (product_id);

-- Las opciones escogidas en cada renglón, también como copia.
CREATE TABLE order_line_options (
    line_id     UUID           NOT NULL REFERENCES order_lines (id) ON DELETE CASCADE,
    position    INTEGER        NOT NULL,
    -- Sin llave foránea: la opción puede desaparecer del producto y el renglón conserva su copia.
    option_id   UUID,
    group_name  VARCHAR(60)    NOT NULL,
    option_name VARCHAR(80)    NOT NULL,
    price       NUMERIC(10, 2) CHECK (price >= 0),
    PRIMARY KEY (line_id, position)
);

-- 2. La lista de precios de cada pastelería se vuelve productos --------------------------------

-- Los precios de cada pastelería. Las que nunca guardaron su lista usaban la de ejemplo
-- (PriceList.defaults), así que reciben esos mismos valores.
CREATE TEMPORARY TABLE old_prices ON COMMIT DROP AS
SELECT s.id                          AS shop_id,
       coalesce(p.cake_round, 45)    AS cake_round,
       coalesce(p.cake_sheet, 40)    AS cake_sheet,
       coalesce(p.cupcake, 30)       AS cupcake,
       coalesce(p.delivery, 80)      AS delivery,
       p.shop_id IS NOT NULL         AS saved
FROM shops s
LEFT JOIN price_lists p ON p.shop_id = s.id;

CREATE TEMPORARY TABLE old_options ON COMMIT DROP AS
SELECT shop_id, kind, name, amount, position
FROM price_options
UNION ALL
SELECT op.shop_id, d.kind, d.name, d.amount, d.position
FROM old_prices op
CROSS JOIN (VALUES
    ('FLAVOR', 'Vainilla', 0, 0), ('FLAVOR', 'Chocolate', 0, 1), ('FLAVOR', 'Red velvet', 5, 2),
    ('FLAVOR', 'Tres leches', 8, 3), ('FLAVOR', 'Zanahoria', 5, 4),
    ('FILLING', 'Fresa', 0, 5), ('FILLING', 'Cajeta', 0, 6), ('FILLING', 'Durazno', 3, 7),
    ('FILLING', 'Mango', 4, 8), ('FILLING', 'Queso crema', 5, 9), ('FILLING', 'Nuez', 6, 10),
    ('FILLING', 'Nutella', 8, 11),
    ('EXTRA', 'Topper', 80, 12), ('EXTRA', 'Letrero de chocolate', 60, 13),
    ('EXTRA', 'Flores naturales', 150, 14), ('EXTRA', 'Figura de fondant', 120, 15), ('EXTRA', 'Velas', 30, 16)
) AS d (kind, name, amount, position)
WHERE NOT op.saved;

UPDATE shops s SET delivery_fee = op.delivery FROM old_prices op WHERE op.shop_id = s.id;

-- Tres productos por pastelería. Antes, el pastel se cobraba por persona según su forma; ahora
-- cada tamaño tiene su precio completo, así que redondo y de plancha son productos distintos.
CREATE TEMPORARY TABLE new_products ON COMMIT DROP AS
SELECT gen_random_uuid() AS id, op.shop_id, k.kind, k.name, k.category, k.position,
       CASE k.kind WHEN 'CUPCAKE' THEN op.cupcake ELSE 0 END AS base_price,
       CASE k.kind WHEN 'ROUND' THEN op.cake_round WHEN 'SHEET' THEN op.cake_sheet END AS per_person
FROM old_prices op
CROSS JOIN (VALUES
    ('ROUND', 'Pastel redondo', 'Pasteles', 0),
    ('SHEET', 'Pastel de plancha', 'Pasteles', 1),
    ('CUPCAKE', 'Cupcakes', 'Cupcakes', 2)
) AS k (kind, name, category, position);

INSERT INTO products (id, shop_id, name, category, base_price, position)
SELECT id, shop_id, name, category, base_price, position FROM new_products;

-- Los grupos. Los pasteles tienen Tamaño (define el precio), Sabor del pan, Relleno y Extras;
-- los cupcakes, Sabor y Relleno. Sabor y relleno no son obligatorios porque antes se podían
-- dejar vacíos.
CREATE TEMPORARY TABLE new_groups ON COMMIT DROP AS
SELECT gen_random_uuid() AS id, np.id AS product_id, np.shop_id, np.kind AS product_kind,
       g.kind, g.name, g.position, g.required, g.multiple, g.sets_price
FROM new_products np
CROSS JOIN (VALUES
    ('SIZE', 'Tamaño', 0, true, false, true),
    ('FLAVOR', 'Sabor del pan', 1, false, false, false),
    ('FILLING', 'Relleno', 2, false, false, false),
    ('EXTRA', 'Extras', 3, false, true, false)
) AS g (kind, name, position, required, multiple, sets_price)
WHERE np.kind IN ('ROUND', 'SHEET')
UNION ALL
SELECT gen_random_uuid(), np.id, np.shop_id, np.kind, g.kind, g.name, g.position, false, false, false
FROM new_products np
CROSS JOIN (VALUES ('FLAVOR', 'Sabor', 0), ('FILLING', 'Relleno', 1)) AS g (kind, name, position)
WHERE np.kind = 'CUPCAKE';

INSERT INTO option_groups (id, product_id, position, name, required, multiple, sets_price)
SELECT id, product_id, position, name, required, multiple, sets_price FROM new_groups;

-- Las opciones. Los tamaños cuestan lo que costaba ese número de personas. Los recargos de sabor
-- y relleno eran por porción: en los cupcakes una porción es una pieza y se conservan; en los
-- pasteles dependían del tamaño, así que quedan en cero y la pastelería los ajusta en Productos.
CREATE TEMPORARY TABLE new_options ON COMMIT DROP AS
SELECT gen_random_uuid() AS id, ng.id AS group_id, ng.product_id, ng.shop_id, ng.product_kind, ng.kind AS group_kind,
       s.people || ' personas' AS name, s.position, np.per_person * s.people AS price
FROM new_groups ng
JOIN new_products np ON np.id = ng.product_id
CROSS JOIN (VALUES (10, 0), (15, 1), (20, 2), (25, 3), (30, 4), (40, 5), (50, 6)) AS s (people, position)
WHERE ng.kind = 'SIZE'
UNION ALL
SELECT gen_random_uuid(), ng.id, ng.product_id, ng.shop_id, ng.product_kind, ng.kind, oo.name,
       row_number() OVER (PARTITION BY ng.id ORDER BY oo.position) - 1,
       CASE WHEN ng.product_kind = 'CUPCAKE' OR ng.kind = 'EXTRA' THEN oo.amount ELSE 0 END
FROM new_groups ng
JOIN old_options oo ON oo.shop_id = ng.shop_id AND oo.kind = ng.kind
WHERE ng.kind IN ('FLAVOR', 'FILLING', 'EXTRA');

INSERT INTO product_options (id, group_id, position, name, price)
SELECT id, group_id, position, name, price FROM new_options;

-- Busca una opción por nombre dentro de un grupo de un producto, sin importar mayúsculas.
CREATE FUNCTION pg_temp.option_id(p_product UUID, p_group TEXT, p_name TEXT) RETURNS UUID AS $$
    SELECT id FROM new_options
    WHERE product_id = p_product AND group_kind = p_group AND lower(btrim(name)) = lower(btrim(p_name))
    LIMIT 1
$$ LANGUAGE sql STABLE;

-- 3. Los pedidos -------------------------------------------------------------------------------

-- Cada producto de antes es un renglón con el mismo id. Un pastel es una pieza; los cupcakes
-- conservan su cantidad. Sin precio por renglón, porque antes solo se guardaba el total.
INSERT INTO order_lines (id, order_id, position, product_id, product_name, quantity, unit_price)
SELECT i.id, i.order_id, i.position, np.id, np.name,
       CASE WHEN i.kind = 'CAKE' THEN 1 ELSE i.quantity END,
       NULL
FROM order_items i
JOIN orders o ON o.id = i.order_id
JOIN new_products np ON np.shop_id = o.shop_id
    AND np.kind = CASE WHEN i.kind = 'CUPCAKE' THEN 'CUPCAKE' ELSE i.shape END;

-- Las opciones de cada renglón: el tamaño, el sabor y relleno de cada piso (o de los cupcakes)
-- y, en el primer renglón del pedido, los extras del pedido. Con un solo piso, sabor y relleno
-- van en sus grupos; con varios, cada piso se anota aparte.
CREATE TEMPORARY TABLE line_options ON COMMIT DROP AS
SELECT ol.id AS line_id, 0 AS sort1, 0 AS sort2,
       pg_temp.option_id(ol.product_id, 'SIZE', i.people || ' personas') AS option_id,
       'Tamaño' AS group_name, i.people || ' personas' AS option_name
FROM order_lines ol JOIN order_items i ON i.id = ol.id
WHERE i.kind = 'CAKE'
UNION ALL
SELECT ol.id, 1, t.position * 2,
       CASE WHEN n.tiers = 1 THEN pg_temp.option_id(ol.product_id, 'FLAVOR', t.flavor) END,
       CASE WHEN n.tiers = 1 THEN 'Sabor del pan' ELSE 'Piso ' || (t.position + 1) || ', sabor' END,
       t.flavor
FROM order_lines ol
JOIN cake_tiers t ON t.item_id = ol.id
JOIN (SELECT item_id, count(*) AS tiers FROM cake_tiers GROUP BY item_id) n ON n.item_id = ol.id
WHERE btrim(t.flavor) <> ''
UNION ALL
SELECT ol.id, 1, t.position * 2 + 1,
       CASE WHEN n.tiers = 1 THEN pg_temp.option_id(ol.product_id, 'FILLING', t.filling) END,
       CASE WHEN n.tiers = 1 THEN 'Relleno' ELSE 'Piso ' || (t.position + 1) || ', relleno' END,
       t.filling
FROM order_lines ol
JOIN cake_tiers t ON t.item_id = ol.id
JOIN (SELECT item_id, count(*) AS tiers FROM cake_tiers GROUP BY item_id) n ON n.item_id = ol.id
WHERE btrim(t.filling) <> ''
UNION ALL
SELECT ol.id, 1, 0, pg_temp.option_id(ol.product_id, 'FLAVOR', i.flavor), 'Sabor', i.flavor
FROM order_lines ol JOIN order_items i ON i.id = ol.id
WHERE i.kind = 'CUPCAKE' AND btrim(i.flavor) <> ''
UNION ALL
SELECT ol.id, 1, 1, pg_temp.option_id(ol.product_id, 'FILLING', i.filling), 'Relleno', i.filling
FROM order_lines ol JOIN order_items i ON i.id = ol.id
WHERE i.kind = 'CUPCAKE' AND btrim(i.filling) <> ''
UNION ALL
SELECT ol.id, 2, e.position, pg_temp.option_id(ol.product_id, 'EXTRA', e.name), 'Extras', e.name
FROM order_lines ol
JOIN order_extras e ON e.order_id = ol.order_id
WHERE ol.position = (SELECT min(position) FROM order_lines WHERE order_id = ol.order_id);

INSERT INTO order_line_options (line_id, position, option_id, group_name, option_name, price)
SELECT line_id, row_number() OVER (PARTITION BY line_id ORDER BY sort1, sort2) - 1,
       option_id, group_name, option_name, NULL
FROM line_options;

-- 4. Las solicitudes ---------------------------------------------------------------------------

-- Guardan sus productos en JSON. Se convierten igual que los pedidos, con la misma forma que
-- usa la API para los renglones.
CREATE TEMPORARY TABLE request_items ON COMMIT DROP AS
SELECT r.id AS request_id, item.value AS item, (item.ordinality - 1)::int AS position, np.id AS product_id, np.name AS product_name
FROM order_requests r
CROSS JOIN LATERAL jsonb_array_elements(r.content -> 'items') WITH ORDINALITY AS item (value, ordinality)
JOIN new_products np ON np.shop_id = r.shop_id
    AND np.kind = CASE WHEN item.value ->> 'kind' = 'cupcake' THEN 'CUPCAKE' ELSE upper(item.value ->> 'shape') END;

CREATE TEMPORARY TABLE request_options ON COMMIT DROP AS
SELECT ri.request_id, ri.position AS item_position, 0 AS sort1, 0 AS sort2, ri.product_id,
       'SIZE' AS group_kind, 'Tamaño' AS group_name, (ri.item ->> 'people') || ' personas' AS option_name
FROM request_items ri WHERE ri.item ->> 'kind' = 'cake'
UNION ALL
SELECT ri.request_id, ri.position, 1, (t.ordinality - 1)::int * 2, ri.product_id,
       CASE WHEN jsonb_array_length(ri.item -> 'tiers') = 1 THEN 'FLAVOR' END,
       CASE WHEN jsonb_array_length(ri.item -> 'tiers') = 1 THEN 'Sabor del pan' ELSE 'Piso ' || t.ordinality || ', sabor' END,
       t.value ->> 'flavor'
FROM request_items ri
CROSS JOIN LATERAL jsonb_array_elements(ri.item -> 'tiers') WITH ORDINALITY AS t (value, ordinality)
WHERE ri.item ->> 'kind' = 'cake' AND btrim(t.value ->> 'flavor') <> ''
UNION ALL
SELECT ri.request_id, ri.position, 1, (t.ordinality - 1)::int * 2 + 1, ri.product_id,
       CASE WHEN jsonb_array_length(ri.item -> 'tiers') = 1 THEN 'FILLING' END,
       CASE WHEN jsonb_array_length(ri.item -> 'tiers') = 1 THEN 'Relleno' ELSE 'Piso ' || t.ordinality || ', relleno' END,
       t.value ->> 'filling'
FROM request_items ri
CROSS JOIN LATERAL jsonb_array_elements(ri.item -> 'tiers') WITH ORDINALITY AS t (value, ordinality)
WHERE ri.item ->> 'kind' = 'cake' AND btrim(t.value ->> 'filling') <> ''
UNION ALL
SELECT ri.request_id, ri.position, 1, 0, ri.product_id, 'FLAVOR', 'Sabor', ri.item ->> 'flavor'
FROM request_items ri WHERE ri.item ->> 'kind' = 'cupcake' AND btrim(ri.item ->> 'flavor') <> ''
UNION ALL
SELECT ri.request_id, ri.position, 1, 1, ri.product_id, 'FILLING', 'Relleno', ri.item ->> 'filling'
FROM request_items ri WHERE ri.item ->> 'kind' = 'cupcake' AND btrim(ri.item ->> 'filling') <> ''
UNION ALL
SELECT ri.request_id, ri.position, 2, (e.ordinality)::int, ri.product_id, 'EXTRA', 'Extras', e.value #>> '{}'
FROM request_items ri
JOIN order_requests r ON r.id = ri.request_id
CROSS JOIN LATERAL jsonb_array_elements(coalesce(r.content -> 'extras', '[]'::jsonb)) WITH ORDINALITY AS e (value, ordinality)
WHERE ri.position = 0;

UPDATE order_requests r
SET content = jsonb_build_object(
    'lines', coalesce((
        SELECT jsonb_agg(jsonb_build_object(
                   'id', NULL,
                   'productId', ri.product_id,
                   'productName', ri.product_name,
                   'quantity', CASE WHEN ri.item ->> 'kind' = 'cake' THEN 1 ELSE (ri.item ->> 'quantity')::int END,
                   'unitPrice', NULL,
                   'options', coalesce((
                       SELECT jsonb_agg(jsonb_build_object(
                                  'optionId', CASE WHEN ro.group_kind IS NOT NULL THEN pg_temp.option_id(ro.product_id, ro.group_kind, ro.option_name) END,
                                  'group', ro.group_name,
                                  'name', ro.option_name,
                                  'price', NULL)
                              ORDER BY ro.sort1, ro.sort2)
                       FROM request_options ro
                       WHERE ro.request_id = ri.request_id AND ro.item_position = ri.position), '[]'::jsonb))
               ORDER BY ri.position)
        FROM request_items ri WHERE ri.request_id = r.id), '[]'::jsonb),
    'design', coalesce(r.content -> 'design', '""'::jsonb),
    'delivery', r.content -> 'delivery');

-- 5. Los modelos del catálogo ------------------------------------------------------------------

-- Cada modelo pasa a ser del producto de su primer pastel o cupcakes, con las opciones de ese
-- producto que se puedan reconocer por nombre. Si su tamaño no está en la lista nueva, el modelo
-- queda sin tamaño y la pastelería lo completa en Productos.
ALTER TABLE catalog_models
    ADD COLUMN product_id UUID REFERENCES products (id),
    ADD COLUMN option_ids JSONB NOT NULL DEFAULT '[]'::jsonb;

UPDATE catalog_models m
SET product_id = np.id
FROM new_products np
WHERE np.shop_id = m.shop_id
  AND np.kind = CASE WHEN m.content #>> '{items,0,kind}' = 'cupcake' THEN 'CUPCAKE' ELSE upper(m.content #>> '{items,0,shape}') END;

UPDATE catalog_models m
SET option_ids = coalesce((
    SELECT jsonb_agg(found.id ORDER BY found.sort)
    FROM (
        SELECT pg_temp.option_id(m.product_id, 'SIZE', (m.content #>> '{items,0,people}') || ' personas') AS id, 0 AS sort
        UNION ALL
        SELECT pg_temp.option_id(m.product_id, 'FLAVOR', coalesce(m.content #>> '{items,0,tiers,0,flavor}', m.content #>> '{items,0,flavor}')), 1
        UNION ALL
        SELECT pg_temp.option_id(m.product_id, 'FILLING', coalesce(m.content #>> '{items,0,tiers,0,filling}', m.content #>> '{items,0,filling}')), 2
        UNION ALL
        SELECT pg_temp.option_id(m.product_id, 'EXTRA', e.value #>> '{}'), 3 + e.ordinality::int
        FROM jsonb_array_elements(coalesce(m.content -> 'extras', '[]'::jsonb)) WITH ORDINALITY AS e (value, ordinality)
    ) found
    WHERE found.id IS NOT NULL), '[]'::jsonb);

ALTER TABLE catalog_models
    ALTER COLUMN product_id SET NOT NULL,
    ALTER COLUMN option_ids DROP DEFAULT,
    DROP COLUMN content;

CREATE INDEX catalog_models_product_idx ON catalog_models (product_id);

-- 6. Lo que ya no se usa -----------------------------------------------------------------------

DROP TABLE cake_tiers;
DROP TABLE order_items;
DROP TABLE order_extras;
DROP TABLE price_options;
DROP TABLE price_lists;

-- La función de ayuda vive solo en esta sesión; se borra para no dejarla en la conexión.
DROP FUNCTION pg_temp.option_id(UUID, TEXT, TEXT);
