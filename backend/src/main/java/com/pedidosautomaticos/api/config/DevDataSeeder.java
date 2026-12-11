package com.pedidosautomaticos.api.config;

import com.pedidosautomaticos.api.dto.order.CakeDto;
import com.pedidosautomaticos.api.dto.order.CupcakeDto;
import com.pedidosautomaticos.api.dto.order.HomeDeliveryDto;
import com.pedidosautomaticos.api.dto.order.PickupDto;
import com.pedidosautomaticos.api.dto.order.TierDto;
import com.pedidosautomaticos.api.dto.request.RequestContent;
import com.pedidosautomaticos.api.mapper.ApiEnums;
import com.pedidosautomaticos.api.mapper.RequestMapper;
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
import com.pedidosautomaticos.api.model.OrderRequest;
import com.pedidosautomaticos.api.model.OrderStatus;
import com.pedidosautomaticos.api.model.Payment;
import com.pedidosautomaticos.api.model.PriceList;
import com.pedidosautomaticos.api.model.Shop;
import com.pedidosautomaticos.api.model.Role;
import com.pedidosautomaticos.api.model.User;
import com.pedidosautomaticos.api.repository.OrderRepository;
import com.pedidosautomaticos.api.repository.OrderRequestRepository;
import com.pedidosautomaticos.api.repository.ShopRepository;
import com.pedidosautomaticos.api.repository.UserRepository;
import com.pedidosautomaticos.api.service.QuoteCalculator;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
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
 * Solo crea lo que falta, así que se puede reiniciar la API sin duplicar datos.
 */
@Component
@Profile("dev")
public class DevDataSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DevDataSeeder.class);
    private static final ZoneId ZONE = ZoneId.of("America/Mexico_City");

    private final ShopRepository shops;
    private final UserRepository users;
    private final OrderRepository orders;
    private final OrderRequestRepository requests;
    private final RequestMapper requestMapper;

    public DevDataSeeder(
            ShopRepository shops,
            UserRepository users,
            OrderRepository orders,
            OrderRequestRepository requests,
            RequestMapper requestMapper) {
        this.shops = shops;
        this.users = users;
        this.orders = orders;
        this.requests = requests;
        this.requestMapper = requestMapper;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (shops.count() == 0) {
            seedShop();
        }
        // Las solicitudes llegaron en la Fase 11, cuando la base de desarrollo ya tenía pedidos.
        if (requests.count() == 0) {
            shops.findBySlug("muestra").ifPresent(this::seedRequests);
        }
    }

    private void seedShop() {
        Shop shop = shops.save(new Shop("Pastelería de muestra", "muestra", ZONE));
        User ana = users.save(new User(shop, "Ana", "ana@ejemplo.com", null, Role.OWNER));
        User luis = users.save(new User(shop, "Luis", null, "5512345678", Role.STAFF));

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

    /** Tres solicitudes nuevas, como si las hubieran mandado clientes desde el link. */
    private void seedRequests(Shop shop) {
        PriceList prices = PriceList.defaults(shop.getId());
        Instant now = Instant.now();
        List<OrderRequest> sample = List.of(
                request(shop, prices, now.minus(1, ChronoUnit.HOURS), 3, "17:00", "Valeria Fuentes", "55 2345 6789",
                        new RequestContent(List.of(new CakeDto(30, "round", List.of(new TierDto("Red velvet", "Queso crema")))),
                                "medium", List.of("Topper", "Velas"),
                                "Para los 30 de mi hermana, en tonos lila. El topper que diga \"Fer 30\".", new PickupDto())),
                request(shop, prices, now.minus(5, ChronoUnit.HOURS), 2, "09:00", "Ernesto Galindo", "55 8765 4321",
                        new RequestContent(List.of(new CupcakeDto(24, "Chocolate", "Nutella")), "simple", List.of(),
                                "Para una junta en la oficina, sin letreros.",
                                new HomeDeliveryDto("Col. Industrial, calle Fresno #210"))),
                request(shop, prices, now.minus(26, ChronoUnit.HOURS), 10, "13:00", "Silvia Robles", "55 3456 7812",
                        new RequestContent(List.of(new CakeDto(60, "round", List.of(
                                        new TierDto("Tres leches", "Durazno"), new TierDto("Vainilla", "Fresa")))),
                                "elaborate", List.of("Flores naturales"),
                                "Boda civil, blanco con flores naturales en cascada.", new PickupDto())));
        requests.saveAll(sample);
        log.info("Solicitudes de ejemplo creadas: {}.", sample.size());
    }

    private OrderRequest request(
            Shop shop, PriceList prices, Instant createdAt, int daysFromToday, String time, String name, String phone,
            RequestContent content) {
        Instant deliveryAt = LocalDate.now(ZONE).plusDays(daysFromToday).atTime(LocalTime.parse(time)).atZone(ZONE).toInstant();
        BigDecimal estimate = QuoteCalculator.quote(
                content.items(), ApiEnums.fromApi(DecorationLevel.class, content.decoration(), "la decoración"), content.extras(),
                content.delivery() instanceof HomeDeliveryDto, prices).total();
        return new OrderRequest(shop, name, phone, deliveryAt, estimate, requestMapper.writeContent(content), createdAt);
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
