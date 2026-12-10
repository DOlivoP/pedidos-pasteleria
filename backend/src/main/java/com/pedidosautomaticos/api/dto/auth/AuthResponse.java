package com.pedidosautomaticos.api.dto.auth;

import com.pedidosautomaticos.api.dto.order.UserSummary;

/** La sesión abierta: el JWT que la app manda en cada petición, y quién es la persona. */
public record AuthResponse(String token, UserSummary user) {
}
