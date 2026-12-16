package com.pedidosautomaticos.api.dto.order;

import java.math.BigDecimal;
import java.util.List;

/**
 * Lo que falta por cobrar: la suma de los saldos y los pedidos que la forman, del más próximo al
 * más lejano. Cada pedido trae sus pagos, así que la app puede calcular el saldo de cada uno.
 */
public record UnpaidOrdersResponse(BigDecimal total, List<OrderResponse> orders) {}
