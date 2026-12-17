package com.pedidosautomaticos.api.repository;

import com.pedidosautomaticos.api.model.Order;
import com.pedidosautomaticos.api.repository.stats.BucketSales;
import com.pedidosautomaticos.api.repository.stats.ChannelSales;
import com.pedidosautomaticos.api.repository.stats.CustomerCounts;
import com.pedidosautomaticos.api.repository.stats.CustomerSales;
import com.pedidosautomaticos.api.repository.stats.OptionChoice;
import com.pedidosautomaticos.api.repository.stats.PersonTotals;
import com.pedidosautomaticos.api.repository.stats.ProductSales;
import com.pedidosautomaticos.api.repository.stats.RequestCounts;
import com.pedidosautomaticos.api.repository.stats.Totals;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

/**
 * Las cuentas de la pestaña Resumen. PostgreSQL suma y agrupa, y solo viaja el resultado: un año
 * de pedidos se resume en unas cuantas filas sin cargar ninguna entidad.
 *
 * Extiende Repository y no JpaRepository porque aquí solo se lee: no hace falta save ni delete.
 *
 * Cada consulta regresa un record con {@code SELECT new paquete.Record(...)}, una "proyección":
 * Hibernate llama al constructor con cada fila en lugar de armar un Order completo.
 *
 * Las ventas cuentan por la fecha de entrega y dejan fuera los cancelados. Los pagos cuentan por
 * la fecha en que se recibieron, aunque el pedido se haya cancelado después: ese dinero sí entró.
 * Todos los rangos van de {@code from} (incluido) a {@code to} (sin incluir).
 */
public interface StatsRepository extends Repository<Order, UUID> {

    @Query("""
            SELECT new com.pedidosautomaticos.api.repository.stats.Totals(COUNT(o), SUM(o.totalPrice))
            FROM Order o
            WHERE o.shop.id = :shopId
              AND o.deliveryAt >= :from AND o.deliveryAt < :to
              AND o.status <> com.pedidosautomaticos.api.model.OrderStatus.CANCELLED
            """)
    Totals sales(@Param("shopId") UUID shopId, @Param("from") Instant from, @Param("to") Instant to);

    /** JOIN o.payments recorre la lista de pagos de cada pedido, como un JOIN de SQL con la tabla payments. */
    @Query("""
            SELECT new com.pedidosautomaticos.api.repository.stats.Totals(COUNT(p), SUM(p.amount))
            FROM Order o JOIN o.payments p
            WHERE o.shop.id = :shopId
              AND p.paidAt >= :from AND p.paidAt < :to
            """)
    Totals collected(@Param("shopId") UUID shopId, @Param("from") Instant from, @Param("to") Instant to);

    /**
     * Agrupa por el nombre copiado en el renglón y no por el id del producto: así cuenta también
     * los productos que ya se borraron. Un renglón sin precio suma piezas pero no dinero.
     */
    @Query("""
            SELECT new com.pedidosautomaticos.api.repository.stats.ProductSales(
                l.productName, SUM(l.quantity), SUM(l.unitPrice * l.quantity))
            FROM Order o JOIN o.lines l
            WHERE o.shop.id = :shopId
              AND o.deliveryAt >= :from AND o.deliveryAt < :to
              AND o.status <> com.pedidosautomaticos.api.model.OrderStatus.CANCELLED
            GROUP BY l.productName
            ORDER BY SUM(l.quantity) DESC, l.productName
            """)
    List<ProductSales> topProducts(
            @Param("shopId") UUID shopId, @Param("from") Instant from, @Param("to") Instant to, Limit limit);

    @Query("""
            SELECT new com.pedidosautomaticos.api.repository.stats.ChannelSales(
                o.customer.channel, COUNT(o), SUM(o.totalPrice))
            FROM Order o
            WHERE o.shop.id = :shopId
              AND o.deliveryAt >= :from AND o.deliveryAt < :to
              AND o.status <> com.pedidosautomaticos.api.model.OrderStatus.CANCELLED
            GROUP BY o.customer.channel
            """)
    List<ChannelSales> channels(@Param("shopId") UUID shopId, @Param("from") Instant from, @Param("to") Instant to);

    /** Un cliente es su nombre más su teléfono: la app no tiene una tabla de clientes. */
    @Query("""
            SELECT new com.pedidosautomaticos.api.repository.stats.CustomerSales(
                o.customer.name, o.customer.phone, COUNT(o), SUM(o.totalPrice))
            FROM Order o
            WHERE o.shop.id = :shopId
              AND o.deliveryAt >= :from AND o.deliveryAt < :to
              AND o.status <> com.pedidosautomaticos.api.model.OrderStatus.CANCELLED
            GROUP BY o.customer.name, o.customer.phone
            ORDER BY SUM(o.totalPrice) DESC, o.customer.name
            """)
    List<CustomerSales> topCustomers(
            @Param("shopId") UUID shopId, @Param("from") Instant from, @Param("to") Instant to, Limit limit);

    /**
     * La venta agrupada por día o por mes, con las mismas reglas que sales(): las barras suman lo
     * mismo que el total.
     *
     * Es SQL nativo (nativeQuery = true) porque JPQL no tiene AT TIME ZONE. Los pedidos se guardan
     * en UTC, y un pedido del domingo a las 23:30 de México es lunes en UTC. AT TIME ZONE convierte
     * cada instante a la hora de la pastelería antes de cortar el día, y PostgreSQL ya sabe de los
     * cambios de horario de cada zona. Por ser nativo usa los nombres de tablas y columnas, y el
     * estado se escribe como texto, como lo guarda la columna.
     *
     * @param unit "day" o "month", lo que entiende date_trunc
     * @param zone la zona de la pastelería, como "America/Mexico_City"
     */
    @Query(nativeQuery = true, value = """
            SELECT CAST(date_trunc(:unit, o.delivery_at AT TIME ZONE :zone) AS date) AS bucket,
                   COUNT(*) AS orders,
                   SUM(o.total_price) AS amount
            FROM orders o
            WHERE o.shop_id = :shopId
              AND o.delivery_at >= :from AND o.delivery_at < :to
              AND o.status <> 'CANCELLED'
            GROUP BY bucket
            ORDER BY bucket
            """)
    List<BucketSales> salesBy(
            @Param("unit") String unit, @Param("zone") String zone,
            @Param("shopId") UUID shopId, @Param("from") Instant from, @Param("to") Instant to);

    /** Con las mismas reglas que sales(): lo que anotó todo el equipo suma lo mismo que la venta. */
    @Query("""
            SELECT new com.pedidosautomaticos.api.repository.stats.PersonTotals(u.id, u.name, COUNT(o), SUM(o.totalPrice))
            FROM Order o JOIN o.createdBy u
            WHERE o.shop.id = :shopId
              AND o.deliveryAt >= :from AND o.deliveryAt < :to
              AND o.status <> com.pedidosautomaticos.api.model.OrderStatus.CANCELLED
            GROUP BY u.id, u.name
            """)
    List<PersonTotals> createdBy(@Param("shopId") UUID shopId, @Param("from") Instant from, @Param("to") Instant to);

    /**
     * El producto que aparece en más pedidos del periodo, para Lo favorito. Se cuenta por pedidos y
     * no por piezas: si no, una docena de cupcakes pesaría como doce pasteles. COUNT(DISTINCT o)
     * cuenta cada pedido una vez aunque traiga el producto en dos renglones. Si empatan, gana el de
     * más piezas. Regresa una lista para poder usar Limit.of(1); viene vacía si no hubo ventas.
     */
    @Query("""
            SELECT new com.pedidosautomaticos.api.repository.stats.ProductSales(
                l.productName, SUM(l.quantity), SUM(l.unitPrice * l.quantity))
            FROM Order o JOIN o.lines l
            WHERE o.shop.id = :shopId
              AND o.deliveryAt >= :from AND o.deliveryAt < :to
              AND o.status <> com.pedidosautomaticos.api.model.OrderStatus.CANCELLED
            GROUP BY l.productName
            ORDER BY COUNT(DISTINCT o) DESC, SUM(l.quantity) DESC, l.productName
            """)
    List<ProductSales> mostOrderedProduct(
            @Param("shopId") UUID shopId, @Param("from") Instant from, @Param("to") Instant to, Limit limit);

    /**
     * Las opciones que llevaron las piezas de un producto, con las mismas reglas que topProducts():
     * por el nombre copiado en el renglón y sin cancelados.
     *
     * JOIN l.options recorre las opciones guardadas en order_line_options, aunque no sean una
     * entidad sino un @ElementCollection. Van de la opción con más piezas a la de menos, así que
     * la primera de cada grupo es su favorita.
     *
     * INDEX(op) es la posición de la opción en la lista (la columna de @OrderColumn). Se regresan
     * la suma de sus posiciones y cuántas veces se escogió para que el servicio ordene los grupos
     * por su posición promedio, como se ven en el pedido: el tamaño antes que el sabor.
     */
    @Query("""
            SELECT new com.pedidosautomaticos.api.repository.stats.OptionChoice(
                op.groupName, op.optionName, SUM(l.quantity), SUM(INDEX(op)), COUNT(op))
            FROM Order o JOIN o.lines l JOIN l.options op
            WHERE o.shop.id = :shopId
              AND o.deliveryAt >= :from AND o.deliveryAt < :to
              AND o.status <> com.pedidosautomaticos.api.model.OrderStatus.CANCELLED
              AND l.productName = :productName
            GROUP BY op.groupName, op.optionName
            ORDER BY SUM(l.quantity) DESC, op.optionName
            """)
    List<OptionChoice> optionChoices(
            @Param("shopId") UUID shopId, @Param("from") Instant from, @Param("to") Instant to,
            @Param("productName") String productName);

    /**
     * Las solicitudes del link por la fecha en que llegaron. CASE WHEN convierte cada fila en 1 o 0
     * según su estado, y SUM cuenta los unos: así salen los tres números en una sola consulta.
     */
    @Query("""
            SELECT new com.pedidosautomaticos.api.repository.stats.RequestCounts(
                COUNT(r),
                SUM(CASE WHEN r.status = com.pedidosautomaticos.api.model.RequestStatus.ACCEPTED THEN 1 ELSE 0 END),
                SUM(CASE WHEN r.status = com.pedidosautomaticos.api.model.RequestStatus.REJECTED THEN 1 ELSE 0 END))
            FROM OrderRequest r
            WHERE r.shop.id = :shopId
              AND r.createdAt >= :from AND r.createdAt < :to
            """)
    RequestCounts requests(@Param("shopId") UUID shopId, @Param("from") Instant from, @Param("to") Instant to);

    /**
     * Cuántos clientes compraron en el periodo y cuántos ya habían comprado antes.
     *
     * Es SQL nativo por dos cosas que JPQL no tiene: contar pares distintos (nombre y teléfono) y
     * COUNT(*) FILTER. WITH arma primero la lista de clientes del periodo, sin repetidos. Después,
     * para cada uno, EXISTS busca si hay un pedido suyo entregado antes de {@code from}; FILTER
     * cuenta solo los que sí. "Antes" significa cualquier fecha anterior, no solo el periodo pasado.
     */
    @Query(nativeQuery = true, value = """
            WITH buyers AS (
                SELECT DISTINCT o.customer_name, o.customer_phone
                FROM orders o
                WHERE o.shop_id = :shopId
                  AND o.delivery_at >= :from AND o.delivery_at < :to
                  AND o.status <> 'CANCELLED'
            )
            SELECT COUNT(*) AS buyers,
                   COUNT(*) FILTER (WHERE EXISTS (
                       SELECT 1
                       FROM orders p
                       WHERE p.shop_id = :shopId
                         AND p.delivery_at < :from
                         AND p.status <> 'CANCELLED'
                         AND p.customer_name = b.customer_name
                         AND p.customer_phone = b.customer_phone)) AS repeaters
            FROM buyers b
            """)
    CustomerCounts customers(@Param("shopId") UUID shopId, @Param("from") Instant from, @Param("to") Instant to);

    /** Con las mismas reglas que collected(): lo que recibió todo el equipo suma lo cobrado. */
    @Query("""
            SELECT new com.pedidosautomaticos.api.repository.stats.PersonTotals(u.id, u.name, COUNT(p), SUM(p.amount))
            FROM Order o JOIN o.payments p JOIN p.receivedBy u
            WHERE o.shop.id = :shopId
              AND p.paidAt >= :from AND p.paidAt < :to
            GROUP BY u.id, u.name
            """)
    List<PersonTotals> receivedBy(@Param("shopId") UUID shopId, @Param("from") Instant from, @Param("to") Instant to);
}
