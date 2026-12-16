package com.pedidosautomaticos.api.repository.stats;

import java.math.BigDecimal;

/**
 * Cuántos hay y cuánto suman: pedidos con su venta, o pagos con lo cobrado.
 *
 * La consulta lo arma con {@code SELECT new ...Totals(COUNT(...), SUM(...))}. Sin filas, SQL regresa
 * SUM = NULL; el constructor compacto lo cambia por cero para que nadie tenga que revisarlo.
 */
public record Totals(Long count, BigDecimal amount) {

    public Totals {
        count = count == null ? 0 : count;
        amount = amount == null ? BigDecimal.ZERO : amount;
    }
}
