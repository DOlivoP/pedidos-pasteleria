package com.pedidosautomaticos.api.repository.stats;

/**
 * Las solicitudes del link que llegaron en el periodo y en qué quedaron. SUM regresa null si no
 * hubo ninguna, así que el constructor lo cambia por cero.
 */
public record RequestCounts(Long received, Long accepted, Long rejected) {

    public RequestCounts {
        received = received == null ? 0L : received;
        accepted = accepted == null ? 0L : accepted;
        rejected = rejected == null ? 0L : rejected;
    }
}
