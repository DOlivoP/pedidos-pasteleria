package com.pedidosautomaticos.api.security;

import com.pedidosautomaticos.api.model.Contact;

/**
 * Le hace llegar a la persona su código para entrar. AuthService solo conoce esta interfaz,
 * así que mandar correos o SMS de verdad es cuestión de escribir otra implementación.
 */
public interface CodeSender {

    void send(Contact contact, String code);
}
