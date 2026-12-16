package com.pedidosautomaticos.api.dto.stats;

import java.math.BigDecimal;

public record ProductRow(String name, long pieces, BigDecimal amount) {
}
