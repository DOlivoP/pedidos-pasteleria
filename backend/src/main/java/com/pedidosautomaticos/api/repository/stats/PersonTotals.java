package com.pedidosautomaticos.api.repository.stats;

import java.math.BigDecimal;
import java.util.UUID;

/** Lo que hizo una persona del equipo: los pedidos que anotó o los pagos que recibió. */
public record PersonTotals(UUID userId, String name, Long count, BigDecimal amount) {
}
