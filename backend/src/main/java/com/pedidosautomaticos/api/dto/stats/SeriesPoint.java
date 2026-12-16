package com.pedidosautomaticos.api.dto.stats;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Una barra de la gráfica: la venta de un día (semana y mes) o de un mes (año).
 *
 * @param date el día, o el primer día del mes
 */
public record SeriesPoint(LocalDate date, long orders, BigDecimal amount) {
}
