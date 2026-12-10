-- Códigos para entrar a la app. Hay a lo más uno pendiente por correo o teléfono:
-- pedir otro reemplaza al anterior, y al usarlo se borra.

CREATE TABLE login_codes (
    id               UUID         PRIMARY KEY,
    -- El correo en minúsculas o el celular de 10 dígitos, igual que en users.
    contact          VARCHAR(254) NOT NULL UNIQUE,
    -- Solo el hash (BCrypt). Quien lea la base no ve los códigos vigentes.
    code_hash        VARCHAR(100) NOT NULL,
    expires_at       TIMESTAMPTZ  NOT NULL,
    -- Antes de esta hora no se puede pedir otro código para el mismo contacto.
    resend_at        TIMESTAMPTZ  NOT NULL,
    attempts         INTEGER      NOT NULL DEFAULT 0,
    -- Si el código viene de "crear cuenta": la persona y la pastelería que se crean al confirmarlo.
    signup_name      VARCHAR(120),
    signup_shop_name VARCHAR(120),
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT login_codes_signup_complete CHECK ((signup_name IS NULL) = (signup_shop_name IS NULL))
);
