package com.pedidosautomaticos.api.dto.stats;

import java.time.LocalDate;
import java.util.List;

/**
 * Las respuestas del Resumen para un periodo. La misma respuesta la usan la pestaña Resumen
 * y la herramienta sales_summary del MCP, así que las dos dan el mismo número.
 *
 * @param period day, week, month o year
 * @param from el primer día del periodo
 * @param to el último día del periodo, incluido
 * @param sales los pedidos no cancelados que se entregan en el periodo y cuánto suman
 * @param collected los pagos que se recibieron en el periodo y cuánto suman
 * @param series la venta día por día (semana y mes) o mes por mes (año), con ceros donde no hubo
 *     nada. Suma lo mismo que sales. En el periodo de un día va vacía
 * @param favorites la opción más pedida de cada grupo para el producto que aparece en más pedidos. Null si
 *     no hubo ventas
 * @param requests las solicitudes del link que llegaron en el periodo y en qué quedaron
 * @param customers cuántos clientes compraron y cuántos de ellos ya habían comprado antes
 */
public record StatsResponse(
        String period,
        LocalDate from,
        LocalDate to,
        TotalsDto sales,
        TotalsDto collected,
        List<SeriesPoint> series,
        List<ProductRow> topProducts,
        List<ChannelRow> channels,
        List<CustomerRow> topCustomers,
        List<TeamRow> team,
        FavoritesDto favorites,
        RequestsDto requests,
        CustomersDto customers) {
}
