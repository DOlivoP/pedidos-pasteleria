package com.pedidosautomaticos.api.controller;

import static com.pedidosautomaticos.api.controller.CatalogApiIntegrationTest.as;
import static org.hamcrest.Matchers.contains;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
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

/** Roles y equipo: qué puede hacer cada quien, y las reglas para agregar, cambiar y quitar. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class TeamApiIntegrationTest {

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

    private User ana;
    private User luis;
    private String anaToken;
    private String luisToken;

    @BeforeEach
    void resetDatabase() {
        database.clean();
        ZoneId zone = ZoneId.of("America/Mexico_City");
        Shop shop = shops.save(new Shop("Pastelería Doña Lupe", "dona-lupe", zone));
        ana = users.save(new User(shop, "Ana", "ana@ejemplo.com", Role.OWNER));
        luis = users.save(new User(shop, "Luis", "luis@ejemplo.com", Role.STAFF));
        products = TestProducts.create(productRepository, shop.getId());
        anaToken = tokens.issue(ana);
        luisToken = tokens.issue(luis);
        Shop other = shops.save(new Shop("Otra pastelería", "otra", zone));
        users.save(new User(other, "Bruno", "bruno@ejemplo.com", Role.OWNER));
    }

    /** token null: sin sesión, como el link para clientes o pedir un código. */
    private ResultActions json(String token, MockHttpServletRequestBuilder request, String body) throws Exception {
        MockHttpServletRequestBuilder withBody = request.contentType(MediaType.APPLICATION_JSON).content(body);
        return mockMvc.perform(token == null ? withBody : as(token, withBody));
    }

    /** Cambiar el costo de envío es cosa de admin, igual que los productos. */
    private static final String DELIVERY_FEE = "{\"deliveryFee\": 90}";

    private String order() {
        return ORDER.replace("LINES", TestProducts.line(products.cupcakes(), 12));
    }

    @Test
    void laSesionDiceElRol() throws Exception {
        mockMvc.perform(as(anaToken, get("/api/auth/me"))).andExpect(jsonPath("$.role").value("owner"));
        mockMvc.perform(as(luisToken, get("/api/auth/me"))).andExpect(jsonPath("$.role").value("staff"));
    }

    @Test
    void soloLaDuenaCambiaPreciosMarcaYEquipo() throws Exception {
        json(luisToken, put("/api/shop/delivery-fee"), DELIVERY_FEE)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.detail").value("Solo un admin de la pastelería puede hacer esto."));
        json(anaToken, put("/api/shop/delivery-fee"), DELIVERY_FEE).andExpect(status().isOk());
        // Un cuerpo válido: con uno inválido, Bean Validation respondería 400 antes de revisar el rol.
        json(luisToken, put("/api/products/" + products.cupcakes().getId()), """
                {"name": "Cupcakes", "basePrice": 1, "visible": true, "groups": []}
                """).andExpect(status().isForbidden());

        json(luisToken, put("/api/shop/brand"), """
                {"name": "Luis", "slug": "luis", "palette": "fresa", "logoPhotoId": null}
                """).andExpect(status().isForbidden());
        json(luisToken, post("/api/team"), """
                {"name": "Marta", "email": "marta@ejemplo.com", "role": "staff"}
                """).andExpect(status().isForbidden());

        // Lo del día a día sí lo puede hacer todo el equipo.
        json(luisToken, post("/api/orders"), order())
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.createdBy.name").value("Luis"));
    }

    @Test
    void laDuenaAgregaAAlguienYEsaPersonaPuedeEntrar() throws Exception {
        json(anaToken, post("/api/team"), """
                {"name": " Marta ", "email": " Marta@Ejemplo.com ", "role": "staff"}
                """)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Marta"))
                .andExpect(jsonPath("$.email").value("marta@ejemplo.com"))
                .andExpect(jsonPath("$.role").value("staff"));

        mockMvc.perform(as(anaToken, get("/api/team")))
                .andExpect(jsonPath("$[*].name").value(contains("Ana", "Luis", "Marta")))
                .andExpect(jsonPath("$[0].you").value(true));
        // El resto del equipo ve quién está, pero no los correos.
        mockMvc.perform(as(luisToken, get("/api/team")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[2].email").doesNotExist());

        // Entra con el código de siempre.
        json(null, post("/api/auth/code"), "{\"email\": \"marta@ejemplo.com\"}").andExpect(status().isAccepted());
    }

    @Test
    void noSeRepiteNiSeRobaUnCorreo() throws Exception {
        json(anaToken, post("/api/team"), """
                {"name": "Luis", "email": "luis@ejemplo.com", "role": "staff"}
                """).andExpect(status().isConflict()).andExpect(jsonPath("$.detail").value("Esa persona ya está en tu equipo."));
        json(anaToken, post("/api/team"), """
                {"name": "Bruno", "email": "bruno@ejemplo.com", "role": "staff"}
                """).andExpect(status().isConflict());
        json(anaToken, post("/api/team"), """
                {"name": "Nadie", "email": "hola", "role": "staff"}
                """).andExpect(status().isBadRequest());
        json(anaToken, post("/api/team"), """
                {"name": "Nadie", "email": "nadie@ejemplo.com", "role": "jefa"}
                """).andExpect(status().isBadRequest());
    }

    @Test
    void nuncaFaltaUnaDuena() throws Exception {
        json(anaToken, put("/api/team/" + ana.getId() + "/role"), "{\"role\": \"staff\"}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("La pastelería necesita al menos un admin. Antes nombra admin a otra persona."));

        // Con otra dueña, Ana ya puede dejar de serlo.
        json(anaToken, put("/api/team/" + luis.getId() + "/role"), "{\"role\": \"owner\"}").andExpect(status().isOk());
        json(anaToken, put("/api/team/" + ana.getId() + "/role"), "{\"role\": \"staff\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("staff"));
    }

    @Test
    void elRolNuevoCuentaDesdeLaSiguientePeticion() throws Exception {
        json(luisToken, put("/api/shop/delivery-fee"), DELIVERY_FEE).andExpect(status().isForbidden());

        json(anaToken, put("/api/team/" + luis.getId() + "/role"), "{\"role\": \"owner\"}").andExpect(status().isOk());

        // El mismo token de Luis, sin volver a entrar: el rol se lee de la base en cada petición.
        json(luisToken, put("/api/shop/delivery-fee"), DELIVERY_FEE).andExpect(status().isOk());
    }

    @Test
    void quitarAAlguienLeCierraLaSesionPeroSuNombreSigueEnSusPedidos() throws Exception {
        String body = json(luisToken, post("/api/orders"), order()).andReturn().getResponse().getContentAsString();
        String orderId = JsonPath.read(body, "$.id");

        mockMvc.perform(as(anaToken, delete("/api/team/" + ana.getId()))).andExpect(status().isConflict());
        mockMvc.perform(as(anaToken, delete("/api/team/" + luis.getId()))).andExpect(status().isNoContent());

        // Su token todavía no vence, pero ya no sirve.
        mockMvc.perform(as(luisToken, get("/api/orders/" + orderId))).andExpect(status().isUnauthorized());
        json(null, post("/api/auth/code"), "{\"email\": \"luis@ejemplo.com\"}").andExpect(status().isNotFound());
        mockMvc.perform(as(anaToken, get("/api/team"))).andExpect(jsonPath("$.length()").value(1));
        mockMvc.perform(as(anaToken, get("/api/orders/" + orderId))).andExpect(jsonPath("$.createdBy.name").value("Luis"));

        // Si la dueña lo vuelve a agregar, regresa con su misma cuenta.
        json(anaToken, post("/api/team"), """
                {"name": "Luis Pérez", "email": "luis@ejemplo.com", "role": "staff"}
                """)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(luis.getId().toString()))
                .andExpect(jsonPath("$.name").value("Luis Pérez"));
        mockMvc.perform(as(luisToken, get("/api/orders/" + orderId))).andExpect(status().isOk());
    }

    @Test
    void noSeTocaElEquipoDeOtraPasteleria() throws Exception {
        User bruno = users.findByEmail("bruno@ejemplo.com").orElseThrow();
        mockMvc.perform(as(anaToken, delete("/api/team/" + bruno.getId()))).andExpect(status().isNotFound());
    }
}
