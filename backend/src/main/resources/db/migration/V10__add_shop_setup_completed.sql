-- Cuándo terminó (o saltó) la dueña la configuración inicial. Mientras sea null, la app le
-- muestra los pasos para poner nombre, logo, color, precios y su link para clientes.
ALTER TABLE shops ADD COLUMN setup_completed_at TIMESTAMPTZ;

-- Las pastelerías que ya existían ya están en uso: no se les muestra la configuración.
UPDATE shops SET setup_completed_at = now();
