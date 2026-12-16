package com.pedidosautomaticos.api.repository.stats;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * La venta de un día o de un mes, para la gráfica del Resumen. Es una interfaz y no un record
 * porque sale de una consulta nativa: Spring arma un objeto que lee cada columna por su alias
 * (bucket, orders, amount) cuando se llama al getter con ese nombre.
 */
public interface BucketSales {

    /** El primer día del día o del mes, en la fecha de la pastelería. */
    LocalDate getBucket();

    long getOrders();

    BigDecimal getAmount();
}
