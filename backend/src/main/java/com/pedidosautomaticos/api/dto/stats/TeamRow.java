package com.pedidosautomaticos.api.dto.stats;

import java.math.BigDecimal;

/** Lo que anotó y lo que cobró una persona del equipo en el periodo. */
public record TeamRow(String name, long ordersCreated, BigDecimal amountCreated, long paymentsReceived, BigDecimal amountReceived) {
}
