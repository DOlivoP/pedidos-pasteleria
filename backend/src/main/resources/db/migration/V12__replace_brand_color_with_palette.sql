-- Cada pastelería deja de escoger un color libre y escoge una de cuatro paletas completas.
-- La paleta trae todos los colores de la app, ya medidos para el contraste AA, así que la
-- base ya no necesita revisar el color.

ALTER TABLE shops
    ADD COLUMN palette VARCHAR(20) NOT NULL DEFAULT 'FRESA'
        CONSTRAINT shops_palette_valid CHECK (palette IN ('FRESA', 'PISTACHE', 'MORA', 'CARAMELO'));

-- Cada color de la lista anterior pasa a la paleta de su mismo tono. El verde azulado era el
-- color por defecto, así que quien lo tiene casi seguro nunca escogió uno: recibe el nuevo
-- valor por defecto, Fresa. Un color fuera de la lista también se queda con Fresa.
UPDATE shops
SET palette = CASE primary_color
    WHEN '#15803d' THEN 'PISTACHE'
    WHEN '#1d4ed8' THEN 'MORA'
    WHEN '#6d28d9' THEN 'MORA'
    WHEN '#c2410c' THEN 'CARAMELO'
    WHEN '#92400e' THEN 'CARAMELO'
    ELSE 'FRESA'
END;

ALTER TABLE shops DROP COLUMN primary_color;
