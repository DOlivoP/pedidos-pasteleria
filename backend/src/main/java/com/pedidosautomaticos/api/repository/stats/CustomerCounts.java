package com.pedidosautomaticos.api.repository.stats;

/**
 * Cuántos clientes compraron en el periodo y cuántos de ellos ya habían comprado antes. Es una
 * interfaz porque sale de una consulta nativa, como {@link BucketSales}: cada getter lee la
 * columna con su mismo nombre.
 */
public interface CustomerCounts {

    long getBuyers();

    long getRepeaters();
}
