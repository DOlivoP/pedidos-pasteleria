package com.pedidosautomaticos.api.config;

import com.pedidosautomaticos.api.model.CakeItem;
import com.pedidosautomaticos.api.model.CakeShape;
import com.pedidosautomaticos.api.model.CakeTier;
import com.pedidosautomaticos.api.model.Channel;
import com.pedidosautomaticos.api.model.CupcakeItem;
import com.pedidosautomaticos.api.model.Customer;
import com.pedidosautomaticos.api.model.DecorationLevel;
import com.pedidosautomaticos.api.model.Delivery;
import com.pedidosautomaticos.api.model.IndividualItem;
import com.pedidosautomaticos.api.model.Order;
import com.pedidosautomaticos.api.model.OrderItem;
import com.pedidosautomaticos.api.model.OrderStatus;
import com.pedidosautomaticos.api.model.Payment;
import com.pedidosautomaticos.api.model.Shop;
import com.pedidosautomaticos.api.model.User;
import com.pedidosautomaticos.api.repository.OrderRepository;
import com.pedidosautomaticos.api.repository.ShopRepository;
import com.pedidosautomaticos.api.repository.UserRepository;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Llena la base con datos de ejemplo, todos inventados, para probar la app en desarrollo.
 *
 * @Profile("dev"): Spring solo crea esta clase con el perfil dev activo, que es el que usa
 * ./mvnw spring-boot:run. En las pruebas y en producción no existe.
 *
 * ApplicationRunner: Spring llama a run() una vez, cuando la aplicación terminó de arrancar.
 * Si ya hay una pastelería no hace nada, así que se puede reiniciar la API sin duplicar datos.
 */
@Component
@Profile("dev")
public class DevDataSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DevDataSeeder.class);
    private static final ZoneId ZONE = ZoneId.of("America/Mexico_City");

    private final ShopRepository shops;
    private final UserRepository users;
    private final OrderRepository orders;
    private final String demoEmail;

    public DevDataSeeder(
            ShopRepository shops,
            UserRepository users,
            OrderRepository orders,
            @Value("${pedidos.demo-user-email}") String demoEmail) {
        this.shops = shops;
        this.users = users;
        this.orders = orders;
        this.demoEmail = demoEmail;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (shops.count() > 0) {
            return;
        }
        Shop shop = shops.save(new Shop("Pastelería de muestra", "muestra", ZONE));
        User ana = users.save(new User(shop, "Ana", demoEmail, null));
        User luis = users.save(new User(shop, "Luis", null, "5512345678"));

        // Las fechas se cuentan desde hoy, así la agenda siempre tiene pedidos cerca.
        List<Order> sample = List.of(
                order(shop, ana, -3, "12:00", "Mariana López", Channel.WHATSAPP, DecorationLevel.MEDIUM,
                        "Flores rosas de azúcar y letrero \"Felices 15, Regina\".", Delivery.pickup(), "1450",
                        cake(30, "Vainilla", "Fresa")),
                order(shop, luis, -1, "17:30", "Héctor Salas", Channel.IN_PERSON, DecorationLevel.SIMPLE,
                        "Sin decoración extra.", Delivery.toAddress("Col. Centro, calle Hidalgo #12"), "520",
                        new CupcakeItem(24, "Chocolate", "Nutella")),
                order(shop, ana, 0, "11:00", "Fernanda Ruiz", Channel.FACEBOOK, DecorationLevel.MEDIUM,
                        "Toppers con el número 30.", Delivery.pickup(), "980",
                        cake(20, "Chocolate", "Cajeta")),
                order(shop, ana, 0, "18:00", "Daniela Ortiz", Channel.WHATSAPP, DecorationLevel.ELABORATE,
                        "Temática de dinosaurios, en verde y café.", Delivery.toAddress("Col. Jardines, calle Rosas #45"), "1800",
                        cake(40, "Tres leches", "Durazno"), new IndividualItem(12, "Red velvet", "Queso crema")),
                order(shop, luis, 1, "10:00", "Carlos Méndez", Channel.IN_PERSON, DecorationLevel.SIMPLE,
                        "Betún blanco con fresas naturales encima.", Delivery.pickup(), "650",
                        cake(15, "Vainilla", "Mango")),
                order(shop, ana, 2, "16:00", "Rosa Jiménez", Channel.LINK, DecorationLevel.MEDIUM,
                        "Letrero \"Feliz cumpleaños\" en dorado.", Delivery.pickup(), "1100",
                        new CakeItem(25, CakeShape.SHEET, List.of(new CakeTier("Zanahoria", "Nuez")))),
                order(shop, ana, 5, "13:00", "Iván Castro", Channel.WHATSAPP, DecorationLevel.ELABORATE,
                        "Chorreado de chocolate y macarons rosas.", Delivery.toAddress("Col. Bosques, calle Pino #3"), "2400",
                        new CakeItem(60, CakeShape.ROUND, List.of(
                                new CakeTier("Chocolate", "Nutella"), new CakeTier("Vainilla", "Fresa")))),
                order(shop, luis, 9, "12:30", "Karla Vega", Channel.FACEBOOK, DecorationLevel.SIMPLE,
                        "Sin decoración extra.", Delivery.pickup(), "400",
                        new CupcakeItem(12, "Vainilla", "Fresa")));

        // Distintos estados de pago y de entrega, para ver cómo se muestra cada uno.
        pay(sample.get(0), ana, "1450");
        sample.get(0).changeStatus(OrderStatus.DELIVERED);
        pay(sample.get(1), luis, "520");
        sample.get(1).changeStatus(OrderStatus.DELIVERED);
        pay(sample.get(2), ana, "500");
        pay(sample.get(3), ana, "900");
        sample.get(3).addExtra("Topper");
        sample.get(3).addExtra("Velas");
        pay(sample.get(5), luis, "550");
        sample.get(7).changeStatus(OrderStatus.CANCELLED);

        orders.saveAll(sample);
        log.info("Datos de ejemplo creados: 1 pastelería, 2 personas y {} pedidos.", sample.size());
    }

    private static Order order(
            Shop shop, User author, int daysFromToday, String time, String customer, Channel channel,
            DecorationLevel decoration, String design, Delivery delivery, String price, OrderItem... items) {
        Instant deliveryAt = LocalDate.now(ZONE).plusDays(daysFromToday).atTime(LocalTime.parse(time)).atZone(ZONE).toInstant();
        Order order = new Order(shop, new Customer(customer, "55 0000 0000", channel), decoration, design,
                deliveryAt, delivery, new BigDecimal(price), author);
        for (OrderItem item : items) {
            order.addItem(item);
        }
        return order;
    }

    private static CakeItem cake(int people, String flavor, String filling) {
        return new CakeItem(people, CakeShape.ROUND, List.of(new CakeTier(flavor, filling)));
    }

    private static void pay(Order order, User receivedBy, String amount) {
        order.addPayment(new Payment(new BigDecimal(amount), order.getCreatedAt(), receivedBy));
    }
}
