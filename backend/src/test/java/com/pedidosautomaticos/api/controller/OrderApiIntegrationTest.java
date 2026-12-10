package com.pedidosautomaticos.api.controller;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.pedidosautomaticos.api.TestcontainersConfiguration;
import com.pedidosautomaticos.api.model.Channel;
import com.pedidosautomaticos.api.model.Customer;
import com.pedidosautomaticos.api.model.DecorationLevel;
import com.pedidosautomaticos.api.model.Delivery;
import com.pedidosautomaticos.api.model.Order;
import com.pedidosautomaticos.api.model.Shop;
import com.pedidosautomaticos.api.model.User;
import com.pedidosautomaticos.api.repository.OrderRepository;
import com.pedidosautomaticos.api.repository.OrderRequestRepository;
import com.pedidosautomaticos.api.repository.ShopRepository;
import com.pedidosautomaticos.api.repository.UserRepository;
import com.pedidosautomaticos.api.security.TokenService;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZoneId;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

/**
 * De punta a punta: la aplicación completa contra PostgreSQL en Docker. Pasa por el
 * controlador, la validación, el servicio, las transacciones, Hibernate y las reglas de la
 * base, igual que una petición real de la app.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class OrderApiIntegrationTest {

    private static final String NEW_ORDER = """
            {
              "customer": {"name": "Lucía Prueba", "phone": "55 1122 3344", "channel": "whatsapp"},
              "items": [{"kind": "cupcake", "quantity": 12, "flavor": "Red velvet", "filling": "Queso crema"}],
              "decoration": "simple",
              "deliveryAt": "2026-12-20T18:00:00Z",
              "delivery": {"method": "pickup"},
              "totalPrice": 600,
              "deposit": 200
            }
            """;

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private TokenService tokens;

    // Se arma en cada prueba, ya con el token de Ana en todas las peticiones.
    private MockMvc mockMvc;

    @Autowired
    private ShopRepository shops;

    @Autowired
    private UserRepository users;

    @Autowired
    private OrderRepository orders;

    @Autowired
    private OrderRequestRepository requests;

    private Order otherShopsOrder;

    /**
     * Aquí no hay una transacción que se deshaga al final: cada petición hace commit, igual que
     * en la app. Por eso se borra todo antes de cada prueba.
     */
    @BeforeEach
    void resetDatabase() {
        requests.deleteAll();
        orders.deleteAll();
        users.deleteAll();
        shops.deleteAll();

        Shop mine = shops.save(new Shop("Mi pastelería", "mia", ZoneId.of("America/Mexico_City")));
        User ana = users.save(new User(mine, "Ana", "ana@ejemplo.com", null));
        // Igual que la app: cada petición lleva el JWT de quien entró, aquí el de Ana.
        mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .defaultRequest(get("/").header(HttpHeaders.AUTHORIZATION, "Bearer " + tokens.issue(ana)))
                .build();

        Shop other = shops.save(new Shop("Otra pastelería", "otra", ZoneId.of("America/Mexico_City")));
        User bruno = users.save(new User(other, "Bruno", null, "5511112222"));
        otherShopsOrder = orders.save(new Order(other, new Customer("Cliente de otra", "55", Channel.FACEBOOK),
                DecorationLevel.SIMPLE, "", Instant.parse("2026-12-20T17:00:00Z"), Delivery.pickup(),
                new BigDecimal("300"), bruno));
    }

    @Test
    void creaEditaYCobraUnPedido() throws Exception {
        String created = mockMvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(NEW_ORDER))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.createdBy.name").value("Ana"))
                .andExpect(jsonPath("$.payments[0].amount").value(200))
                .andExpect(jsonPath("$.version").value(0))
                .andReturn().getResponse().getContentAsString();
        String id = JsonPath.read(created, "$.id");

        String edit = NEW_ORDER.replace("\"deposit\": 200", "\"version\": 0").replace("\"totalPrice\": 600", "\"totalPrice\": 650");
        mockMvc.perform(put("/api/orders/" + id).contentType(MediaType.APPLICATION_JSON).content(edit))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalPrice").value(650))
                .andExpect(jsonPath("$.version").value(1));

        // Otra pantalla todavía tenía la versión 0: su cambio se rechaza.
        mockMvc.perform(put("/api/orders/" + id).contentType(MediaType.APPLICATION_JSON).content(edit))
                .andExpect(status().isConflict());

        mockMvc.perform(post("/api/orders/" + id + "/payments").contentType(MediaType.APPLICATION_JSON).content("{\"amount\": 500}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Es más de lo que falta ($450.00)."));

        mockMvc.perform(post("/api/orders/" + id + "/payments").contentType(MediaType.APPLICATION_JSON).content("{\"amount\": 450}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payments.length()").value(2));
    }

    @Test
    void noMuestraNiDejaLeerLosPedidosDeOtraPasteleria() throws Exception {
        mockMvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(NEW_ORDER))
                .andExpect(status().isCreated());

        // Los dos pedidos se entregan el mismo día, pero solo se ve el propio.
        mockMvc.perform(get("/api/orders").param("from", "2026-12-20T00:00:00Z").param("to", "2026-12-21T00:00:00Z"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].customer.name").value("Lucía Prueba"));

        mockMvc.perform(get("/api/orders/" + otherShopsOrder.getId()))
                .andExpect(status().isNotFound());
    }
}
