package com.pedidosautomaticos.api.config;

import com.pedidosautomaticos.api.dto.order.DeliveryDto;
import com.pedidosautomaticos.api.dto.order.HomeDeliveryDto;
import com.pedidosautomaticos.api.dto.order.PickupDto;
import com.pedidosautomaticos.api.dto.request.RequestContent;
import com.pedidosautomaticos.api.mapper.OrderMapper;
import com.pedidosautomaticos.api.mapper.RequestMapper;
import com.pedidosautomaticos.api.model.Channel;
import com.pedidosautomaticos.api.model.Customer;
import com.pedidosautomaticos.api.model.Delivery;
import com.pedidosautomaticos.api.model.Order;
import com.pedidosautomaticos.api.model.OrderLine;
import com.pedidosautomaticos.api.model.OrderRequest;
import com.pedidosautomaticos.api.model.OrderStatus;
import com.pedidosautomaticos.api.model.Payment;
import com.pedidosautomaticos.api.model.Product;
import com.pedidosautomaticos.api.model.Role;
import com.pedidosautomaticos.api.model.Shop;
import com.pedidosautomaticos.api.model.User;
import com.pedidosautomaticos.api.repository.OrderRepository;
import com.pedidosautomaticos.api.repository.OrderRequestRepository;
import com.pedidosautomaticos.api.repository.ProductRepository;
import com.pedidosautomaticos.api.repository.ShopRepository;
import com.pedidosautomaticos.api.repository.UserRepository;
import com.pedidosautomaticos.api.service.LinePricing;
import com.pedidosautomaticos.api.service.ProductService;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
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
    /** La contraseña de prueba de Ana y Luis en desarrollo. También entran con código. */
    static final String DEMO_PASSWORD = "pastel-de-prueba";

    private final ShopRepository shops;
    private final UserRepository users;
    private final OrderRepository orders;
    private final OrderRequestRepository requests;
    private final ProductRepository productRepository;
    private final ProductService products;
    private final LinePricing pricing;
    private final RequestMapper requestMapper;
    private final PasswordEncoder passwordEncoder;

    public DevDataSeeder(
            ShopRepository shops,
            UserRepository users,
            OrderRepository orders,
            OrderRequestRepository requests,
            ProductRepository productRepository,
            ProductService products,
            LinePricing pricing,
            RequestMapper requestMapper,
            PasswordEncoder passwordEncoder) {
        this.shops = shops;
        this.users = users;
        this.orders = orders;
        this.requests = requests;
        this.productRepository = productRepository;
        this.products = products;
        this.pricing = pricing;
        this.requestMapper = requestMapper;
        this.passwordEncoder = passwordEncoder;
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
        // Las contraseñas llegaron en la Fase 35. Las cuentas de ejemplo que no tienen una reciben
        // DEMO_PASSWORD, solo en desarrollo: el perfil prod no corre esta clase.
        for (String email : new String[] {"ana@ejemplo.com", "luis@ejemplo.com"}) {
            users.findByEmail(email)
                    .filter(user -> !user.hasPassword())
                    .ifPresent(user -> user.changePassword(passwordEncoder.encode(DEMO_PASSWORD)));
        }
    }

    private void seedShop() {
        Shop muestra = new Shop("Pastelería de muestra", "muestra", ZONE);
        // Ya tiene datos de ejemplo: la configuración inicial se ve creando una cuenta nueva.
        muestra.completeSetup(Instant.now());
        Shop shop = shops.save(muestra);
        products.createDefaults(shop.getId());
        User ana = users.save(new User(shop, "Ana", "ana@ejemplo.com", Role.OWNER));
        User luis = users.save(new User(shop, "Luis", "luis@ejemplo.com", Role.STAFF));

        // Las fechas se cuentan desde hoy, así la agenda siempre tiene pedidos cerca.
        List<Order> sample = List.of(
                order(shop, ana, -3, "12:00", "Mariana López", Channel.WHATSAPP,
                        "Flores rosas de azúcar y letrero \"Felices 15, Regina\".", Delivery.pickup(), "1450",
                        cake(shop, "Pastel redondo", "30 personas", "Vainilla", "Fresa")),
                order(shop, luis, -1, "17:30", "Héctor Salas", Channel.IN_PERSON,
                        "Sin decoración extra.", Delivery.toAddress("Col. Centro, calle Hidalgo #12"), "520",
                        cupcakes(shop, 12, "Chocolate", "Nutella")),
                order(shop, ana, 0, "11:00", "Fernanda Ruiz", Channel.FACEBOOK,
                        "Toppers con el número 30.", Delivery.pickup(), "980",
                        cake(shop, "Pastel redondo", "20 personas", "Chocolate", "Cajeta")),
                order(shop, ana, 0, "18:00", "Daniela Ortiz", Channel.WHATSAPP,
                        "Temática de dinosaurios, en verde y café.", Delivery.toAddress("Col. Jardines, calle Rosas #45"), "2500",
                        cake(shop, "Pastel redondo", "40 personas", "Tres leches", "Durazno", "Topper", "Velas"),
                        cupcakes(shop, 12, "Red velvet", "Queso crema")),
                order(shop, luis, 1, "10:00", "Carlos Méndez", Channel.IN_PERSON,
                        "Betún blanco con fresas naturales encima.", Delivery.pickup(), "650",
                        cake(shop, "Pastel redondo", "15 personas", "Vainilla", "Mango")),
                order(shop, ana, 2, "16:00", "Rosa Jiménez", Channel.LINK,
                        "Letrero \"Feliz cumpleaños\" en dorado.", Delivery.pickup(), "1100",
                        cake(shop, "Pastel de plancha", "25 personas", "Zanahoria", "Nuez")),
                order(shop, ana, 5, "13:00", "Iván Castro", Channel.WHATSAPP,
                        "Chorreado de chocolate y macarons rosas.", Delivery.toAddress("Col. Bosques, calle Pino #3"), "2400",
                        cake(shop, "Pastel redondo", "50 personas", "Chocolate", "Nutella")),
                order(shop, luis, 9, "12:30", "Karla Vega", Channel.FACEBOOK,
                        "Sin decoración extra.", Delivery.pickup(), "400",
                        cupcakes(shop, 12, "Vainilla", "Fresa")));

        // Distintos estados de pago y de entrega, para ver cómo se muestra cada uno.
        pay(sample.get(0), ana, "1450");
        sample.get(0).changeStatus(OrderStatus.DELIVERED);
        pay(sample.get(1), luis, "520");
        sample.get(1).changeStatus(OrderStatus.DELIVERED);
        pay(sample.get(2), ana, "500");
        pay(sample.get(3), ana, "900");
        pay(sample.get(5), luis, "550");
        sample.get(7).changeStatus(OrderStatus.CANCELLED);

        orders.saveAll(sample);
        log.info("Datos de ejemplo creados: 1 pastelería, 2 personas, sus productos y {} pedidos.", sample.size());
    }

    /** Tres solicitudes nuevas, como si las hubieran mandado clientes desde el link. */
    private void seedRequests(Shop shop) {
        Instant now = Instant.now();
        List<OrderRequest> sample = List.of(
                request(shop, now.minus(1, ChronoUnit.HOURS), 3, "17:00", "Valeria Fuentes", "55 2345 6789",
                        "Para los 30 de mi hermana, en tonos lila. El topper que diga \"Fer 30\".", new PickupDto(),
                        cake(shop, "Pastel redondo", "30 personas", "Red velvet", "Queso crema", "Topper", "Velas")),
                request(shop, now.minus(5, ChronoUnit.HOURS), 2, "09:00", "Ernesto Galindo", "55 8765 4321",
                        "Para una junta en la oficina, sin letreros.", new HomeDeliveryDto("Col. Industrial, calle Fresno #210"),
                        cupcakes(shop, 24, "Chocolate", "Nutella")),
                request(shop, now.minus(26, ChronoUnit.HOURS), 10, "13:00", "Silvia Robles", "55 3456 7812",
                        "Boda civil, blanco con flores naturales en cascada.", new PickupDto(),
                        cake(shop, "Pastel redondo", "50 personas", "Tres leches", "Durazno", "Flores naturales")));
        requests.saveAll(sample);
        log.info("Solicitudes de ejemplo creadas: {}.", sample.size());
    }

    private OrderRequest request(
            Shop shop, Instant createdAt, int daysFromToday, String time, String name, String phone,
            String design, DeliveryDto delivery, OrderLine... lines) {
        BigDecimal estimate = Arrays.stream(lines).map(OrderLine::subtotal).reduce(BigDecimal.ZERO, BigDecimal::add);
        if (delivery instanceof HomeDeliveryDto) {
            estimate = estimate.add(shop.getDeliveryFee());
        }
        RequestContent content = new RequestContent(Arrays.stream(lines).map(OrderMapper::toDto).toList(), design, delivery);
        return new OrderRequest(shop, name, phone, at(daysFromToday, time), estimate, requestMapper.writeContent(content), createdAt);
    }

    private static Order order(
            Shop shop, User author, int daysFromToday, String time, String customer, Channel channel,
            String design, Delivery delivery, String price, OrderLine... lines) {
        Order order = new Order(shop, new Customer(customer, "55 0000 0000", channel), design,
                at(daysFromToday, time), delivery, new BigDecimal(price), author);
        for (OrderLine line : lines) {
            order.addLine(line);
        }
        return order;
    }

    /** Un pastel de los productos de inicio, con su tamaño, sabor, relleno y extras. */
    private OrderLine cake(Shop shop, String productName, String... optionNames) {
        Product product = product(shop, productName);
        return pricing.line(product, 1, optionIds(product, optionNames));
    }

    private OrderLine cupcakes(Shop shop, int quantity, String... optionNames) {
        Product product = product(shop, "Cupcakes");
        return pricing.line(product, quantity, optionIds(product, optionNames));
    }

    private Product product(Shop shop, String name) {
        return productRepository.findByShopIdAndNameIgnoreCase(shop.getId(), name).orElseThrow();
    }

    /** Los ids de las opciones por nombre. Los nombres de los datos de ejemplo existen en DefaultProducts. */
    private static List<UUID> optionIds(Product product, String... names) {
        List<String> wanted = List.of(names);
        return product.getGroups().stream()
                .flatMap(group -> group.getOptions().stream())
                .filter(option -> wanted.contains(option.getName()))
                .map(option -> option.getId())
                .toList();
    }

    private static Instant at(int daysFromToday, String time) {
        return LocalDate.now(ZONE).plusDays(daysFromToday).atTime(LocalTime.parse(time)).atZone(ZONE).toInstant();
    }

    private static void pay(Order order, User receivedBy, String amount) {
        order.addPayment(new Payment(new BigDecimal(amount), order.getCreatedAt(), receivedBy));
    }
}
