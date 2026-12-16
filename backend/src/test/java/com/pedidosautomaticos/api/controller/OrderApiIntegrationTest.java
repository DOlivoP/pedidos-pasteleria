package com.pedidosautomaticos.api.controller;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.pedidosautomaticos.api.TestProducts;
import com.pedidosautomaticos.api.TestcontainersConfiguration;
import com.pedidosautomaticos.api.model.Channel;
import com.pedidosautomaticos.api.model.Customer;
import com.pedidosautomaticos.api.model.Delivery;
import com.pedidosautomaticos.api.model.Order;
import com.pedidosautomaticos.api.model.Role;
import com.pedidosautomaticos.api.model.Shop;
import com.pedidosautomaticos.api.model.User;
import com.pedidosautomaticos.api.repository.OrderRepository;
import com.pedidosautomaticos.api.repository.ProductRepository;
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
              "lines": [LINES],
              "deliveryAt": "2026-12-20T18:00:00Z",
              "delivery": {"method": "pickup"},
              "totalPrice": 600,
              "deposit": 200
            }
            """;

    @Autowired
    private ProductRepository productRepository;

    private TestProducts products;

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

    private Order otherShopsOrder;

    /**
     * Aquí no hay una transacción que se deshaga al final: cada petición hace commit, igual que
     * en la app. Por eso se borra todo antes de cada prueba.
     */
    @Autowired
    private TestcontainersConfiguration.DatabaseCleaner database;

    @BeforeEach
    void resetDatabase() {
        database.clean();

        Shop mine = shops.save(new Shop("Mi pastelería", "mia", ZoneId.of("America/Mexico_City")));
        User ana = users.save(new User(mine, "Ana", "ana@ejemplo.com", Role.OWNER));
        products = TestProducts.create(productRepository, mine.getId());
        // Igual que la app: cada petición lleva el JWT de quien entró, aquí el de Ana.
        mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .defaultRequest(get("/").header(HttpHeaders.AUTHORIZATION, "Bearer " + tokens.issue(ana)))
                .build();

        Shop other = shops.save(new Shop("Otra pastelería", "otra", ZoneId.of("America/Mexico_City")));
        User bruno = users.save(new User(other, "Bruno", "bruno@ejemplo.com", Role.OWNER));
        otherShopsOrder = orders.save(new Order(other, new Customer("Cliente de otra", "55", Channel.FACEBOOK),
                "", Instant.parse("2026-12-20T17:00:00Z"), Delivery.pickup(),
                new BigDecimal("300"), bruno));
    }

    @Test
    void creaEditaYCobraUnPedido() throws Exception {
        String created = mockMvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(newOrder()))
                .andExpect(status().isCreated())
                // El servidor copia el nombre y calcula el precio de la pieza: $30 más $5 del Red velvet.
                .andExpect(jsonPath("$.lines[0].productName").value("Cupcakes"))
                .andExpect(jsonPath("$.lines[0].unitPrice").value(35))
                .andExpect(jsonPath("$.lines[0].options[0].name").value("Red velvet"))
                .andExpect(jsonPath("$.createdBy.name").value("Ana"))
                .andExpect(jsonPath("$.payments[0].amount").value(200))
                .andExpect(jsonPath("$.version").value(0))
                .andReturn().getResponse().getContentAsString();
        String id = JsonPath.read(created, "$.id");

        // Al editar, el renglón que no cambió viaja solo con su id y se queda con los precios de
        // cuando se hizo; el pastel es nuevo y toma los precios de hoy.
        String lineId = JsonPath.read(created, "$.lines[0].id");
        String edit = NEW_ORDER
                .replace("LINES", "{\"keepLineId\": \"" + lineId + "\"}, " + TestProducts.line(products.cake(), 1, products.option("20 personas")))
                .replace("\"deposit\": 200", "\"version\": 0")
                .replace("\"totalPrice\": 600", "\"totalPrice\": 650");
        mockMvc.perform(put("/api/orders/" + id).contentType(MediaType.APPLICATION_JSON).content(edit))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalPrice").value(650))
                .andExpect(jsonPath("$.lines[0].id").value(lineId))
                .andExpect(jsonPath("$.lines[1].unitPrice").value(900))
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
        mockMvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(newOrder()))
                .andExpect(status().isCreated());

        // Los dos pedidos se entregan el mismo día, pero solo se ve el propio.
        mockMvc.perform(get("/api/orders").param("from", "2026-12-20T00:00:00Z").param("to", "2026-12-21T00:00:00Z"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].customer.name").value("Lucía Prueba"));

        mockMvc.perform(get("/api/orders/" + otherShopsOrder.getId()))
                .andExpect(status().isNotFound());
    }

    @Test
    void buscaEnTodosLosPedidosPorNombreOTelefono() throws Exception {
        mockMvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(newOrder()))
                .andExpect(status().isCreated());
        // Un pedido de hace dos años: fuera de lo que la app carga al abrir, pero la búsqueda lo encuentra.
        mockMvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON)
                        .content(newOrder().replace("2026-12-20T18:00:00Z", "2024-12-20T18:00:00Z")))
                .andExpect(status().isCreated());

        // Sin importar mayúsculas ni acentos ("LUCIA" encuentra a "Lucía"), y del más reciente al más viejo.
        mockMvc.perform(get("/api/orders/search").param("q", "LUCIA"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].deliveryAt").value("2026-12-20T18:00:00Z"))
                .andExpect(jsonPath("$[1].deliveryAt").value("2024-12-20T18:00:00Z"));

        // El teléfono se compara sin espacios: "1122 33" encuentra "55 1122 3344".
        mockMvc.perform(get("/api/orders/search").param("q", "1122 33"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2));

        // El cliente de otra pastelería no sale.
        mockMvc.perform(get("/api/orders/search").param("q", "cliente de otra"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));

        mockMvc.perform(get("/api/orders/search").param("q", "a"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Escribe al menos dos letras o números para buscar."));
    }

    @Test
    void rechazaUnRenglonSinElTamanoObligatorio() throws Exception {
        String noSize = NEW_ORDER.replace("LINES", TestProducts.line(products.cake(), 1, products.option("Chocolate")));

        mockMvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(noSize))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("En Pastel redondo falta escoger Tamaño."));
    }

    @Test
    void rechazaDosOpcionesEnUnGrupoDeUnaSola() throws Exception {
        String twoSizes = NEW_ORDER.replace("LINES",
                TestProducts.line(products.cake(), 1, products.option("10 personas"), products.option("20 personas")));

        mockMvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(twoSizes))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("En Pastel redondo solo se escoge una opción de Tamaño."));
    }

    @Test
    void rechazaUnaOpcionDeOtroProducto() throws Exception {
        String foreign = NEW_ORDER.replace("LINES",
                TestProducts.line(products.cupcakes(), 12, products.option("20 personas")));

        mockMvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(foreign))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Una de las opciones ya no existe en Cupcakes. Recarga y vuelve a intentarlo."));
    }

    /** 12 cupcakes de Red velvet. */

    @Test
    void sumaLoQueFaltaPorCobrarDeLosPedidosPendientes() throws Exception {
        // Debe $400: costó $600 y dejó $200.
        create(newOrder());
        // Uno de hace dos años que nunca se marcó entregado, sin anticipo: debe los $600 y sale primero.
        create(newOrder().replace("2026-12-20T18:00:00Z", "2024-12-20T18:00:00Z").replace("\"deposit\": 200", "\"deposit\": 0"));
        // Pagado completo: no debe nada.
        create(newOrder().replace("\"deposit\": 200", "\"deposit\": 600"));
        // Ni el entregado (ya pagado) ni el cancelado cuentan, aunque al cancelado le falte.
        setStatus(create(newOrder().replace("\"deposit\": 200", "\"deposit\": 600")), "delivered");
        setStatus(create(newOrder()), "cancelled");

        mockMvc.perform(get("/api/orders/unpaid"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1000))
                .andExpect(jsonPath("$.orders.length()").value(2))
                .andExpect(jsonPath("$.orders[0].deliveryAt").value("2024-12-20T18:00:00Z"))
                .andExpect(jsonPath("$.orders[1].deliveryAt").value("2026-12-20T18:00:00Z"));
    }


    @Test
    void noDejaEntregarUnPedidoQueTodaviaDebe() throws Exception {
        // Costó $600 y dejó $200.
        String id = create(newOrder());

        mockMvc.perform(patch("/api/orders/" + id + "/status").contentType(MediaType.APPLICATION_JSON).content("{\"status\": \"delivered\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Falta cobrar $400.00. Registra el pago antes de marcarlo entregado."));

        // Con el resto pagado, ya se puede.
        mockMvc.perform(post("/api/orders/" + id + "/payments").contentType(MediaType.APPLICATION_JSON).content("{\"amount\": 400}"))
                .andExpect(status().isOk());
        setStatus(id, "delivered");
    }
    @Test
    void sinPedidosPorCobrarElTotalEsCero() throws Exception {
        // El pedido de la otra pastelería debe $300, pero no es de Ana.
        mockMvc.perform(get("/api/orders/unpaid"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(0))
                .andExpect(jsonPath("$.orders.length()").value(0));
    }

    /** Crea el pedido y regresa su id. */
    private String create(String body) throws Exception {
        String created = mockMvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(created, "$.id");
    }

    private void setStatus(String id, String status) throws Exception {
        mockMvc.perform(patch("/api/orders/" + id + "/status").contentType(MediaType.APPLICATION_JSON).content("{\"status\": \"" + status + "\"}"))
                .andExpect(status().isOk());
    }
    private String newOrder() {
        return NEW_ORDER.replace("LINES", TestProducts.line(products.cupcakes(), 12, products.cupcakeOption("Red velvet")));
    }
}
