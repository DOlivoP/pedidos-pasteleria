package com.pasteleria.pedidos.security;

import com.pasteleria.pedidos.model.Role;
import java.util.UUID;

/** Quién hace la petición, de qué pastelería es y su rol, leído de la base en esta petición. */
public record CurrentUser(UUID userId, UUID shopId, Role role) {
}
