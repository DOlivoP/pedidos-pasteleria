package com.pedidosautomaticos.api.dto.stats;

import java.math.BigDecimal;

public record CustomerRow(String name, String phone, long orders, BigDecimal amount) {
}
