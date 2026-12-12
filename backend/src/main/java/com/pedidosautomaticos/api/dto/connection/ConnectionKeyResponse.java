package com.pedidosautomaticos.api.dto.connection;

import java.time.Instant;

/**
 * La llave de conexión de la persona, sin la llave. Solo el principio, para reconocerla.
 *
 * @param key la llave completa. Solo viene al crearla; después siempre es null.
 */
public record ConnectionKeyResponse(String key, String keyPrefix, Instant createdAt, Instant lastUsedAt) {
}
