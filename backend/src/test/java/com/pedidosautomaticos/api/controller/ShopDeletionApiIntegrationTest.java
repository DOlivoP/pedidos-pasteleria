package com.pedidosautomaticos.api.controller;

import static com.pedidosautomaticos.api.controller.CatalogApiIntegrationTest.JPEG;
import static com.pedidosautomaticos.api.controller.CatalogApiIntegrationTest.as;
import static com.pedidosautomaticos.api.controller.CatalogApiIntegrationTest.file;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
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
import com.pedidosautomaticos.api.storage.PhotoStorage;
import com.pedidosautomaticos.api.storage.StoredFileNotFoundException;
import java.time.Instant;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.RequestBuilder;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * Borrar una pastelería: se va todo lo suyo, en la base y en el almacenamiento, y lo de otras
 * pastelerías se queda. Contra PostgreSQL y SeaweedFS en Docker.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class ShopDeletionApiIntegrationTest {

    /** Todas las tablas con datos de una pastelería. Si se agrega una tabla, va aquí también. */
    private static final List<String> TABLES = List.of(
            "shops", "users", "orders", "order_lines", "order_line_options", "payments", "order_photos",
            "order_requests", "catalog_models", "photos", "products", "option_groups", "product_options",
            "login_codes", "connection_keys");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private TokenService tokens;

    @Autowired
    private UserRepository users;

    @Autowired
    private ShopRepository shops;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private PhotoStorage storage;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private TestcontainersConfiguration.DatabaseCleaner database;

    private TestProducts products;

    private UUID mineId;
    private UUID otherId;
    private String anaToken;
    private String luisToken;
    private String brunoToken;

    @BeforeEach
    void resetDatabase() {
        database.clean();
        ZoneId zone = ZoneId.of("America/Mexico_City");
        Shop mine = shops.save(new Shop("Pastelería Doña Lupe", "dona-lupe", zone));
        mineId = mine.getId();
        products = TestProducts.create(productRepository, mineId);
        anaToken = tokens.issue(users.save(new User(mine, "Ana", "ana@ejemplo.com", Role.OWNER)));
        luisToken = tokens.issue(users.save(new User(mine, "Luis", "luis@ejemplo.com", Role.STAFF)));
        Shop other = shops.save(new Shop("Otra pastelería", "otra", zone));
        otherId = other.getId();
        brunoToken = tokens.issue(users.save(new User(other, "Bruno", "bruno@ejemplo.com", Role.OWNER)));
    }

    private String perform(RequestBuilder request, int expectedStatus) throws Exception {
        return mockMvc.perform(request)
                .andExpect(status().is(expectedStatus))
                .andReturn().getResponse().getContentAsString();
    }

    private String json(String token, MockHttpServletRequestBuilder request, String body, int expectedStatus) throws Exception {
        MockHttpServletRequestBuilder withBody = request.contentType(MediaType.APPLICATION_JSON).content(body);
        return perform(token == null ? withBody : as(token, withBody), expectedStatus);
    }

    private String upload(String token) throws Exception {
        return JsonPath.read(perform(as(token, multipart("/api/photos").file(file(JPEG))), 201), "$.id");
    }

    /**
     * Llena la pastelería de Ana con un poco de todo: productos, catálogo, logo, una solicitud
     * aceptada como pedido con su anticipo, un pago, una foto del pedido, una llave de conexión y
     * un código de entrada pendiente para Luis.
     */
    private void fillAnasShop() throws Exception {
        json(anaToken, post("/api/products"), """
                {"name": "Galletas", "category": "Galletas", "photoId": "%s", "basePrice": 15, "visible": true, "groups": []}
                """.formatted(upload(anaToken)), 201);

        json(anaToken, post("/api/catalog"), """
                {
                  "name": "Pastel de flores", "description": "Dos pisos con flores", "photoId": "%s",
                  "productId": "%s", "optionIds": ["%s"], "visible": true
                }
                """.formatted(upload(anaToken), products.cake().getId(), products.option("20 personas")), 201);

        json(anaToken, put("/api/shop/brand"), """
                {"name": "Pastelería Doña Lupe", "slug": "dona-lupe", "palette": "fresa", "logoPhotoId": "%s"}
                """.formatted(upload(anaToken)), 200);

        String requestId = JsonPath.read(json(null, post("/api/public/shops/dona-lupe/requests"), """
                {
                  "customer": {"name": "Lucía Prueba", "phone": "55 1234 5678"},
                  "lines": [%s],
                  "design": "Con chispas de colores", "deliveryAt": "%s",
                  "delivery": {"method": "pickup"}, "estimatedPrice": 1
                }
                """.formatted(TestProducts.line(products.cupcakes(), 12), Instant.now().plus(3, ChronoUnit.DAYS)), 201), "$.id");
        String orderId = JsonPath.read(json(luisToken, post("/api/orders"), """
                {
                  "customer": {"name": "Lucía Prueba", "phone": "55 1234 5678", "channel": "link"},
                  "lines": [%s, %s],
                  "deliveryAt": "2026-12-20T18:00:00Z", "delivery": {"method": "pickup"},
                  "totalPrice": 400, "deposit": 100, "requestId": "%s"
                }
                """.formatted(TestProducts.line(products.cupcakes(), 12),
                        TestProducts.line(products.cake(), 1, products.option("20 personas"), products.option("Velas")),
                        requestId), 201), "$.id");
        json(anaToken, post("/api/orders/" + orderId + "/payments"), "{\"amount\": 50}", 200);
        perform(as(anaToken, multipart("/api/orders/" + orderId + "/photos").file(file(JPEG)).param("kind", "reference")), 200);

        perform(as(anaToken, post("/api/connection-key")), 201);
        json(null, post("/api/auth/code"), "{\"email\": \"luis@ejemplo.com\"}", 202);
    }

    private long rowsOf(String table) {
        return jdbc.queryForObject("SELECT count(*) FROM " + table, Long.class);
    }

    private List<String> fileKeysOf(UUID shopId) {
        return jdbc.queryForList("SELECT storage_key FROM photos WHERE shop_id = ?", String.class, shopId);
    }

    @Test
    void laAdminBorraLaPasteleriaConTodoLoSuyo() throws Exception {
        fillAnasShop();
        // Bruno también tiene una foto, para revisar que lo suyo no se toque.
        upload(brunoToken);
        List<String> anasFiles = fileKeysOf(mineId);
        List<String> brunosFiles = fileKeysOf(otherId);
        // La del producto, la del catálogo, el logo y la del pedido.
        assertThat(anasFiles).hasSize(4);
        // Con datos en cada tabla, la prueba de abajo sí demuestra que se borraron.
        TABLES.forEach(table -> assertThat(rowsOf(table)).as(table).isPositive());

        perform(as(anaToken, delete("/api/shop")), 204);

        // Solo queda lo de Bruno: su pastelería, su persona y su foto.
        assertThat(rowsOf("shops")).isEqualTo(1);
        assertThat(rowsOf("users")).isEqualTo(1);
        assertThat(rowsOf("photos")).isEqualTo(1);
        TABLES.stream()
                .filter(table -> !List.of("shops", "users", "photos").contains(table))
                .forEach(table -> assertThat(rowsOf(table)).as(table).isZero());
        anasFiles.forEach(key -> assertThatThrownBy(() -> storage.get(key)).isInstanceOf(StoredFileNotFoundException.class));
        assertThat(storage.get(brunosFiles.getFirst())).isEqualTo(JPEG);

        // La sesión de Ana ya no sirve, y el link para clientes ya no existe.
        perform(as(anaToken, get("/api/shop")), 401);
        perform(get("/api/public/shops/dona-lupe"), 404);
        // El correo queda libre: Ana puede crear una pastelería nueva con él.
        json(null, post("/api/auth/signup"), """
                {"name": "Ana", "email": "ana@ejemplo.com", "shopName": "Pasteles Ana"}
                """, 202);
    }

    @Test
    void soloUnAdminPuedeBorrarla() throws Exception {
        perform(as(luisToken, delete("/api/shop")), 403);
        perform(delete("/api/shop"), 401);

        assertThat(rowsOf("shops")).isEqualTo(2);
        assertThat(rowsOf("users")).isEqualTo(3);
    }
}
