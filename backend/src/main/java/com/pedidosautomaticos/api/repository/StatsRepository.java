package com.pedidosautomaticos.api.repository;

import com.pedidosautomaticos.api.model.Order;
import com.pedidosautomaticos.api.repository.stats.BucketSales;
import com.pedidosautomaticos.api.repository.stats.ChannelSales;
import com.pedidosautomaticos.api.repository.stats.CustomerSales;
import com.pedidosautomaticos.api.repository.stats.PersonTotals;
import com.pedidosautomaticos.api.repository.stats.ProductSales;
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
