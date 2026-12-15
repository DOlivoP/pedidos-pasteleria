package com.pedidosautomaticos.api.controller;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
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
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder;

/** El catálogo y sus fotos de punta a punta, contra PostgreSQL y SeaweedFS en Docker. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class CatalogApiIntegrationTest {

    /** Basta con que empiece como un JPEG: el servidor revisa los primeros bytes. */
    static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 0x10, 'J', 'F', 'I', 'F'};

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
        anaToken = tokens.issue(users.save(new User(mine, "Ana", "ana@ejemplo.com", Role.OWNER)));
        products = TestProducts.create(productRepository, mine.getId());
        Shop other = shops.save(new Shop("Otra pastelería", "otra", zone));
        brunoToken = tokens.issue(users.save(new User(other, "Bruno", "bruno@ejemplo.com", Role.OWNER)));
    }

    /** Agrega el JWT. Es genérico para que sirva igual con peticiones normales y con archivos (multipart). */
    static <B extends AbstractMockHttpServletRequestBuilder<B>> B as(String token, B request) {
        return request.header(HttpHeaders.AUTHORIZATION, "Bearer " + token);
    }

    static MockMultipartFile file(byte[] content) {
        return new MockMultipartFile("file", "foto.jpg", "image/jpeg", content);
    }

    private String upload(String token) throws Exception {
        String body = mockMvc.perform(as(token, multipart("/api/photos").file(file(JPEG))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.id");
    }

    /** Un pastel redondo de 20 personas, de vainilla y con velas. */
    private String model(String name, String photoId, boolean visible) {
        return """
                {
                  "name": "%s",
                  "description": "Dos pisos con flores",
                  "photoId": "%s",
                  "productId": "%s",
                  "optionIds": ["%s", "%s", "%s"],
                  "visible": %s
                }
                """.formatted(name, photoId, products.cake().getId(),
                products.option("Velas"), products.option("20 personas"), products.option("Vainilla"), visible);
    }

    private String create(String name, boolean visible) throws Exception {
        String body = mockMvc.perform(as(anaToken, post("/api/catalog")).contentType(MediaType.APPLICATION_JSON)
                        .content(model(name, upload(anaToken), visible)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.id");
    }

    private String photoOf(String modelId) throws Exception {
        String body = mockMvc.perform(as(anaToken, get("/api/catalog"))).andReturn().getResponse().getContentAsString();
        return JsonPath.<java.util.List<String>>read(body, "$[?(@.id == '" + modelId + "')].photoId").getFirst();
    }

    @Test
    void subeUnaFotoYSoloLaVeSuPasteleria() throws Exception {
        String photo = upload(anaToken);

        mockMvc.perform(as(anaToken, get("/api/photos/" + photo)))
                .andExpect(status().isOk())
                .andExpect(content().contentType("image/jpeg"))
                .andExpect(content().bytes(JPEG))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "max-age=86400, private"));
        // Sin sesión: 401. De otra pastelería: 404, como si no existiera.
        mockMvc.perform(get("/api/photos/" + photo)).andExpect(status().isUnauthorized());
        mockMvc.perform(as(brunoToken, get("/api/photos/" + photo))).andExpect(status().isNotFound());
    }

    @Test
    void rechazaArchivosQueNoSonFotosOPesanDeMas() throws Exception {
        byte[] html = "<html>hola</html>".getBytes(java.nio.charset.StandardCharsets.UTF_8);
        mockMvc.perform(as(anaToken, multipart("/api/photos").file(file(html))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("El archivo no es una foto JPEG, PNG o WebP."));

        byte[] huge = new byte[2 * 1024 * 1024 + 1];
        System.arraycopy(JPEG, 0, huge, 0, JPEG.length);
        mockMvc.perform(as(anaToken, multipart("/api/photos").file(file(huge))))
                .andExpect(status().isPayloadTooLarge())
                .andExpect(jsonPath("$.detail").value("La foto pesa demasiado. Prueba con otra."));

        mockMvc.perform(multipart("/api/photos").file(file(JPEG))).andExpect(status().isUnauthorized());
    }

    @Test
    void lasFotosDeModelosVisiblesSonPublicas() throws Exception {
        String visible = create("Pastel de flores", true);
        String hidden = create("Pastel secreto", false);

        mockMvc.perform(get("/api/photos/" + photoOf(visible))).andExpect(status().isOk());
        mockMvc.perform(get("/api/photos/" + photoOf(hidden))).andExpect(status().isUnauthorized());

        // El link solo muestra el visible, con su foto.
        mockMvc.perform(get("/api/public/shops/dona-lupe"))
                .andExpect(jsonPath("$.catalog.length()").value(1))
                .andExpect(jsonPath("$.catalog[0].name").value("Pastel de flores"))
                .andExpect(jsonPath("$.catalog[0].productId").value(products.cake().getId().toString()))
                // Las opciones se guardan en el orden de los grupos del producto, no en el que llegaron.
                .andExpect(jsonPath("$.catalog[0].optionIds[0]").value(products.option("20 personas").toString()))
                .andExpect(jsonPath("$.catalog[0].optionIds[2]").value(products.option("Velas").toString()));
    }

    @Test
    void alCambiarLaFotoDeUnModeloBorraLaAnterior() throws Exception {
        String id = create("Pastel de flores", true);
        String before = photoOf(id);
        String after = upload(anaToken);

        mockMvc.perform(as(anaToken, put("/api/catalog/" + id)).contentType(MediaType.APPLICATION_JSON)
                        .content(model("Pastel de flores lila", after, true)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Pastel de flores lila"))
                .andExpect(jsonPath("$.photoId").value(after));

        mockMvc.perform(as(anaToken, get("/api/photos/" + before))).andExpect(status().isNotFound());
        mockMvc.perform(as(anaToken, get("/api/photos/" + after))).andExpect(status().isOk());
    }

    @Test
    void noDejaUsarLaFotoDeOtroModeloNiDeOtraPasteleria() throws Exception {
        String id = create("Pastel de flores", true);
        String brunoPhoto = upload(brunoToken);

        mockMvc.perform(as(anaToken, post("/api/catalog")).contentType(MediaType.APPLICATION_JSON)
                        .content(model("Copia", photoOf(id), true)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("La foto ya no está disponible. Súbela otra vez."));
        mockMvc.perform(as(anaToken, post("/api/catalog")).contentType(MediaType.APPLICATION_JSON)
                        .content(model("Ajena", brunoPhoto, true)))
                .andExpect(status().isBadRequest());
        // Una foto en uso tampoco se puede borrar suelta; para eso se borra el modelo.
        mockMvc.perform(as(anaToken, delete("/api/photos/" + photoOf(id)))).andExpect(status().isConflict());
    }

    @Test
    void subeYBajaModelosYLosBorraConSuFoto() throws Exception {
        String first = create("Primero", true);
        String second = create("Segundo", true);
        String third = create("Tercero", false);

        mockMvc.perform(as(anaToken, post("/api/catalog/" + third + "/move")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"direction\": -1}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].name").value(org.hamcrest.Matchers.contains("Primero", "Tercero", "Segundo")));
        // En la orilla no hace nada.
        mockMvc.perform(as(anaToken, post("/api/catalog/" + first + "/move")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"direction\": -1}"))
                .andExpect(jsonPath("$[0].name").value("Primero"));
        mockMvc.perform(as(anaToken, get("/api/catalog")))
                .andExpect(jsonPath("$[*].name").value(org.hamcrest.Matchers.contains("Primero", "Tercero", "Segundo")));

        String photo = photoOf(second);
        mockMvc.perform(as(anaToken, delete("/api/catalog/" + second))).andExpect(status().isNoContent());
        mockMvc.perform(as(anaToken, get("/api/photos/" + photo))).andExpect(status().isNotFound());
        mockMvc.perform(as(anaToken, get("/api/catalog"))).andExpect(jsonPath("$.length()").value(2));
        // Otra pastelería no lo encuentra.
        mockMvc.perform(as(brunoToken, delete("/api/catalog/" + first))).andExpect(status().isNotFound());
    }

    @Test
    void validaElModeloConLosMensajesDeLaApp() throws Exception {
        String photo = upload(anaToken);
        mockMvc.perform(as(anaToken, post("/api/catalog")).contentType(MediaType.APPLICATION_JSON)
                        .content(model(" ", photo, true)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Escribe el nombre del modelo."));
        mockMvc.perform(as(anaToken, post("/api/catalog")).contentType(MediaType.APPLICATION_JSON)
                        .content(model("Sin producto", photo, true).replaceAll("\"productId\": \"[^\"]*\",", "")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Escoge de qué producto es el modelo."));
        // Un modelo puede dejar el tamaño sin escoger, pero no escoger dos.
        String twoSizes = model("Dos tamaños", photo, true)
                .replace(products.option("Velas").toString(), products.option("10 personas").toString());
        mockMvc.perform(as(anaToken, post("/api/catalog")).contentType(MediaType.APPLICATION_JSON).content(twoSizes))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("En Pastel redondo solo se escoge una opción de Tamaño."));
    }
}
