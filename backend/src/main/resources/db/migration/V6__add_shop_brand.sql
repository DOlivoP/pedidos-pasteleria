-- La marca de cada pastelería: su logo y su color principal. El nombre y el slug ya estaban.

ALTER TABLE shops
    -- El logo es una foto más (Fase 12). UNIQUE: dos pastelerías no comparten el mismo archivo.
    ADD COLUMN logo_photo_id UUID UNIQUE REFERENCES photos (id),
    -- Siempre "#" y seis dígitos en minúsculas. El contraste contra el blanco lo revisa la API,
    -- porque una restricción CHECK no puede hacer esa cuenta de forma legible.
    ADD COLUMN primary_color VARCHAR(7) NOT NULL DEFAULT '#0f766e'
        CONSTRAINT shops_primary_color_format CHECK (primary_color ~ '^#[0-9a-f]{6}$'),
    -- Ahora la dueña puede escribir su slug, así que la base también revisa el formato.
    ADD CONSTRAINT shops_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
