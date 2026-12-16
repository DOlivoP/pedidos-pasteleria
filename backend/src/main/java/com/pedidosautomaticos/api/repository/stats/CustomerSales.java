package com.pedidosautomaticos.api.repository.stats;

import java.math.BigDecimal;

/** Un cliente, reconocido por su nombre y su teléfono, con sus pedidos y lo que gastó. */
public record CustomerSales(String name, String phone, Long orders, BigDecimal amount) {
}
