package com.pedidosautomaticos.api.dto.stats;

import java.math.BigDecimal;

/**
 * Un número del periodo junto al del periodo anterior.
 *
 * @param count pedidos o pagos
 * @param changePercent cuánto cambió el monto contra el periodo anterior, redondeado; null si el
 *     anterior fue cero, porque no hay porcentaje que calcular
 */
public record TotalsDto(long count, BigDecimal amount, long previousCount, BigDecimal previousAmount, Integer changePercent) {
}
