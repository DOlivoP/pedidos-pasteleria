package com.pedidosautomaticos.api.repository;

import com.pedidosautomaticos.api.model.Order;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/**
 * Todas las búsquedas piden el id de la pastelería. Así una pastelería nunca puede leer
 * los pedidos de otra, aunque alguien adivine un id.
 */
public interface OrderRepository extends JpaRepository<Order, UUID> {

    /**
     * Los pedidos de una pastelería con entrega desde {@code from} (incluido) hasta {@code to}
     * (sin incluir), del más próximo al más lejano.
     *
     * Es JPQL, no SQL: habla de la clase Order y sus campos, y Hibernate lo traduce a SQL.
     */
    @Query("""
            SELECT o FROM Order o
            WHERE o.shop.id = :shopId
              AND o.deliveryAt >= :from
              AND o.deliveryAt < :to
            ORDER BY o.deliveryAt
            """)
    List<Order> findDeliveriesBetween(
            @Param("shopId") UUID shopId, @Param("from") Instant from, @Param("to") Instant to);

    /**
     * Los pedidos pendientes que todavía deben dinero, de cualquier fecha, del más próximo al más
     * lejano. Los entregados no entran: un pastel no sale de la pastelería sin pagarse completo.
     *
     * La subconsulta suma los pagos de cada pedido en la base. COALESCE pone 0 cuando el pedido
     * no tiene pagos, porque SUM de ninguna fila da NULL y "precio > NULL" nunca es verdadero.
     */
    @Query("""
            SELECT o FROM Order o
            WHERE o.shop.id = :shopId
              AND o.status = com.pedidosautomaticos.api.model.OrderStatus.PENDING
              AND o.totalPrice > (SELECT COALESCE(SUM(p.amount), 0) FROM Order paid JOIN paid.payments p WHERE paid = o)
            ORDER BY o.deliveryAt
            """)
    List<Order> findUnpaid(@Param("shopId") UUID shopId);

    /**
     * Busca por nombre del cliente (sin importar mayúsculas ni acentos) o por parte de su
     * teléfono, del pedido más reciente al más viejo. El teléfono se compara sin espacios ni
     * guiones, y con {@code digits} vacío no se compara: LIKE '%%' encontraría todos.
     *
     * {@code text} tiene que llegar en minúsculas y sin acentos. Del lado de la base,
     * translate() cambia cada letra con acento por la misma sin acento: "lucía" queda "lucia".
     * Es una función de PostgreSQL que JPQL no conoce, así que se llama con FUNCTION(...). El
     * CAST le dice a Hibernate que regresa texto; sin él no acepta usarla con LIKE.
     * PostgreSQL también tiene la extensión unaccent, pero hay que instalarla en la base.
     */
    @Query("""
            SELECT o FROM Order o
            WHERE o.shop.id = :shopId
              AND (CAST(FUNCTION('translate', LOWER(o.customer.name), 'áéíóúüñàèìòù', 'aeiouunaeiou') AS String) LIKE CONCAT('%', :text, '%')
                   OR (:digits <> '' AND REPLACE(REPLACE(o.customer.phone, ' ', ''), '-', '') LIKE CONCAT('%', :digits, '%')))
            ORDER BY o.deliveryAt DESC
            """)
    List<Order> searchByCustomer(
            @Param("shopId") UUID shopId, @Param("text") String text, @Param("digits") String digits, Pageable page);

    /** Spring arma esta consulta a partir del nombre: WHERE id = ? AND shop_id = ? */
    Optional<Order> findByIdAndShopId(UUID id, UUID shopId);
}
