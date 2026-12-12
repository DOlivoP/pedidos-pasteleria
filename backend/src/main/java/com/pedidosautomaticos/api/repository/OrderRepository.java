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
     * Busca por nombre del cliente (sin importar mayúsculas) o por parte de su teléfono, del
     * pedido más reciente al más viejo. El teléfono se compara sin espacios ni guiones, y con
     * {@code digits} vacío no se compara:
     * LIKE '%%' encontraría todos.
     */
    @Query("""
            SELECT o FROM Order o
            WHERE o.shop.id = :shopId
              AND (LOWER(o.customer.name) LIKE LOWER(CONCAT('%', :text, '%'))
                   OR (:digits <> '' AND REPLACE(REPLACE(o.customer.phone, ' ', ''), '-', '') LIKE CONCAT('%', :digits, '%')))
            ORDER BY o.deliveryAt DESC
            """)
    List<Order> searchByCustomer(
            @Param("shopId") UUID shopId, @Param("text") String text, @Param("digits") String digits, Pageable page);

    /** Spring arma esta consulta a partir del nombre: WHERE id = ? AND shop_id = ? */
    Optional<Order> findByIdAndShopId(UUID id, UUID shopId);
}
