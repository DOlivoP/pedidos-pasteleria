package com.pedidosautomaticos.api.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.pedidosautomaticos.api.TestcontainersConfiguration;
import com.pedidosautomaticos.api.model.RequestStatus;
import com.pedidosautomaticos.api.model.Shop;
import com.pedidosautomaticos.api.model.User;
import com.pedidosautomaticos.api.repository.OrderRepository;
import com.pedidosautomaticos.api.repository.OrderRequestRepository;
import com.pedidosautomaticos.api.repository.PriceListRepository;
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
    private PriceListRepository priceLists;

    @Autowired
    private UserRepository users;

    @Autowired
    private ShopRepository shops;

    private String anaToken;
    private String brunoToken;

    @BeforeEach
    void resetDatabase() {
        requests.deleteAll();
        orders.deleteAll();
        priceLists.deleteAll();
        users.deleteAll();
        shops.deleteAll();

        ZoneId zone = ZoneId.of("America/Mexico_City");
        Shop mine = shops.save(new Shop("Pastelería Doña Lupe", "dona-lupe", zone));
        anaToken = tokens.issue(users.save(new User(mine, "Ana", "ana@ejemplo.com", null)));
        Shop other = shops.save(new Shop("Otra pastelería", "otra", zone));
        brunoToken = tokens.issue(users.save(new User(other, "Bruno", null, "5511112222")));
    }

    private static MockHttpServletRequestBuilder as(String token, MockHttpServletRequestBuilder request) {
        return request.header(HttpHeaders.AUTHORIZATION, "Bearer " + token);
    }

    /** 12 cupcakes de chocolate para dentro de tres días. Con los precios de ejemplo, $360. */
    private static String publicRequest(String phone, String extra) {
        String deliveryAt = Instant.now().plus(3, ChronoUnit.DAYS).toString();
        return """
                {
                  "customer": {"name": "Lucía Prueba", "phone": "%s"},
                  "items": [{"kind": "cupcake", "quantity": 12, "flavor": "Chocolate", "filling": ""}],
                  "decoration": "simple",
                  "extras": [],
                  "design": "Con chispas de colores",
                  "deliveryAt": "%s",
                  "delivery": {"method": "pickup"},
                  "estimatedPrice": 1%s
                }
                """.formatted(phone, deliveryAt, extra);
    }

    private String submit() throws Exception {
        String body = mockMvc.perform(post("/api/public/shops/dona-lupe/requests")
                        .contentType(MediaType.APPLICATION_JSON).content(publicRequest("55 1234 5678", "")))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.id");
    }

    private static String orderFrom(String requestId) {
        return """
                {
                  "customer": {"name": "Lucía Prueba", "phone": "55 1234 5678", "channel": "link"},
                  "items": [{"kind": "cupcake", "quantity": 12, "flavor": "Chocolate", "filling": ""}],
                  "decoration": "simple",
                  "deliveryAt": "2026-12-20T18:00:00Z",
                  "delivery": {"method": "pickup"},
                  "totalPrice": 400,
                  "deposit": 100,
                  "requestId": "%s"
                }
                """.formatted(requestId);
    }

    @Test
    void elClienteVeLaPasteleriaSinSesion() throws Exception {
        mockMvc.perform(get("/api/public/shops/dona-lupe"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Pastelería Doña Lupe"))
                // Sin lista guardada, usa la de ejemplo.
                .andExpect(jsonPath("$.priceList.cupcake").value(30))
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
                .andExpect(jsonPath("$[0].items[0].kind").value("cupcake"))
                .andExpect(jsonPath("$[0].design").value("Con chispas de colores"))
                .andExpect(jsonPath("$[0].reviewedBy").doesNotExist());

        // La otra pastelería no ve la solicitud ni puede rechazarla.
        mockMvc.perform(as(brunoToken, get("/api/requests")))
                .andExpect(jsonPath("$.length()").value(0));
        mockMvc.perform(as(brunoToken, post("/api/requests/" + id + "/reject")))
                .andExpect(status().isNotFound());
    }

    @Test
    void usaLaListaDePreciosGuardada() throws Exception {
        String prices = mockMvc.perform(as(anaToken, get("/api/price-list")))
                .andReturn().getResponse().getContentAsString();
        mockMvc.perform(as(anaToken, put("/api/price-list")).contentType(MediaType.APPLICATION_JSON)
                        .content(prices.replace("\"cupcake\":30", "\"cupcake\":35")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cupcake").value(35));

        String id = submit();

        assertThat(requests.findById(UUID.fromString(id)).orElseThrow().getEstimatedPrice()).isEqualByComparingTo("420");
    }

    @Test
    void dejaIntercambiarDosSaboresDeLugar() throws Exception {
        String prices = mockMvc.perform(as(anaToken, get("/api/price-list")))
                .andReturn().getResponse().getContentAsString();
        mockMvc.perform(as(anaToken, put("/api/price-list")).contentType(MediaType.APPLICATION_JSON).content(prices))
                .andExpect(status().isOk());

        // Hibernate actualiza fila por fila: a la mitad, las dos posiciones dicen "Chocolate". La
        // restricción DEFERRABLE espera al commit para revisar que no haya nombres repetidos.
        String swapped = prices.replace("\"name\":\"Vainilla\"", "\"name\":\"TEMP\"")
                .replace("\"name\":\"Chocolate\"", "\"name\":\"Vainilla\"")
                .replace("\"name\":\"TEMP\"", "\"name\":\"Chocolate\"");
        mockMvc.perform(as(anaToken, put("/api/price-list")).contentType(MediaType.APPLICATION_JSON).content(swapped))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.flavors[0].name").value("Chocolate"))
                .andExpect(jsonPath("$.flavors[1].name").value("Vainilla"));
    }

    @Test
    void rechazaPreciosConCentavosONombresRepetidos() throws Exception {
        String prices = mockMvc.perform(as(anaToken, get("/api/price-list")))
                .andReturn().getResponse().getContentAsString();

        mockMvc.perform(as(anaToken, put("/api/price-list")).contentType(MediaType.APPLICATION_JSON)
                        .content(prices.replace("\"cupcake\":30", "\"cupcake\":30.5")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Los precios deben ser pesos enteros, sin negativos."));

        mockMvc.perform(as(anaToken, put("/api/price-list")).contentType(MediaType.APPLICATION_JSON)
                        .content(prices.replace("\"name\":\"Chocolate\"", "\"name\":\"vainilla\"")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("El sabor \"vainilla\" está repetido."));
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
