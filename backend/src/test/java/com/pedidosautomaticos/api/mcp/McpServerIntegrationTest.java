package com.pedidosautomaticos.api.mcp;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.pedidosautomaticos.api.TestProducts;
import com.pedidosautomaticos.api.TestcontainersConfiguration;
import com.pedidosautomaticos.api.model.Role;
import com.pedidosautomaticos.api.model.Shop;
import com.pedidosautomaticos.api.model.User;
import com.pedidosautomaticos.api.repository.ProductRepository;
import com.pedidosautomaticos.api.repository.ShopRepository;
import com.pedidosautomaticos.api.repository.UserRepository;
import com.pedidosautomaticos.api.security.TokenService;
import io.modelcontextprotocol.client.McpClient;
import io.modelcontextprotocol.client.McpSyncClient;
import io.modelcontextprotocol.client.transport.HttpClientStreamableHttpTransport;
import io.modelcontextprotocol.spec.McpSchema;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.assertj.core.api.InstanceOfAssertFactories;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

/**
 * El servidor MCP de punta a punta: la API corre en un puerto de verdad y un cliente MCP real (el
 * SDK oficial de Java, el mismo protocolo que usa Claude) se conecta con una llave de conexión.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class McpServerIntegrationTest {

    private static final ZoneId ZONE = ZoneId.of("America/Mexico_City");

    @LocalServerPort
    private int port;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private TokenService tokens;

    @Autowired
    private UserRepository users;

    @Autowired
    private ShopRepository shops;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private TestcontainersConfiguration.DatabaseCleaner database;

    private String anaToken;
    private String luisToken;
    private String brunoToken;
    private final List<McpSyncClient> clients = new ArrayList<>();

    @BeforeEach
    void resetDatabase() {
        database.clean();
        Shop mine = shops.save(new Shop("Pastelería Doña Lupe", "dona-lupe", ZONE));
        anaToken = tokens.issue(users.save(new User(mine, "Ana", "ana@ejemplo.com", Role.OWNER)));
        luisToken = tokens.issue(users.save(new User(mine, "Luis", "luis@ejemplo.com", Role.STAFF)));
        TestProducts.create(productRepository, mine.getId());
        Shop other = shops.save(new Shop("Otra pastelería", "otra", ZONE));
        TestProducts.create(productRepository, other.getId());
        brunoToken = tokens.issue(users.save(new User(other, "Bruno", "bruno@ejemplo.com", Role.OWNER)));
    }

    @AfterEach
    void closeClients() {
        clients.forEach(McpSyncClient::closeGracefully);
    }

    /** Crea la llave de conexión como lo hace la app, con la sesión normal de la persona. */
    private String createKey(String token) throws Exception {
        String body = mockMvc.perform(post("/api/connection-key").header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.key");
    }

    private McpSyncClient connect(String key) {
        var transport = HttpClientStreamableHttpTransport.builder("http://localhost:" + port)
                .endpoint("/mcp")
                .requestBuilder(HttpRequest.newBuilder().header(HttpHeaders.AUTHORIZATION, "Bearer " + key))
                .build();
        McpSyncClient client = McpClient.sync(transport).requestTimeout(Duration.ofSeconds(20)).build();
        clients.add(client);
        client.initialize();
        return client;
    }

    private static McpSchema.CallToolResult call(McpSyncClient client, String tool, Map<String, Object> arguments) {
        return client.callTool(new McpSchema.CallToolRequest(tool, arguments));
    }

    /** El texto de la respuesta: el JSON que regresó la herramienta, o el mensaje de error. */
    private static String text(McpSchema.CallToolResult result) {
        return ((McpSchema.TextContent) result.content().getFirst()).text();
    }

    private static String inDays(int days) {
        return LocalDate.now(ZONE).plusDays(days).toString();
    }

    /** 12 cupcakes de vainilla. Con los precios de TestProducts, $30 cada uno: $360. */
    private static Map<String, Object> cupcakeOrder(String customer, String phone, int days) {
        return Map.of(
                "customerName", customer,
                "customerPhone", phone,
                "deliveryDate", inDays(days),
                "deliveryTime", "16:30",
                // Con otras mayúsculas a propósito: el modelo no siempre copia el nombre exacto.
                "lines", List.of(Map.of("product", "cupcakes", "quantity", 12, "options", List.of("Vainilla"))),
                "deposit", 100);
    }

    private int mcpStatus(String authorization) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/mcp"))
                .header("Content-Type", "application/json")
                .header("Accept", "application/json, text/event-stream")
                .POST(HttpRequest.BodyPublishers.ofString("{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/list\"}"));
        if (authorization != null) {
            request.header(HttpHeaders.AUTHORIZATION, authorization);
        }
        try (HttpClient http = HttpClient.newHttpClient()) {
            return http.send(request.build(), HttpResponse.BodyHandlers.discarding()).statusCode();
        }
    }

    @Test
    void sinUnaLlaveValidaElServidorRespondeNoAutorizado() throws Exception {
        assertThat(mcpStatus(null)).isEqualTo(401);
        assertThat(mcpStatus("Bearer pa_inventada")).isEqualTo(401);
        // El JWT de la app no sirve para /mcp: ahí solo valen las llaves de conexión.
        assertThat(mcpStatus("Bearer " + anaToken)).isEqualTo(401);
        assertThat(mcpStatus("Bearer " + createKey(anaToken))).isEqualTo(200);
    }

    @Test
    void publicaLasOchoHerramientasYSoloUnaEscribe() throws Exception {
        List<McpSchema.Tool> tools = connect(createKey(anaToken)).listTools().tools();

        assertThat(tools).extracting(McpSchema.Tool::name).containsExactlyInAnyOrder(
                "list_orders", "search_orders", "pending_payments", "pending_requests", "list_products", "quote_order",
                "create_order", "sales_summary");
        // Lo mínimo para crear un pedido; lo demás es opcional o se calcula.
        assertThat(tools.stream().filter(tool -> tool.name().equals("create_order")).findFirst().orElseThrow().inputSchema())
                .extractingByKey("required").asInstanceOf(InstanceOfAssertFactories.LIST)
                .containsExactlyInAnyOrder("customerName", "deliveryDate", "deliveryTime", "lines");
        assertThat(tools).filteredOn(tool -> !Boolean.TRUE.equals(tool.annotations().readOnlyHint()))
                .extracting(McpSchema.Tool::name).containsExactly("create_order");
    }

    @Test
    void creaUnPedidoConElPrecioDeLosProductosYLoEncuentra() throws Exception {
        McpSyncClient ana = connect(createKey(anaToken));

        McpSchema.CallToolResult created = call(ana, "create_order", cupcakeOrder("Lucía Prueba", "55 1234 5678", 3));
        assertThat(created.isError()).as(text(created)).isFalse();
        assertThat(JsonPath.<Number>read(text(created), "$.total").intValue()).isEqualTo(360);
        assertThat(JsonPath.<Number>read(text(created), "$.remaining").intValue()).isEqualTo(260);
        assertThat(JsonPath.<String>read(text(created), "$.delivery")).endsWith("16:30");

        String listed = text(call(ana, "list_orders", Map.of("from", inDays(3))));
        assertThat(JsonPath.<List<String>>read(listed, "$[*].customer")).containsExactly("Lucía Prueba");
        assertThat(JsonPath.<List<String>>read(listed, "$[0].products")).containsExactly("12 × Cupcakes (Sabor: Vainilla)");

        // Por parte del teléfono, escrito sin espacios.
        String found = text(call(ana, "search_orders", Map.of("text", "12345678")));
        assertThat(JsonPath.<List<String>>read(found, "$[*].customer")).containsExactly("Lucía Prueba");

        // Lo creó Ana: el pedido queda a su nombre, igual que desde la app.
        mockMvc.perform(get("/api/orders").param("from", LocalDate.now(ZONE).atStartOfDay(ZONE).toInstant().toString())
                        .param("to", LocalDate.now(ZONE).plusDays(10).atStartOfDay(ZONE).toInstant().toString())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + anaToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].createdBy.name").value("Ana"));
    }

    @Test
    void cadaLlaveSoloVeSuPasteleria() throws Exception {
        McpSyncClient ana = connect(createKey(anaToken));
        McpSyncClient bruno = connect(createKey(brunoToken));
        call(ana, "create_order", cupcakeOrder("Cliente de Ana", "5511111111", 2));
        call(bruno, "create_order", cupcakeOrder("Cliente de Bruno", "5522222222", 2));

        assertThat(JsonPath.<List<String>>read(text(call(ana, "list_orders", Map.of("from", inDays(2)))), "$[*].customer"))
                .containsExactly("Cliente de Ana");
        assertThat(JsonPath.<List<String>>read(text(call(bruno, "search_orders", Map.of("text", "cliente"))), "$[*].customer"))
                .containsExactly("Cliente de Bruno");
    }

    @Test
    void sumaLoQueFaltaPorCobrar() throws Exception {
        McpSyncClient ana = connect(createKey(anaToken));
        call(ana, "create_order", cupcakeOrder("Lucía", "5511111111", 1));
        Map<String, Object> paid = new HashMap<>(cupcakeOrder("Pagado", "5522222222", 2));
        paid.put("deposit", 360);
        call(ana, "create_order", paid);

        String pending = text(call(ana, "pending_payments", Map.of()));
        assertThat(JsonPath.<List<String>>read(pending, "$.orders[*].customer")).containsExactly("Lucía");
        assertThat(JsonPath.<Number>read(pending, "$.totalRemaining").intValue()).isEqualTo(260);
    }

    @Test
    void listaLosProductosConSusOpcionesYPrecios() throws Exception {
        String catalog = text(call(connect(createKey(anaToken)), "list_products", Map.of()));

        assertThat(JsonPath.<List<String>>read(catalog, "$.products[*].name")).containsExactly("Pastel redondo", "Cupcakes");
        assertThat(JsonPath.<List<String>>read(catalog, "$.products[0].groups[0].options")).contains("20 personas: $900.00");
        assertThat(JsonPath.<Number>read(catalog, "$.deliveryFee").intValue()).isEqualTo(80);
    }

    @Test
    void cotizaConLosPreciosDeLosProductosYElEnvio() throws Exception {
        String quote = text(call(connect(createKey(anaToken)), "quote_order", Map.of(
                "lines", List.of(Map.of("product", "Pastel redondo", "quantity", 1, "options", List.of("20 personas", "Velas"))),
                "homeDelivery", true)));

        assertThat(JsonPath.<List<String>>read(quote, "$.lines[*].description"))
                .containsExactly("1 × Pastel redondo (Tamaño: 20 personas, Extras: Velas)");
        assertThat(JsonPath.<Number>read(quote, "$.lines[0].unitPrice").intValue()).isEqualTo(930);
        assertThat(JsonPath.<Number>read(quote, "$.delivery").intValue()).isEqualTo(80);
        assertThat(JsonPath.<Number>read(quote, "$.total").intValue()).isEqualTo(1010);
    }

    @Test
    void unaOpcionQueNoExisteDiceComoCorregirla() throws Exception {
        McpSchema.CallToolResult result = call(connect(createKey(anaToken)), "quote_order", Map.of(
                "lines", List.of(Map.of("product", "Pastel redondo", "quantity", 1, "options", List.of("200 personas")))));

        assertThat(result.isError()).isTrue();
        assertThat(text(result)).contains("No hay una opción \"200 personas\" en Pastel redondo");
    }

    @Test
    void muestraLasSolicitudesNuevasDelLink() throws Exception {
        String deliveryAt = LocalDate.now(ZONE).plusDays(4).atTime(12, 0).atZone(ZONE).toInstant().toString();
        mockMvc.perform(post("/api/public/shops/dona-lupe/requests").contentType(MediaType.APPLICATION_JSON).content("""
                        {
                          "customer": {"name": "Marta Prueba", "phone": "5512345678"},
                          "lines": [{"productId": "%s", "quantity": 6, "optionIds": []}],
                          "design": "", "deliveryAt": "%s", "delivery": {"method": "pickup"}
                        }
                        """.formatted(cupcakesOfAna(), deliveryAt)))
                .andExpect(status().isCreated());

        String requests = text(call(connect(createKey(anaToken)), "pending_requests", Map.of()));
        assertThat(JsonPath.<List<String>>read(requests, "$[*].customer")).containsExactly("Marta Prueba");
    }

    @Test
    void unErrorRegresaElMensajeParaQueElModeloLoCorrija() throws Exception {
        McpSchema.CallToolResult result = call(connect(createKey(anaToken)), "create_order", cupcakeOrder("Lucía", "", -1));

        assertThat(result.isError()).isTrue();
        assertThat(text(result)).contains("La entrega ya pasó");
    }

    @Test
    void crearOtraLlaveOBorrarlaCortaLaAnterior() throws Exception {
        String first = createKey(anaToken);
        String second = createKey(anaToken);
        assertThat(mcpStatus("Bearer " + first)).isEqualTo(401);
        assertThat(mcpStatus("Bearer " + second)).isEqualTo(200);

        mockMvc.perform(get("/api/connection-key").header(HttpHeaders.AUTHORIZATION, "Bearer " + anaToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.key").doesNotExist())
                .andExpect(jsonPath("$.keyPrefix").value(second.substring(0, 10)));

        mockMvc.perform(delete("/api/connection-key").header(HttpHeaders.AUTHORIZATION, "Bearer " + anaToken))
                .andExpect(status().isNoContent());
        assertThat(mcpStatus("Bearer " + second)).isEqualTo(401);
        mockMvc.perform(get("/api/connection-key").header(HttpHeaders.AUTHORIZATION, "Bearer " + anaToken))
                .andExpect(status().isNoContent());
    }

    @Test
    void elResumenDaLosMismosNumerosQueLaApp() throws Exception {
        McpSyncClient ana = connect(createKey(anaToken));
        assertThat(call(ana, "create_order", cupcakeOrder("Lucía Prueba", "55 1234 5678", 3)).isError()).isFalse();

        McpSchema.CallToolResult summary = call(ana, "sales_summary", Map.of("period", "day", "date", inDays(3)));
        assertThat(summary.isError()).as(text(summary)).isFalse();
        String fromTool = text(summary);
        assertThat(JsonPath.<Number>read(fromTool, "$.sales.count").intValue()).isEqualTo(1);
        assertThat(JsonPath.<Number>read(fromTool, "$.sales.amount").intValue()).isEqualTo(360);
        assertThat(JsonPath.<String>read(fromTool, "$.topProducts[0].name")).isEqualTo("Cupcakes");

        // La pestaña Resumen pide lo mismo por HTTP y recibe los mismos números.
        String fromApp = mockMvc.perform(get("/api/stats").param("period", "day").param("date", inDays(3))
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + anaToken))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(JsonPath.<Object>read(fromTool, "$.sales")).isEqualTo(JsonPath.read(fromApp, "$.sales"));
        assertThat(JsonPath.<Object>read(fromTool, "$.team")).isEqualTo(JsonPath.read(fromApp, "$.team"));

        // La gráfica de la semana también: la IA puede decir cuál fue el mejor día.
        String weekFromTool = text(call(ana, "sales_summary", Map.of("period", "week", "date", inDays(3))));
        String weekFromApp = mockMvc.perform(get("/api/stats").param("period", "week").param("date", inDays(3))
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + anaToken))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(JsonPath.<List<?>>read(weekFromTool, "$.series")).hasSize(7);
        assertThat(JsonPath.<Object>read(weekFromTool, "$.series")).isEqualTo(JsonPath.read(weekFromApp, "$.series"));
    }

    @Test
    void siLaDuenaPasaAEquipoSuLlaveYaNoVeElResumen() throws Exception {
        McpSyncClient ana = connect(createKey(anaToken));
        // Otra persona queda como dueña y Ana pasa a equipo, con la llave que ya tenía.
        users.findByEmail("luis@ejemplo.com").ifPresent(luis -> {
            luis.changeRole(Role.OWNER);
            users.save(luis);
        });
        users.findByEmail("ana@ejemplo.com").ifPresent(user -> {
            user.changeRole(Role.STAFF);
            users.save(user);
        });

        McpSchema.CallToolResult summary = call(ana, "sales_summary", Map.of());
        assertThat(summary.isError()).isTrue();
        // Las demás herramientas siguen funcionando para el equipo.
        assertThat(call(ana, "list_products", Map.of()).isError()).isFalse();
    }

    @Test
    void soloLaDuenaCreaLlaves() throws Exception {
        mockMvc.perform(post("/api/connection-key").header(HttpHeaders.AUTHORIZATION, "Bearer " + luisToken))
                .andExpect(status().isForbidden());
    }

    private String cupcakesOfAna() {
        return productRepository.findByShopIdAndNameIgnoreCase(shops.findBySlug("dona-lupe").orElseThrow().getId(), "Cupcakes")
                .orElseThrow().getId().toString();
    }
}
