package com.pedidosautomaticos.api.controller;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.pedidosautomaticos.api.TestcontainersConfiguration;
import com.pedidosautomaticos.api.model.Channel;
import com.pedidosautomaticos.api.model.Customer;
import com.pedidosautomaticos.api.model.Delivery;
import com.pedidosautomaticos.api.model.Order;
import com.pedidosautomaticos.api.model.OrderLine;
import com.pedidosautomaticos.api.model.OrderStatus;
import com.pedidosautomaticos.api.model.Payment;
import com.pedidosautomaticos.api.model.Role;
import com.pedidosautomaticos.api.model.Shop;
import com.pedidosautomaticos.api.model.User;
import com.pedidosautomaticos.api.repository.OrderRepository;
import com.pedidosautomaticos.api.repository.ShopRepository;
import com.pedidosautomaticos.api.repository.UserRepository;
import com.pedidosautomaticos.api.security.TokenService;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

/**
 * El Resumen contra PostgreSQL de verdad: las sumas, los GROUP BY y los cortes de fecha los hace
 * la base, así que solo se pueden probar con ella.
 *
 * La semana es la del martes 15 de diciembre de 2026: del lunes 14 al domingo 20, en la hora de
 * Ciudad de México (UTC-6). Cada pedido de abajo está puesto para probar una regla.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class StatsApiIntegrationTest {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private TokenService tokens;

    @Autowired
    private ShopRepository shops;

    @Autowired
    private UserRepository users;

    @Autowired
    private OrderRepository orders;

    @Autowired
    private TestcontainersConfiguration.DatabaseCleaner database;

    private MockMvc mockMvc;
    private String anaToken;
    private String luisToken;

    @BeforeEach
    void setUp() {
        database.clean();
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(SecurityMockMvcConfigurers.springSecurity()).build();

        Shop shop = shops.save(new Shop("Mi pastelería", "mia", ZoneId.of("America/Mexico_City")));
        User ana = users.save(new User(shop, "Ana", "ana@ejemplo.com", Role.OWNER));
        User luis = users.save(new User(shop, "Luis", "luis@ejemplo.com", Role.STAFF));
        anaToken = tokens.issue(ana);
        luisToken = tokens.issue(luis);

        // Martes 15 a las 12:00. Ana lo anotó; dejaron $300 la semana anterior y Luis cobró el resto el día de la entrega.
        Order cake = order(shop, ana, "Mariana Prueba", Channel.WHATSAPP, "2026-12-15T18:00:00Z", "980",
                new OrderLine(null, "Pastel redondo", 1, new BigDecimal("980"), List.of()));
        cake.addPayment(new Payment(new BigDecimal("300"), Instant.parse("2026-12-10T18:00:00Z"), ana));
        cake.addPayment(new Payment(new BigDecimal("680"), Instant.parse("2026-12-15T18:00:00Z"), luis));
        orders.save(cake);

        // Domingo 20 a las 23:30 de México, que en UTC ya es lunes 21: cuenta en esta semana.
        // Luis recibió $100 el lunes 14 a las 00:30 de México (06:30 en UTC): ya es esta semana.
        Order cupcakes = order(shop, luis, "Ernesto Prueba", Channel.LINK, "2026-12-21T05:30:00Z", "360",
                new OrderLine(null, "Cupcakes", 12, new BigDecimal("30"), List.of()));
        cupcakes.addPayment(new Payment(new BigDecimal("100"), Instant.parse("2026-12-14T06:30:00Z"), luis));
        orders.save(cupcakes);

        // Cancelado: no cuenta como venta, pero los $200 que dejaron sí entraron.
        Order cancelled = order(shop, ana, "Silvia Prueba", Channel.FACEBOOK, "2026-12-16T18:00:00Z", "500",
                new OrderLine(null, "Pastel de plancha", 1, new BigDecimal("500"), List.of()));
        cancelled.addPayment(new Payment(new BigDecimal("200"), Instant.parse("2026-12-16T18:00:00Z"), ana));
        cancelled.changeStatus(OrderStatus.CANCELLED);
        orders.save(cancelled);

        // Lunes 21 a la 1 de la mañana de México: ya es la semana siguiente.
        orders.save(order(shop, ana, "Bruno Prueba", Channel.IN_PERSON, "2026-12-21T07:00:00Z", "700",
                new OrderLine(null, "Pastel redondo", 1, new BigDecimal("700"), List.of())));

        // La semana anterior: el punto de comparación.
        orders.save(order(shop, ana, "Valeria Prueba", Channel.WHATSAPP, "2026-12-09T18:00:00Z", "1000",
                new OrderLine(null, "Pastel redondo", 1, new BigDecimal("1000"), List.of())));

        // Otra pastelería, la misma semana: no se mezcla.
        Shop other = shops.save(new Shop("Otra pastelería", "otra", ZoneId.of("America/Mexico_City")));
        User bruno = users.save(new User(other, "Bruno", "bruno@ejemplo.com", Role.OWNER));
        orders.save(order(other, bruno, "Cliente de otra", Channel.WHATSAPP, "2026-12-15T18:00:00Z", "5000",
                new OrderLine(null, "Pastel redondo", 5, new BigDecimal("1000"), List.of())));
    }

    private static Order order(Shop shop, User by, String customer, Channel channel, String deliveryAt, String total, OrderLine line) {
        Order order = new Order(shop, new Customer(customer, "55 1234 5678", channel), "", Instant.parse(deliveryAt),
                Delivery.pickup(), new BigDecimal(total), by);
        order.addLine(line);
        return order;
    }

    private MockHttpServletRequestBuilder stats(String token, String period, String date) {
        return get("/api/stats").param("period", period).param("date", date).header(HttpHeaders.AUTHORIZATION, "Bearer " + token);
    }

    @Test
    void sumaLaVentaYLoCobradoDeLaSemanaContraLaAnterior() throws Exception {
        mockMvc.perform(stats(anaToken, "week", "2026-12-15"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.period").value("week"))
                .andExpect(jsonPath("$.from").value("2026-12-14"))
                .andExpect(jsonPath("$.to").value("2026-12-20"))
                // El pastel y los cupcakes: sin el cancelado, el del lunes 21 ni el de la otra pastelería.
                .andExpect(jsonPath("$.sales.count").value(2))
                .andExpect(jsonPath("$.sales.amount").value(1340))
                .andExpect(jsonPath("$.sales.previousCount").value(1))
                .andExpect(jsonPath("$.sales.previousAmount").value(1000))
                .andExpect(jsonPath("$.sales.changePercent").value(34))
                // $680 + $100 + los $200 del cancelado. Los $300 del pastel entraron la semana anterior.
                .andExpect(jsonPath("$.collected.count").value(3))
                .andExpect(jsonPath("$.collected.amount").value(980))
                .andExpect(jsonPath("$.collected.previousAmount").value(300))
                .andExpect(jsonPath("$.collected.changePercent").value(227));
    }

    @Test
    void agrupaPorProductoCanalClienteYPersona() throws Exception {
        mockMvc.perform(stats(anaToken, "week", "2026-12-15"))
                .andExpect(status().isOk())
                // Por piezas: 12 cupcakes antes que un pastel.
                .andExpect(jsonPath("$.topProducts.length()").value(2))
                .andExpect(jsonPath("$.topProducts[0].name").value("Cupcakes"))
                .andExpect(jsonPath("$.topProducts[0].pieces").value(12))
                .andExpect(jsonPath("$.topProducts[0].amount").value(360))
                // Los cuatro canales siempre, aunque Facebook solo tuviera el cancelado.
                .andExpect(jsonPath("$.channels.length()").value(4))
                .andExpect(jsonPath("$.channels[0].channel").value("whatsapp"))
                .andExpect(jsonPath("$.channels[0].amount").value(980))
                .andExpect(jsonPath("$.channels[1].channel").value("facebook"))
                .andExpect(jsonPath("$.channels[1].orders").value(0))
                .andExpect(jsonPath("$.channels[3].channel").value("link"))
                .andExpect(jsonPath("$.channels[3].orders").value(1))
                // Por lo que gastaron.
                .andExpect(jsonPath("$.topCustomers[0].name").value("Mariana Prueba"))
                .andExpect(jsonPath("$.topCustomers[1].name").value("Ernesto Prueba"))
                // Lo que anotó el equipo suma la venta, y lo que cobró suma lo cobrado.
                .andExpect(jsonPath("$.team.length()").value(2))
                .andExpect(jsonPath("$.team[0].name").value("Ana"))
                .andExpect(jsonPath("$.team[0].ordersCreated").value(1))
                .andExpect(jsonPath("$.team[0].amountCreated").value(980))
                .andExpect(jsonPath("$.team[0].amountReceived").value(200))
                .andExpect(jsonPath("$.team[1].name").value("Luis"))
                .andExpect(jsonPath("$.team[1].amountCreated").value(360))
                .andExpect(jsonPath("$.team[1].paymentsReceived").value(2))
                .andExpect(jsonPath("$.team[1].amountReceived").value(780));
    }

    @Test
    void elMesJuntaLasDosSemanasYSinVentasPreviasNoHayPorcentaje() throws Exception {
        mockMvc.perform(stats(anaToken, "month", "2026-12-15"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.from").value("2026-12-01"))
                .andExpect(jsonPath("$.to").value("2026-12-31"))
                // Los cuatro no cancelados de diciembre: 1000 + 980 + 360 + 700.
                .andExpect(jsonPath("$.sales.count").value(4))
                .andExpect(jsonPath("$.sales.amount").value(3040))
                .andExpect(jsonPath("$.sales.previousAmount").value(0))
                .andExpect(jsonPath("$.sales.changePercent").doesNotExist());
    }

    @Test
    void unPeriodoSinPedidosRegresaCeros() throws Exception {
        mockMvc.perform(stats(anaToken, "day", "2027-03-01"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sales.count").value(0))
                .andExpect(jsonPath("$.sales.amount").value(0))
                .andExpect(jsonPath("$.topProducts.length()").value(0))
                .andExpect(jsonPath("$.team.length()").value(0))
                // Un solo día no lleva gráfica.
                .andExpect(jsonPath("$.series.length()").value(0));
    }

    @Test
    void laGraficaDeLaSemanaTieneLosSieteDiasEnLaHoraDeMexico() throws Exception {
        mockMvc.perform(stats(anaToken, "week", "2026-12-15"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.series.length()").value(7))
                .andExpect(jsonPath("$.series[0].date").value("2026-12-14"))
                .andExpect(jsonPath("$.series[0].amount").value(0))
                .andExpect(jsonPath("$.series[1].date").value("2026-12-15"))
                .andExpect(jsonPath("$.series[1].orders").value(1))
                .andExpect(jsonPath("$.series[1].amount").value(980))
                // El miércoles solo tenía el cancelado.
                .andExpect(jsonPath("$.series[2].amount").value(0))
                // Los cupcakes son del domingo a las 23:30 de México, aunque en UTC ya sea lunes 21.
                .andExpect(jsonPath("$.series[6].date").value("2026-12-20"))
                .andExpect(jsonPath("$.series[6].amount").value(360));
    }

    @Test
    void laGraficaDelAnoVaMesPorMesYSumaLaVenta() throws Exception {
        mockMvc.perform(stats(anaToken, "year", "2026-12-15"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.series.length()").value(12))
                .andExpect(jsonPath("$.series[0].date").value("2026-01-01"))
                .andExpect(jsonPath("$.series[0].amount").value(0))
                .andExpect(jsonPath("$.series[11].date").value("2026-12-01"))
                .andExpect(jsonPath("$.series[11].orders").value(4))
                .andExpect(jsonPath("$.series[11].amount").value(3040))
                .andExpect(jsonPath("$.sales.amount").value(3040));
    }

    @Test
    void soloLaDuenaVeElResumen() throws Exception {
        mockMvc.perform(stats(luisToken, "week", "2026-12-15"))
                .andExpect(status().isForbidden());
    }

    @Test
    void unPeriodoQueNoExisteEsUnError() throws Exception {
        mockMvc.perform(stats(anaToken, "quincena", "2026-12-15"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("No se reconoce el periodo: \"quincena\"."));
    }
}
