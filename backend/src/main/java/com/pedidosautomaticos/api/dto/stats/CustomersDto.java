package com.pedidosautomaticos.api.dto.stats;

/**
 * Quién compró en el periodo. Un cliente es su nombre más su teléfono, como en topCustomers.
 *
 * @param buyers los clientes distintos con pedidos que se entregan en el periodo, sin cancelados
 * @param newCustomers los que compraron por primera vez
 * @param repeaters los que ya tenían un pedido entregado antes del periodo
 */
public record CustomersDto(long buyers, long newCustomers, long repeaters) {
}
