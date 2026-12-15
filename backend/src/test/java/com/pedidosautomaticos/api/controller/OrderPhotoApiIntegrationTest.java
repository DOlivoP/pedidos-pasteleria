package com.pedidosautomaticos.api.controller;

import static com.pedidosautomaticos.api.controller.CatalogApiIntegrationTest.JPEG;
import static com.pedidosautomaticos.api.controller.CatalogApiIntegrationTest.as;
import static com.pedidosautomaticos.api.controller.CatalogApiIntegrationTest.file;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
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
import java.time.Instant;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

/**
 * Las fotos de los pedidos y las del link público: el cliente sube su foto, parte de un modelo, y
 * al aceptar la solicitud el pedido se queda con copias de las dos.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class OrderPhotoApiIntegrationTest {

    private static final String ORDER = """
            {
              "customer": {"name": "Lucía Prueba", "phone": "55 1234 5678", "channel": "whatsapp"},
              "lines": [LINES],
              "deliveryAt": "2026-12-20T18:00:00Z",
              "delivery": {"method": "pickup"},
              "totalPrice": 400
            }
            """;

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

    private TestProducts products;

    private String anaToken;
    private String brunoToken;

    @BeforeEach
    void resetDatabase() {
        database.clean();
        ZoneId zone = ZoneId.of("America/Mexico_City");
        Shop mine = shops.save(new Shop("Pastelería Doña Lupe", "dona-lupe", zone));
        products = TestProducts.create(productRepository, mine.getId());
        anaToken = tokens.issue(users.save(new User(mine, "Ana", "ana@ejemplo.com", Role.OWNER)));
        Shop other = shops.save(new Shop("Otra pastelería", "otra", zone));
        brunoToken = tokens.issue(users.save(new User(other, "Bruno", "bruno@ejemplo.com", Role.OWNER)));
    }

    private String createOrder() throws Exception {
        String body = mockMvc.perform(as(anaToken, post("/api/orders")).contentType(MediaType.APPLICATION_JSON).content(withLines(ORDER)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.photos.length()").value(0))
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.id");
    }

    private String addPhoto(String orderId, String kind) throws Exception {
        String body = mockMvc.perform(as(anaToken, multipart("/api/orders/" + orderId + "/photos").file(file(JPEG)).param("kind", kind)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.photos[-1].id");
    }

    @Test
    void agregaYQuitaFotosDelPedido() throws Exception {
        String order = createOrder();
        String first = addPhoto(order, "reference");
        // La foto es parte del pedido: agregarla sube su versión, como cualquier otro cambio.
        mockMvc.perform(as(anaToken, get("/api/orders/" + order))).andExpect(jsonPath("$.version").value(1));
        String second = addPhoto(order, "finished");
        String third = addPhoto(order, "finished");

        // Quitar la primera recorre las otras dos un lugar (ver la migración V5).
        mockMvc.perform(as(anaToken, delete("/api/orders/" + order + "/photos/" + first)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.photos[*].id").value(org.hamcrest.Matchers.contains(second, third)))
                .andExpect(jsonPath("$.photos[0].kind").value("finished"));
        mockMvc.perform(as(anaToken, get("/api/photos/" + first))).andExpect(status().isNotFound());
        mockMvc.perform(as(anaToken, get("/api/photos/" + second))).andExpect(status().isOk());
        mockMvc.perform(as(anaToken, get("/api/orders/" + order))).andExpect(jsonPath("$.photos.length()").value(2));
    }

    @Test
    void revisaElTipoYLaPasteleria() throws Exception {
        String order = createOrder();
        mockMvc.perform(as(anaToken, multipart("/api/orders/" + order + "/photos").file(file(JPEG)).param("kind", "selfie")))
                .andExpect(status().isBadRequest());
        mockMvc.perform(as(brunoToken, multipart("/api/orders/" + order + "/photos").file(file(JPEG)).param("kind", "reference")))
                .andExpect(status().isNotFound());
        mockMvc.perform(as(anaToken, delete("/api/orders/" + order + "/photos/" + java.util.UUID.randomUUID())))
                .andExpect(status().isNotFound());
    }

    private String createVisibleModel() throws Exception {
        String photo = JsonPath.read(mockMvc.perform(as(anaToken, multipart("/api/photos").file(file(JPEG))))
                .andReturn().getResponse().getContentAsString(), "$.id");
        String model = """
                {"name": "Pastel de flores", "description": "", "photoId": "%s", "visible": true,
                 "productId": "PRODUCT", "optionIds": []}
                """.formatted(photo).replace("PRODUCT", products.cupcakes().getId().toString());
        return JsonPath.read(mockMvc.perform(as(anaToken, post("/api/catalog")).contentType(MediaType.APPLICATION_JSON).content(model))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(), "$.id");
    }

    private String uploadPublic() throws Exception {
        return JsonPath.read(mockMvc.perform(multipart("/api/public/shops/dona-lupe/photos").file(file(JPEG)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(), "$.id");
    }

    private String publicRequest(String modelId, String photoId) {
        return """
                {
                  "customer": {"name": "Lucía Prueba", "phone": "5512345678"},
                  "lines": [LINES],
                  "design": "",
                  "deliveryAt": "%s",
                  "delivery": {"method": "pickup"},
                  "modelId": %s,
                  "referencePhotoId": %s
                }
                """.formatted(Instant.now().plus(3, ChronoUnit.DAYS),
                        modelId == null ? "null" : "\"" + modelId + "\"",
                        photoId == null ? "null" : "\"" + photoId + "\"");
    }

    @Test
    void alAceptarLaSolicitudElPedidoSeQuedaConCopiasDeSusFotos() throws Exception {
        String model = createVisibleModel();
        String reference = uploadPublic();

        String requestId = JsonPath.read(mockMvc.perform(post("/api/public/shops/dona-lupe/requests")
                        .contentType(MediaType.APPLICATION_JSON).content(withLines(publicRequest(model, reference))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(), "$.id");

        mockMvc.perform(as(anaToken, get("/api/requests")))
                .andExpect(jsonPath("$[0].modelId").value(model))
                .andExpect(jsonPath("$[0].modelName").value("Pastel de flores"))
                .andExpect(jsonPath("$[0].referencePhotoId").value(reference));
        // La foto del cliente no es pública: solo la ve la pastelería.
        mockMvc.perform(get("/api/photos/" + reference)).andExpect(status().isUnauthorized());
        mockMvc.perform(as(anaToken, get("/api/photos/" + reference))).andExpect(status().isOk());

        String accepted = mockMvc.perform(as(anaToken, post("/api/orders")).contentType(MediaType.APPLICATION_JSON)
                        .content(withLines(ORDER).replace("\"totalPrice\": 400", "\"totalPrice\": 400, \"requestId\": \"" + requestId + "\"")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.photos.length()").value(2))
                .andExpect(jsonPath("$.photos[*].kind").value(org.hamcrest.Matchers.everyItem(org.hamcrest.Matchers.is("reference"))))
                .andReturn().getResponse().getContentAsString();

        // Son copias: otro id, y siguen ahí aunque se borre el modelo.
        List<String> copies = JsonPath.read(accepted, "$.photos[*].id");
        assertThat(copies).doesNotContain(reference);
        mockMvc.perform(as(anaToken, delete("/api/catalog/" + model))).andExpect(status().isNoContent());
        for (String copy : copies) {
            mockMvc.perform(as(anaToken, get("/api/photos/" + copy))).andExpect(status().isOk());
        }
    }

    @Test
    void rechazaModelosOcultosYFotosYaUsadas() throws Exception {
        String model = createVisibleModel();
        String hidden = JsonPath.read(mockMvc.perform(as(anaToken, get("/api/catalog"))).andReturn().getResponse().getContentAsString(), "$[0].photoId");

        // La foto de un modelo ya está en uso: un cliente no puede mandarla como suya.
        mockMvc.perform(post("/api/public/shops/dona-lupe/requests").contentType(MediaType.APPLICATION_JSON)
                        .content(withLines(publicRequest(null, hidden))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("La foto ya no está disponible. Súbela otra vez."));

        // Un modelo de otra pastelería tampoco existe para esta.
        mockMvc.perform(post("/api/public/shops/otra/requests").contentType(MediaType.APPLICATION_JSON)
                        .content(withLines(publicRequest(model, null))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Ese modelo ya no está disponible. Escoge otro."));
    }

    /** Pone en el JSON un renglón de 12 cupcakes de los productos de prueba. */
    private String withLines(String json) {
        return json.replace("LINES", TestProducts.line(products.cupcakes(), 12));
    }
}
