package com.pedidosautomaticos.api.security;

import com.pedidosautomaticos.api.model.EmailAddress;

/**
 * Le hace llegar a la persona su código para entrar. AuthService solo conoce esta interfaz,
 * así que mandar el correo de verdad es cuestión de escribir otra implementación.
 */
public interface CodeSender {

    void send(EmailAddress to, String code);
}
