package com.pedidosautomaticos.api.repository.stats;

import java.math.BigDecimal;

/** Un producto en el periodo: cuántas piezas se vendieron y cuánto sumaron. */
public record ProductSales(String productName, Long pieces, BigDecimal amount) {

    public ProductSales {
        amount = amount == null ? BigDecimal.ZERO : amount;
    }
}
