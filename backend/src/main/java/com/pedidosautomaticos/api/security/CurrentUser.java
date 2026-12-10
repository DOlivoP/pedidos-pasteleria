package com.pedidosautomaticos.api.security;

import java.util.UUID;

/** Quién hace la petición y de qué pastelería es. */
public record CurrentUser(UUID userId, UUID shopId) {
}
