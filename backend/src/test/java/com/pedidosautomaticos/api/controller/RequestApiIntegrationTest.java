package com.pedidosautomaticos.api.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.pedidosautomaticos.api.TestProducts;
import com.pedidosautomaticos.api.TestcontainersConfiguration;
import com.pedidosautomaticos.api.model.Product;
import com.pedidosautomaticos.api.model.RequestStatus;
import com.pedidosautomaticos.api.model.Role;
import com.pedidosautomaticos.api.model.Shop;
import com.pedidosautomaticos.api.model.User;
import com.pedidosautomaticos.api.repository.OrderRepository;
import com.pedidosautomaticos.api.repository.OrderRequestRepository;
import com.pedidosautomaticos.api.repository.ProductRepository;
import com.pedidosautomaticos.api.repository.ShopRepository;
import com.pedidosautomaticos.api.repository.UserRepository;
import com.pedidosautomaticos.api.security.TokenService;
import java.time.Instant;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * El link público de punta a punta: el cliente manda su solicitud sin sesión, la pastelería la
 * ve en su bandeja y la acepta creando el pedido. Contra PostgreSQL en Docker.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class RequestApiIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private TokenService tokens;

    @Autowired
    private OrderRequestRepository requests;

    @Autowired
    private OrderRepository orders;

    @Autowired
    private UserRepository users;

    @Autowired
    private ShopRepository shops;

    private String anaToken;
    private String brunoToken;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private TestcontainersConfiguration.DatabaseCleaner database;

    private TestProducts products;

    @BeforeEach
    void resetDatabase() {
        database.clean();

        ZoneId zone = ZoneId.of("America/Mexico_City");
        Shop mine = shops.save(new Shop("Pastelería Doña Lupe", "dona-lupe", zone));
        anaToken = tokens.issue(users.save(new User(mine, "Ana", "ana@ejemplo.com", Role.OWNER)));
        products = TestProducts.create(productRepository, mine.getId());
        Shop other = shops.save(new Shop("Otra pastelería", "otra", zone));
        brunoToken = tokens.issue(users.save(new User(other, "Bruno", "bruno@ejemplo.com", Role.OWNER)));
    }

    private static MockHttpServletRequestBuilder as(String token, MockHttpServletRequestBuilder request) {
        return request.header(HttpHeaders.AUTHORIZATION, "Bearer " + token);
    }

    /** 12 cupcakes de vainilla para dentro de tres días. Con los precios de TestProducts, $360. */
    private String publicRequest(String phone, String extra) {
        String deliveryAt = Instant.now().plus(3, ChronoUnit.DAYS).toString();
        return """
                {
                  "customer": {"name": "Lucía Prueba", "phone": "%s"},
                  "lines": [LINE],
                  "design": "Con chispas de colores",
                  "deliveryAt": "%s",
                  "delivery": {"method": "pickup"},
                  "estimatedPrice": 1%s
                }
                """.formatted(phone, deliveryAt, extra)
                .replace("LINE", TestProducts.line(products.cupcakes(), 12, products.cupcakeOption("Vainilla")));
    }

    private String submit() throws Exception {
        String body = mockMvc.perform(post("/api/public/shops/dona-lupe/requests")
                        .contentType(MediaType.APPLICATION_JSON).content(publicRequest("55 1234 5678", "")))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.id");
    }

    private String orderFrom(String requestId) {
        return """
                {
                  "customer": {"name": "Lucía Prueba", "phone": "55 1234 5678", "channel": "link"},
                  "lines": [LINE],
                  "deliveryAt": "2026-12-20T18:00:00Z",
                  "delivery": {"method": "pickup"},
                  "totalPrice": 400,
                  "deposit": 100,
                  "requestId": "%s"
                }
                """.formatted(requestId)
                .replace("LINE", TestProducts.line(products.cupcakes(), 12, products.cupcakeOption("Vainilla")));
    }

    @Test
    void elClienteVeLaPasteleriaSinSesion() throws Exception {
        mockMvc.perform(get("/api/public/shops/dona-lupe"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Pastelería Doña Lupe"))
                .andExpect(jsonPath("$.products[*].name").value(org.hamcrest.Matchers.contains("Pastel redondo", "Cupcakes")))
                .andExpect(jsonPath("$.products[1].basePrice").value(30))
                .andExpect(jsonPath("$.deliveryFee").value(80))
                .andExpect(jsonPath("$.catalog.length()").value(0));

        mockMvc.perform(get("/api/public/shops/no-existe"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("No encontramos esta pastelería. Revisa el link."));
    }

    @Test
    void elServidorCalculaElPrecioAunqueElClienteMandeOtro() throws Exception {
        // "estimatedPrice": 1 viene en el JSON, y se ignora.
        String id = submit();

        var saved = requests.findById(UUID.fromString(id)).orElseThrow();
        assertThat(saved.getEstimatedPrice()).isEqualByComparingTo("360");
        assertThat(saved.getCustomerPhone()).isEqualTo("55 1234 5678");

        mockMvc.perform(as(anaToken, get("/api/requests")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].status").value("new"))
                // La solicitud guarda su copia del producto, con los precios del día en que llegó.
                .andExpect(jsonPath("$[0].lines[0].productName").value("Cupcakes"))
                .andExpect(jsonPath("$[0].lines[0].unitPrice").value(30))
                .andExpect(jsonPath("$[0].lines[0].options[0].name").value("Vainilla"))
                .andExpect(jsonPath("$[0].design").value("Con chispas de colores"))
                .andExpect(jsonPath("$[0].reviewedBy").doesNotExist());

        // La otra pastelería no ve la solicitud ni puede rechazarla.
        mockMvc.perform(as(brunoToken, get("/api/requests")))
                .andExpect(jsonPath("$.length()").value(0));
        mockMvc.perform(as(brunoToken, post("/api/requests/" + id + "/reject")))
                .andExpect(status().isNotFound());
    }

    @Test
    void sumaElEnvioADomicilioDeLaPasteleria() throws Exception {
        mockMvc.perform(as(anaToken, put("/api/shop/delivery-fee")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"deliveryFee\": 100}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deliveryFee").value(100));
        String home = publicRequest("55 1234 5678", "")
                .replace("{\"method\": \"pickup\"}", "{\"method\": \"delivery\", \"address\": \"Calle Ejemplo 123\"}");

        String body = mockMvc.perform(post("/api/public/shops/dona-lupe/requests").contentType(MediaType.APPLICATION_JSON).content(home))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        assertThat(requests.findById(UUID.fromString(JsonPath.read(body, "$.id"))).orElseThrow().getEstimatedPrice())
                .isEqualByComparingTo("460");
    }

    @Test
    void elClienteNoPuedePedirUnProductoOculto() throws Exception {
        Product cupcakes = products.cupcakes();
        cupcakes.update(cupcakes.getName(), cupcakes.getCategory(), "", null, cupcakes.getBasePrice(), false);
        productRepository.saveAndFlush(cupcakes);

        mockMvc.perform(get("/api/public/shops/dona-lupe"))
                .andExpect(jsonPath("$.products[*].name").value(org.hamcrest.Matchers.contains("Pastel redondo")));
        mockMvc.perform(post("/api/public/shops/dona-lupe/requests").contentType(MediaType.APPLICATION_JSON)
                        .content(publicRequest("55 1234 5678", "")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Uno de los productos ya no está disponible. Recarga la página."));
    }

    @Test
    void validaLaSolicitudConLosMensajesDeLaApp() throws Exception {
        mockMvc.perform(post("/api/public/shops/dona-lupe/requests").contentType(MediaType.APPLICATION_JSON)
                        .content(publicRequest("55 1234", "")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Escribe tu WhatsApp a 10 dígitos."));

        String today = publicRequest("55 1234 5678", "").replaceAll("\"deliveryAt\": \"[^\"]+\"", "\"deliveryAt\": \"" + Instant.now() + "\"");
        mockMvc.perform(post("/api/public/shops/dona-lupe/requests").contentType(MediaType.APPLICATION_JSON).content(today))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("La entrega debe ser a partir de mañana."));
    }

    @Test
    void aceptarCreaElPedidoYMarcaLaSolicitudEnUnSoloPaso() throws Exception {
        String id = submit();

        String order = mockMvc.perform(as(anaToken, post("/api/orders")).contentType(MediaType.APPLICATION_JSON).content(orderFrom(id)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.customer.channel").value("link"))
                .andReturn().getResponse().getContentAsString();
        String orderId = JsonPath.read(order, "$.id");

        var accepted = requests.findById(UUID.fromString(id)).orElseThrow();
        assertThat(accepted.getStatus()).isEqualTo(RequestStatus.ACCEPTED);
        mockMvc.perform(as(anaToken, get("/api/requests")))
                .andExpect(jsonPath("$[0].status").value("accepted"))
                .andExpect(jsonPath("$[0].orderId").value(orderId))
                .andExpect(jsonPath("$[0].reviewedBy.name").value("Ana"));

        // Aceptarla otra vez no crea un segundo pedido.
        mockMvc.perform(as(anaToken, post("/api/orders")).contentType(MediaType.APPLICATION_JSON).content(orderFrom(id)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("Esta solicitud ya se revisó."));
        assertThat(orders.count()).isEqualTo(1);

        mockMvc.perform(as(anaToken, post("/api/requests/" + id + "/reject")))
                .andExpect(status().isConflict());
    }

    @Test
    void laBandejaRespondeSinCuerpoSiNoCambio() throws Exception {
        submit();
        String etag = mockMvc.perform(as(anaToken, get("/api/requests")))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-cache, private"))
                .andReturn().getResponse().getHeader(HttpHeaders.ETAG);
        assertThat(etag).isNotBlank();

        // Mismo contenido: 304 y nada de cuerpo.
        mockMvc.perform(as(anaToken, get("/api/requests")).header(HttpHeaders.IF_NONE_MATCH, etag))
                .andExpect(status().isNotModified())
                .andExpect(content().string(""));

        // Llegó otra solicitud: la lista cambió y viaja completa.
        submit();
        mockMvc.perform(as(anaToken, get("/api/requests")).header(HttpHeaders.IF_NONE_MATCH, etag))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2));
    }

    @Test
    void rechazarGuardaQuienYCuando() throws Exception {
        String id = submit();

        mockMvc.perform(as(anaToken, post("/api/requests/" + id + "/reject")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("rejected"))
                .andExpect(jsonPath("$.reviewedBy.name").value("Ana"))
                .andExpect(jsonPath("$.reviewedAt").exists());

        // Una solicitud rechazada ya no se puede convertir en pedido.
        mockMvc.perform(as(anaToken, post("/api/orders")).contentType(MediaType.APPLICATION_JSON).content(orderFrom(id)))
                .andExpect(status().isConflict());
        assertThat(orders.count()).isZero();
    }

    @Test
    void elLinkDeAjustesUsaElSlugDeLaPasteleria() throws Exception {
        mockMvc.perform(as(anaToken, get("/api/shop")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slug").value("dona-lupe"));
    }
}
