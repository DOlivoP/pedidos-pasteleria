package com.pedidosautomaticos.api.controller;

import static com.pedidosautomaticos.api.controller.CatalogApiIntegrationTest.JPEG;
import static com.pedidosautomaticos.api.controller.CatalogApiIntegrationTest.as;
import static com.pedidosautomaticos.api.controller.CatalogApiIntegrationTest.file;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.pedidosautomaticos.api.TestcontainersConfiguration;
import com.pedidosautomaticos.api.model.Shop;
import com.pedidosautomaticos.api.model.Role;
import com.pedidosautomaticos.api.model.User;
import com.pedidosautomaticos.api.repository.PhotoRepository;
import com.pedidosautomaticos.api.repository.ShopRepository;
import com.pedidosautomaticos.api.repository.UserRepository;
import com.pedidosautomaticos.api.security.TokenService;
import java.time.Instant;
import java.time.ZoneId;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** La marca de la pastelería: nombre, link, color y logo. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class ShopBrandApiIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private TokenService tokens;

    @Autowired
    private UserRepository users;

    @Autowired
    private ShopRepository shops;

    @Autowired
    private PhotoRepository photos;

    @Autowired
    private TestcontainersConfiguration.DatabaseCleaner database;

    private String anaToken;
    private String brunoToken;
    private Shop mine;

    @BeforeEach
    void resetDatabase() {
        database.clean();
        ZoneId zone = ZoneId.of("America/Mexico_City");
        mine = shops.save(new Shop("Pastelería Doña Lupe", "dona-lupe", zone));
        anaToken = tokens.issue(users.save(new User(mine, "Ana", "ana@ejemplo.com", Role.OWNER)));
        Shop other = shops.save(new Shop("Otra pastelería", "otra", zone));
        brunoToken = tokens.issue(users.save(new User(other, "Bruno", "bruno@ejemplo.com", Role.OWNER)));
    }

    private String upload() throws Exception {
        String body = mockMvc.perform(as(anaToken, multipart("/api/photos").file(file(JPEG))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.id");
    }

    private ResultActions saveBrand(String name, String slug, String palette, String logo) throws Exception {
        String logoJson = logo == null ? "null" : "\"" + logo + "\"";
        return mockMvc.perform(as(anaToken, put("/api/shop/brand")).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"name": "%s", "slug": "%s", "palette": "%s", "logoPhotoId": %s}
                        """.formatted(name, slug, palette, logoJson)));
    }

    @Test
    void unaPasteleriaNuevaTieneLaPaletaPorDefectoYSinLogo() throws Exception {
        mockMvc.perform(as(anaToken, get("/api/shop")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.palette").value("fresa"))
                .andExpect(jsonPath("$.logoPhotoId").doesNotExist());
    }

    @Test
    void laDuenaTerminaLaConfiguracionInicialUnaSolaVez() throws Exception {
        mockMvc.perform(as(anaToken, get("/api/shop"))).andExpect(jsonPath("$.setupCompleted").value(false));

        // Alguien del equipo no puede darla por terminada.
        String luisToken = tokens.issue(users.save(new User(mine, "Luis", "luis@ejemplo.com", Role.STAFF)));
        mockMvc.perform(as(luisToken, post("/api/shop/setup-complete"))).andExpect(status().isForbidden());

        mockMvc.perform(as(anaToken, post("/api/shop/setup-complete")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.setupCompleted").value(true));
        Instant first = shops.findById(mine.getId()).orElseThrow().getSetupCompletedAt();

        // Repetirla, por ejemplo si se perdió la respuesta, no cambia la fecha.
        mockMvc.perform(as(anaToken, post("/api/shop/setup-complete"))).andExpect(status().isOk());
        assertThat(shops.findById(mine.getId()).orElseThrow().getSetupCompletedAt()).isEqualTo(first);

        // Es de cada pastelería: la de Bruno sigue sin configurar.
        mockMvc.perform(as(brunoToken, get("/api/shop"))).andExpect(jsonPath("$.setupCompleted").value(false));
    }

    @Test
    void guardaLaMarcaYElLinkPublicoLaMuestra() throws Exception {
        String logo = upload();

        saveBrand("Dulce Lupe", "dulce-lupe", "mora", logo)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Dulce Lupe"))
                .andExpect(jsonPath("$.slug").value("dulce-lupe"))
                .andExpect(jsonPath("$.palette").value("mora"))
                .andExpect(jsonPath("$.logoPhotoId").value(logo));

        // El link viejo deja de funcionar y el nuevo trae la marca.
        mockMvc.perform(get("/api/public/shops/dona-lupe")).andExpect(status().isNotFound());
        mockMvc.perform(get("/api/public/shops/dulce-lupe"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Dulce Lupe"))
                .andExpect(jsonPath("$.palette").value("mora"))
                .andExpect(jsonPath("$.logoPhotoId").value(logo));

        // El logo sale en el link, así que se ve sin sesión.
        mockMvc.perform(get("/api/photos/" + logo)).andExpect(status().isOk());
    }

    @Test
    void rechazaUnaPaletaQueNoExiste() throws Exception {
        saveBrand("Doña Lupe", "dona-lupe", "rosa", null)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(containsString("la paleta")));
        // Un color como los de antes tampoco sirve: ahora solo se guarda el nombre de la paleta.
        saveBrand("Doña Lupe", "dona-lupe", "#0f766e", null).andExpect(status().isBadRequest());
    }

    @Test
    void rechazaUnSlugConFormatoInvalidoOYaUsado() throws Exception {
        saveBrand("Doña Lupe", "Doña Lupe", "fresa", null).andExpect(status().isBadRequest());
        saveBrand("Doña Lupe", "otra", "fresa", null)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("Otra pastelería ya usa ese link. Prueba con otro."));
        // Guardar sin cambiar el slug no choca consigo mismo.
        saveBrand("Doña Lupe", "dona-lupe", "fresa", null).andExpect(status().isOk());
    }

    @Test
    void cambiarElLogoBorraElAnteriorYQuitarloTambien() throws Exception {
        String first = upload();
        saveBrand("Doña Lupe", "dona-lupe", "fresa", first).andExpect(status().isOk());
        String second = upload();
        saveBrand("Doña Lupe", "dona-lupe", "fresa", second).andExpect(status().isOk());

        assertThat(photos.existsById(UUID.fromString(first))).isFalse();
        assertThat(photos.findById(UUID.fromString(second)).orElseThrow().isAttached()).isTrue();

        saveBrand("Doña Lupe", "dona-lupe", "fresa", null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.logoPhotoId").doesNotExist());
        assertThat(photos.existsById(UUID.fromString(second))).isFalse();
    }

    @Test
    void noSePuedeUsarDeLogoUnaFotoDeOtraPasteleria() throws Exception {
        String body = mockMvc.perform(as(brunoToken, multipart("/api/photos").file(file(JPEG))))
                .andReturn().getResponse().getContentAsString();
        String brunoPhoto = JsonPath.read(body, "$.id");

        saveBrand("Doña Lupe", "dona-lupe", "fresa", brunoPhoto).andExpect(status().isBadRequest());
    }

    @Test
    void sinSesionNoSePuedeCambiarLaMarca() throws Exception {
        mockMvc.perform(put("/api/shop/brand").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
    }
}
