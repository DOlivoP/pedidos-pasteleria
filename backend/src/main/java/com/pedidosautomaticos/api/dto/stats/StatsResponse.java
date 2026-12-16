package com.pedidosautomaticos.api.dto.stats;

import java.time.LocalDate;
import java.util.List;

/**
 * Las seis respuestas del Resumen para un periodo. La misma respuesta la usan la pestaña Resumen
 * y la herramienta sales_summary del MCP, así que las dos dan el mismo número.
 *
 * @param period day, week, month o year
 * @param from el primer día del periodo
 * @param to el último día del periodo, incluido
 * @param sales los pedidos no cancelados que se entregan en el periodo y cuánto suman
 * @param collected los pagos que se recibieron en el periodo y cuánto suman
 */
public record StatsResponse(
        String period,
        LocalDate from,
        LocalDate to,
        TotalsDto sales,
        TotalsDto collected,
        List<ProductRow> topProducts,
        List<ChannelRow> channels,
        List<CustomerRow> topCustomers,
        List<TeamRow> team) {
}
