package com.pedidosautomaticos.api.dto;

/**
 * Lo que responde GET /api/health.
 *
 * Es un record: Java genera el constructor, los métodos para leer cada campo,
 * equals, hashCode y toString. Jackson lo convierte en {"status":"ok","database":"ok"}.
 */
public record HealthResponse(String status, String database) {

    public static HealthResponse up() {
        return new HealthResponse("ok", "ok");
    }

    public static HealthResponse databaseDown() {
        return new HealthResponse("error", "sin conexión");
    }
}
