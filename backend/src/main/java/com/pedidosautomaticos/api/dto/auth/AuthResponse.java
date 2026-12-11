package com.pedidosautomaticos.api.dto.auth;


/** La sesión abierta: el JWT que la app manda en cada petición, y quién es la persona. */
public record AuthResponse(String token, SessionUser user) {
}
