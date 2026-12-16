-- La contraseña es opcional: quien no la crea sigue entrando con un código por correo.
-- Se guarda solo el hash de BCrypt (60 caracteres, con el costo y la sal adentro), nunca la contraseña.
ALTER TABLE users ADD COLUMN password_hash VARCHAR(60);
