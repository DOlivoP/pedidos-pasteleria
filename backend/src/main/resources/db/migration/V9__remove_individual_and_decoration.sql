-- La app deja de ofrecer el pastel individual y el nivel de decoración. Esta migración borra lo
-- que quedaba de los dos en la base.
--
-- Al borrar un pedido, una solicitud o un modelo, sus fotos se marcan como sin usar. La limpieza
-- de fotos (PhotoCleanupJob) borra el archivo del almacenamiento la siguiente vez que corra,
-- porque estas fotos tienen más de un día.

-- 1. Productos individuales de los pedidos.
DELETE FROM order_items WHERE kind = 'INDIVIDUAL';

-- Pedidos que se quedaron sin productos (solo tenían individuales).
CREATE TEMPORARY TABLE empty_orders ON COMMIT DROP AS
SELECT o.id FROM orders o
WHERE NOT EXISTS (SELECT 1 FROM order_items i WHERE i.order_id = o.id);

-- Las solicitudes aceptadas que crearon esos pedidos se van con ellos: una solicitud aceptada
-- necesita su pedido.
UPDATE photos SET attached = false
WHERE id IN (
    SELECT reference_photo_id FROM order_requests
    WHERE order_id IN (SELECT id FROM empty_orders) AND reference_photo_id IS NOT NULL
);
DELETE FROM order_requests WHERE order_id IN (SELECT id FROM empty_orders);

UPDATE photos SET attached = false
WHERE id IN (SELECT photo_id FROM order_photos WHERE order_id IN (SELECT id FROM empty_orders));
-- Productos, pisos, extras, pagos y fotos del pedido se borran solos (ON DELETE CASCADE).
DELETE FROM orders WHERE id IN (SELECT id FROM empty_orders);

ALTER TABLE order_items DROP CONSTRAINT order_items_kind_check;
ALTER TABLE order_items ADD CONSTRAINT order_items_kind_check CHECK (kind IN ('CAKE', 'CUPCAKE'));
ALTER TABLE order_items DROP CONSTRAINT order_items_columns_by_kind;
ALTER TABLE order_items ADD CONSTRAINT order_items_columns_by_kind CHECK (
    (kind = 'CAKE'
        AND people > 0 AND shape IS NOT NULL
        AND quantity IS NULL AND flavor IS NULL AND filling IS NULL)
    OR (kind = 'CUPCAKE'
        AND quantity > 0 AND flavor IS NOT NULL AND filling IS NOT NULL
        AND people IS NULL AND shape IS NULL)
);

-- 2. Solicitudes y modelos guardan sus productos en JSON: se quitan los individuales de la lista.
UPDATE order_requests
SET content = jsonb_set(content - 'decoration', '{items}',
        jsonb_path_query_array(content -> 'items', '$[*] ? (@.kind != "individual")'));

UPDATE catalog_models
SET content = jsonb_set(content, '{items}',
        jsonb_path_query_array(content -> 'items', '$[*] ? (@.kind != "individual")'));

-- Las solicitudes y los modelos que se quedaron sin productos se borran. Las solicitudes
-- aceptadas se quedan, porque su pedido sigue existiendo.
UPDATE photos SET attached = false
WHERE id IN (
    SELECT reference_photo_id FROM order_requests
    WHERE jsonb_array_length(content -> 'items') = 0 AND status <> 'ACCEPTED' AND reference_photo_id IS NOT NULL
);
DELETE FROM order_requests WHERE jsonb_array_length(content -> 'items') = 0 AND status <> 'ACCEPTED';

UPDATE photos SET attached = false
WHERE id IN (SELECT photo_id FROM catalog_models WHERE jsonb_array_length(content -> 'items') = 0);
DELETE FROM catalog_models WHERE jsonb_array_length(content -> 'items') = 0;

-- 3. Columnas que ya no se usan.
ALTER TABLE orders DROP COLUMN decoration;
ALTER TABLE catalog_models DROP COLUMN decoration;
ALTER TABLE price_lists
    DROP COLUMN individual,
    DROP COLUMN decoration_simple,
    DROP COLUMN decoration_medium,
    DROP COLUMN decoration_elaborate;
