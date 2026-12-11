-- Se entra solo con correo: mandar el código por SMS cuesta, y el proyecto es de gasto cero.
-- El teléfono de los clientes (pedidos y solicitudes) no cambia; ese es para WhatsApp.

-- Si alguien entra solo con teléfono, la migración se detiene en lugar de inventarle un correo.
-- Hay que pedirle su correo, guardarlo en users.email y volver a arrancar la API.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM users WHERE email IS NULL) THEN
        RAISE EXCEPTION 'Hay personas sin correo en users. Agrégales uno antes de quitar el teléfono.';
    END IF;
END $$;

ALTER TABLE users
    DROP CONSTRAINT users_contact_required,
    DROP CONSTRAINT users_phone_digits,
    DROP COLUMN phone,
    ALTER COLUMN email SET NOT NULL;

-- Los códigos pendientes duran 10 minutos; los que se mandaron a un teléfono ya no sirven.
DELETE FROM login_codes WHERE contact NOT LIKE '%@%';
ALTER TABLE login_codes RENAME COLUMN contact TO email;
