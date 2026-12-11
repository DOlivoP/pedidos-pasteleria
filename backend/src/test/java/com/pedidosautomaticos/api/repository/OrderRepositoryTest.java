package com.pedidosautomaticos.api.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pedidosautomaticos.api.TestcontainersConfiguration;
import com.pedidosautomaticos.api.model.CakeItem;
import com.pedidosautomaticos.api.model.CakeShape;
import com.pedidosautomaticos.api.model.CakeTier;
import com.pedidosautomaticos.api.model.Channel;
import com.pedidosautomaticos.api.model.CupcakeItem;
import com.pedidosautomaticos.api.model.DecorationLevel;
import com.pedidosautomaticos.api.model.Delivery;
import com.pedidosautomaticos.api.model.DeliveryMethod;
import com.pedidosautomaticos.api.model.Customer;
import com.pedidosautomaticos.api.model.Order;
import com.pedidosautomaticos.api.model.Payment;
import com.pedidosautomaticos.api.model.Shop;
import com.pedidosautomaticos.api.model.Role;
import com.pedidosautomaticos.api.model.User;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.boot.jpa.test.autoconfigure.TestEntityManager;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;

/**
 * @DataJpaTest arranca solo JPA, Flyway y los repositorios. Cada prueba corre dentro de una
 * transacción que se deshace al final, así ninguna deja datos para la siguiente.
 *
 * replace = NONE: por defecto Spring cambiaría la base por una en memoria; aquí queremos el
 * PostgreSQL de Testcontainers, porque las reglas CHECK y los tipos son de PostgreSQL.
 */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(TestcontainersConfiguration.class)
class OrderRepositoryTest {

    private static final Instant TOMORROW = Instant.now().plus(1, ChronoUnit.DAYS).truncatedTo(ChronoUnit.MINUTES);

    @Autowired
    private OrderRepository orders;

    @Autowired
    private ShopRepository shops;

    @Autowired
    private UserRepository users;

    @Autowired
    private TestEntityManager entityManager;

    private Shop shop;
    private User ana;

    @BeforeEach
    void createShopAndUser() {
        shop = shops.save(new Shop("Pastelería de prueba", "prueba", ZoneId.of("America/Mexico_City")));
        ana = users.save(new User(shop, "Ana", "ana@ejemplo.com", null, Role.OWNER));
    }

    private Order newOrder(Shop shop, User user, Instant deliveryAt, Delivery delivery) {
        return new Order(
                shop,
                new Customer("Lucía Prueba", "55 1122 3344", Channel.WHATSAPP),
                DecorationLevel.MEDIUM,
                "Flores lila",
                deliveryAt,
                delivery,
                new BigDecimal("1200.00"),
                user);
    }

    /** Escribe todo en la base y vacía la memoria de JPA, para que la siguiente lectura sí vaya a PostgreSQL. */
    private void flushAndClear() {
        entityManager.flush();
        entityManager.clear();
    }

    @Test
    void guardaYLeeUnPedidoCompleto() {
        Order order = newOrder(shop, ana, TOMORROW, Delivery.toAddress("Calle Ejemplo 123"));
        order.addItem(new CakeItem(20, CakeShape.ROUND,
                List.of(new CakeTier("Vainilla", "Fresa"), new CakeTier("Chocolate", "Cajeta"))));
        order.addItem(new CupcakeItem(12, "Red velvet", "Queso crema"));
        order.addExtra("Topper");
        order.addExtra("Velas");
        order.addPayment(new Payment(new BigDecimal("500.00"), Instant.now(), ana));
        orders.save(order);
        flushAndClear();

        Order loaded = orders.findById(order.getId()).orElseThrow();

        assertThat(loaded.getCustomer().getChannel()).isEqualTo(Channel.WHATSAPP);
        assertThat(loaded.getDelivery().getMethod()).isEqualTo(DeliveryMethod.DELIVERY);
        assertThat(loaded.getDeliveryAt()).isEqualTo(TOMORROW);
        // isEqualByComparingTo compara el valor: 1200.00 y 1200 son lo mismo como dinero.
        assertThat(loaded.getTotalPrice()).isEqualByComparingTo("1200");
        assertThat(loaded.paidSoFar()).isEqualByComparingTo("500");
        assertThat(loaded.getExtras()).containsExactly("Topper", "Velas");

        // Hibernate leyó la columna kind y creó la clase correcta para cada fila.
        assertThat(loaded.getItems()).hasSize(2);
        assertThat(loaded.getItems().get(0)).isInstanceOf(CakeItem.class);
        assertThat(loaded.getItems().get(1)).isInstanceOf(CupcakeItem.class);

        CakeItem cake = (CakeItem) loaded.getItems().get(0);
        assertThat(cake.getPeople()).isEqualTo(20);
        assertThat(cake.getTiers()).extracting(CakeTier::getFlavor).containsExactly("Vainilla", "Chocolate");
    }

    @Test
    void buscaPorRangoDeFechasSoloEnSuPasteleria() {
        Shop other = shops.save(new Shop("Otra pastelería", "otra", ZoneId.of("America/Mexico_City")));
        User bruno = users.save(new User(other, "Bruno", null, "5511112222", Role.OWNER));

        Instant day = TOMORROW.truncatedTo(ChronoUnit.DAYS);
        Order late = orders.save(newOrder(shop, ana, day.plus(18, ChronoUnit.HOURS), Delivery.pickup()));
        Order early = orders.save(newOrder(shop, ana, day.plus(10, ChronoUnit.HOURS), Delivery.pickup()));
        orders.save(newOrder(shop, ana, day.plus(2, ChronoUnit.DAYS), Delivery.pickup()));
        orders.save(newOrder(other, bruno, day.plus(12, ChronoUnit.HOURS), Delivery.pickup()));
        flushAndClear();

        List<Order> found = orders.findDeliveriesBetween(shop.getId(), day, day.plus(1, ChronoUnit.DAYS));

        // Solo los dos de esta pastelería ese día, del más temprano al más tarde.
        assertThat(found).extracting(Order::getId).containsExactly(early.getId(), late.getId());
    }

    @Test
    void noEncuentraElPedidoDeOtraPasteleria() {
        Shop other = shops.save(new Shop("Otra pastelería", "otra", ZoneId.of("America/Mexico_City")));
        Order order = orders.save(newOrder(shop, ana, TOMORROW, Delivery.pickup()));
        flushAndClear();

        assertThat(orders.findByIdAndShopId(order.getId(), shop.getId())).isPresent();
        assertThat(orders.findByIdAndShopId(order.getId(), other.getId())).isEmpty();
    }

    @Test
    void laBaseRechazaUnPastelSinPersonas() {
        Order order = newOrder(shop, ana, TOMORROW, Delivery.pickup());
        order.addItem(new CakeItem(0, CakeShape.ROUND, List.of(new CakeTier("Vainilla", "Fresa"))));

        // La regla CHECK order_items_columns_by_kind lo detiene, aunque Java lo dejó pasar.
        assertThatThrownBy(() -> orders.saveAndFlush(order)).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void laBaseRechazaUnaEntregaADomicilioSinDireccion() {
        Order order = newOrder(shop, ana, TOMORROW, Delivery.toAddress("   "));

        assertThatThrownBy(() -> orders.saveAndFlush(order)).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void laBaseRechazaUnSlugRepetido() {
        shops.saveAndFlush(new Shop("Copia", "copia", ZoneId.of("America/Mexico_City")));

        assertThatThrownBy(() -> shops.saveAndFlush(new Shop("Otra copia", "copia", ZoneId.of("America/Mexico_City"))))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void noDejaGuardarSobreUnCambioQueNoViste() {
        Order order = orders.save(newOrder(shop, ana, TOMORROW, Delivery.pickup()));
        flushAndClear();
        Order mine = orders.findById(order.getId()).orElseThrow();

        // Otra persona guarda el mismo pedido mientras tanto: la versión en la base sube.
        entityManager.getEntityManager()
                .createNativeQuery("UPDATE orders SET version = version + 1 WHERE id = :id")
                .setParameter("id", order.getId())
                .executeUpdate();

        mine.changeDesign("Mi cambio");

        assertThatThrownBy(() -> orders.saveAndFlush(mine)).isInstanceOf(ObjectOptimisticLockingFailureException.class);
    }
}
