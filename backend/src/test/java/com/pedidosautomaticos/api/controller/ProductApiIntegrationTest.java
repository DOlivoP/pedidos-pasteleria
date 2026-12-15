package com.pedidosautomaticos.api.controller;

import static com.pedidosautomaticos.api.controller.CatalogApiIntegrationTest.JPEG;
import static com.pedidosautomaticos.api.controller.CatalogApiIntegrationTest.as;
import static com.pedidosautomaticos.api.controller.CatalogApiIntegrationTest.file;
import static org.hamcrest.Matchers.contains;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.pedidosautomaticos.api.TestcontainersConfiguration;
import com.pedidosautomaticos.api.model.Role;
import com.pedidosautomaticos.api.model.Shop;
import com.pedidosautomaticos.api.model.User;
import com.pedidosautomaticos.api.repository.ShopRepository;
import com.pedidosautomaticos.api.repository.UserRepository;
import com.pedidosautomaticos.api.security.TokenService;
import java.time.ZoneId;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Los productos: crearlos, editarlos sin perder los ids de sus opciones, ordenarlos y borrarlos. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class ProductApiIntegrationTest {

    /** Un pastel con Tamaño (define el precio) y Extras (varias, cada una suma). */
    private static final String CAKE = """
            {
              "name": "Pastel de chocolate",
              "category": "Pasteles",
              "description": "Bizcocho húmedo con ganache",
              "basePrice": 0,
              "visible": true,
              "groups": [
                {"name": "Tamaño", "required": true, "multiple": false, "setsPrice": true,
                 "options": [{"name": "10 personas", "price": 450}, {"name": "20 personas", "price": 900}]},
                {"name": "Extras", "required": false, "multiple": true, "setsPrice": false,
                 "options": [{"name": "Velas", "price": 30}]}
              ]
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
    private TestcontainersConfiguration.DatabaseCleaner database;

    private String anaToken;
    private String brunoToken;

    @BeforeEach
    void resetDatabase() {
        database.clean();
        ZoneId zone = ZoneId.of("America/Mexico_City");
        Shop mine = shops.save(new Shop("Pastelería Doña Lupe", "dona-lupe", zone));
        anaToken = tokens.issue(users.save(new User(mine, "Ana", "ana@ejemplo.com", Role.OWNER)));
        Shop other = shops.save(new Shop("Otra pastelería", "otra", zone));
        brunoToken = tokens.issue(users.save(new User(other, "Bruno", "bruno@ejemplo.com", Role.OWNER)));
    }

    private ResultActions send(String token, MockHttpServletRequestBuilder request, String body)
            throws Exception {
        return mockMvc.perform(as(token, request).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private String create(String body) throws Exception {
        return send(anaToken, post("/api/products"), body)
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
    }

    @Test
    void creaUnProductoConSusGruposEnOrden() throws Exception {
        create(CAKE);

        mockMvc.perform(as(anaToken, get("/api/products")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("Pastel de chocolate"))
                .andExpect(jsonPath("$[0].groups[*].name").value(contains("Tamaño", "Extras")))
                .andExpect(jsonPath("$[0].groups[0].setsPrice").value(true))
                .andExpect(jsonPath("$[0].groups[0].options[1].price").value(900));
        // Otra pastelería no lo ve.
        mockMvc.perform(as(brunoToken, get("/api/products"))).andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void alEditarConservaLosIdsDeLasOpcionesQueSeQuedan() throws Exception {
        String created = create(CAKE);
        String id = JsonPath.read(created, "$.id");
        String groupId = JsonPath.read(created, "$.groups[0].id");
        String smallId = JsonPath.read(created, "$.groups[0].options[0].id");

        // Sube el precio de 10 personas, quita 20 personas, agrega 30 personas y quita los extras.
        String edit = """
                {
                  "name": "Pastel de chocolate", "category": "Pasteles", "basePrice": 0, "visible": true,
                  "groups": [
                    {"id": "%s", "name": "Tamaño", "required": true, "multiple": false, "setsPrice": true,
                     "options": [{"id": "%s", "name": "10 personas", "price": 500}, {"name": "30 personas", "price": 1350}]}
                  ]
                }
                """.formatted(groupId, smallId);
        send(anaToken, put("/api/products/" + id), edit)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.groups.length()").value(1))
                .andExpect(jsonPath("$.groups[0].id").value(groupId))
                .andExpect(jsonPath("$.groups[0].options[0].id").value(smallId))
                .andExpect(jsonPath("$.groups[0].options[0].price").value(500))
                .andExpect(jsonPath("$.groups[0].options[1].name").value("30 personas"));
    }

    @Test
    void noDejaUsarIdsDeOtroProducto() throws Exception {
        String first = create(CAKE);
        String second = create(CAKE.replace("Pastel de chocolate", "Pastel de vainilla"));
        String foreignOption = JsonPath.read(first, "$.groups[0].options[0].id");
        String secondId = JsonPath.read(second, "$.id");
        String secondGroup = JsonPath.read(second, "$.groups[0].id");

        String steal = """
                {"name": "Pastel de vainilla", "basePrice": 0, "visible": true, "groups": [
                  {"id": "%s", "name": "Tamaño", "required": true, "multiple": false, "setsPrice": true,
                   "options": [{"id": "%s", "name": "10 personas", "price": 450}]}
                ]}
                """.formatted(secondGroup, foreignOption);
        send(anaToken, put("/api/products/" + secondId), steal)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("El producto cambió mientras lo editabas. Recarga y vuelve a intentarlo."));
    }

    @Test
    void revisaLasReglasDeLosGrupos() throws Exception {
        String twoPriceSetters = CAKE.replace("\"multiple\": true, \"setsPrice\": false", "\"multiple\": false, \"setsPrice\": true")
                .replace("\"required\": false, \"multiple\": false, \"setsPrice\": true", "\"required\": true, \"multiple\": false, \"setsPrice\": true");
        send(anaToken, post("/api/products"), twoPriceSetters)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Solo un grupo puede definir el precio."));

        String optionalPriceSetter = CAKE.replace("\"required\": true, \"multiple\": false, \"setsPrice\": true",
                "\"required\": false, \"multiple\": false, \"setsPrice\": true");
        send(anaToken, post("/api/products"), optionalPriceSetter)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("El grupo que define el precio debe ser obligatorio y de una sola opción."));

        send(anaToken, post("/api/products"), CAKE.replace("\"price\": 450", "\"price\": 450.5"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Los precios deben ser pesos enteros."));
    }

    @Test
    void noRepiteNombres() throws Exception {
        create(CAKE);

        send(anaToken, post("/api/products"), CAKE.replace("Pastel de chocolate", "pastel de CHOCOLATE"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("Ya tienes un producto que se llama pastel de CHOCOLATE."));
        // En otra pastelería sí puede llamarse igual.
        send(brunoToken, post("/api/products"), CAKE).andExpect(status().isCreated());
    }

    @Test
    void ordenaYBorraConSusModelosYFotos() throws Exception {
        String first = JsonPath.read(create(CAKE), "$.id");
        String second = JsonPath.read(create(CAKE.replace("Pastel de chocolate", "Galletas")), "$.id");
        send(anaToken, post("/api/products/" + second + "/move"), "{\"direction\": -1}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].name").value(contains("Galletas", "Pastel de chocolate")));

        String photo = JsonPath.read(mockMvc.perform(as(anaToken, multipart("/api/photos").file(file(JPEG))))
                .andReturn().getResponse().getContentAsString(), "$.id");
        send(anaToken, post("/api/catalog"), """
                {"name": "Flores", "photoId": "%s", "productId": "%s", "optionIds": [], "visible": true}
                """.formatted(photo, first)).andExpect(status().isCreated());

        mockMvc.perform(as(anaToken, delete("/api/products/" + first))).andExpect(status().isNoContent());

        mockMvc.perform(as(anaToken, get("/api/catalog"))).andExpect(jsonPath("$.length()").value(0));
        mockMvc.perform(as(anaToken, get("/api/photos/" + photo))).andExpect(status().isNotFound());
        mockMvc.perform(as(brunoToken, delete("/api/products/" + second))).andExpect(status().isNotFound());
    }
}
