package com.pedidosautomaticos.api.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.pedidosautomaticos.api.TestcontainersConfiguration;
import com.pedidosautomaticos.api.model.EmailAddress;
import com.pedidosautomaticos.api.repository.LoginCodeRepository;
import com.pedidosautomaticos.api.repository.ShopRepository;
import com.pedidosautomaticos.api.repository.UserRepository;
import com.pedidosautomaticos.api.security.CodeSender;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/**
 * El inicio de sesión de punta a punta, con Spring Security, la base en Docker y las
 * transacciones de verdad. El único falso es CodeSender, para leer el código que "se mandó".
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class AuthApiIntegrationTest {

    private static final String SIGNUP = """
            {"name": "Ana", "shopName": "Pastelería Doña Lupe", "email": "ana@ejemplo.com"}
            """;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private LoginCodeRepository codes;

    @Autowired
    private UserRepository users;

    @Autowired
    private ShopRepository shops;

    @MockitoBean
    private CodeSender codeSender;

    @Autowired
    private TestcontainersConfiguration.DatabaseCleaner database;

    @BeforeEach
    void resetDatabase() {
        codes.deleteAll();
        database.clean();
    }

    /** El último código que la API "mandó". */
    private String lastSentCode() {
        ArgumentCaptor<String> code = ArgumentCaptor.forClass(String.class);
        verify(codeSender, atLeastOnce()).send(any(EmailAddress.class), code.capture(), anyString(), any());
        return code.getValue();
    }

    private String verifyBody(String code) {
        return "{\"email\": \"ana@ejemplo.com\", \"code\": \"" + code + "\"}";
    }

    @Test
    void creaLaCuentaEntraYUsaElTokenEnLosPedidos() throws Exception {
        mockMvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON).content(SIGNUP))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.sentTo").value("ana@ejemplo.com"))
                // Las pruebas no usan el perfil dev: el código no viene en la respuesta.
                .andExpect(jsonPath("$.demoCode").doesNotExist());

        // Hasta confirmar el código, la cuenta no existe.
        assertThat(users.findByEmail("ana@ejemplo.com")).isEmpty();

        String session = mockMvc.perform(post("/api/auth/verify").contentType(MediaType.APPLICATION_JSON).content(verifyBody(lastSentCode())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.name").value("Ana"))
                .andReturn().getResponse().getContentAsString();
        String token = JsonPath.read(session, "$.token");

        assertThat(shops.findBySlug("pasteleria-dona-lupe")).isPresent();
        assertThat(codes.count()).isZero();

        mockMvc.perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Ana"));

        mockMvc.perform(get("/api/orders").param("from", "2026-12-01T00:00:00Z").param("to", "2026-12-31T00:00:00Z")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void elIntentoFallidoSeGuardaAunqueLaRespuestaSeaError() throws Exception {
        mockMvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON).content(SIGNUP))
                .andExpect(status().isAccepted());
        String wrong = lastSentCode().equals("000000") ? "111111" : "000000";

        mockMvc.perform(post("/api/auth/verify").contentType(MediaType.APPLICATION_JSON).content(verifyBody(wrong)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Ese código no es. Revisa los 6 números."));

        // Sin noRollbackFor, la transacción se desharía y aquí seguiría en 0.
        assertThat(codes.findByEmail("ana@ejemplo.com").orElseThrow().getAttempts()).isEqualTo(1);
    }

    @Test
    void sinTokenOConUnTokenFalsoResponde401() throws Exception {
        mockMvc.perform(get("/api/orders/00000000-0000-0000-0000-000000000000"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.detail").value("Tu sesión terminó. Entra de nuevo."));

        mockMvc.perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION, "Bearer esto.no.sirve"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.detail").value("Tu sesión terminó. Entra de nuevo."));
    }

    @Test
    void validaLosDatosDelRegistroEnEspanol() throws Exception {
        mockMvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\": \"Ana\", \"shopName\": \"\", \"email\": \"ana@ejemplo.com\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.shopName").value("Escribe el nombre de tu pastelería."));
    }

    /** Crea la cuenta de Ana con código, sin contraseña. */
    private void createAccount() throws Exception {
        mockMvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON).content(SIGNUP))
                .andExpect(status().isAccepted());
        mockMvc.perform(post("/api/auth/verify").contentType(MediaType.APPLICATION_JSON).content(verifyBody(lastSentCode())))
                .andExpect(status().isOk());
    }

    /** Pide un código para la cuenta que ya existe y regresa el que "se mandó". */
    private String requestCode() throws Exception {
        mockMvc.perform(post("/api/auth/code").contentType(MediaType.APPLICATION_JSON).content("{\"email\": \"ana@ejemplo.com\"}"))
                .andExpect(status().isAccepted());
        return lastSentCode();
    }

    private static String passwordBody(String code, String password) {
        return "{\"email\": \"ana@ejemplo.com\", \"code\": \"" + code + "\", \"password\": \"" + password + "\"}";
    }

    private static String loginBody(String email, String password) {
        return "{\"email\": \"" + email + "\", \"password\": \"" + password + "\"}";
    }

    @Test
    void creaLaCuentaConContrasenaUsandoElCodigoDelRegistro() throws Exception {
        mockMvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON).content(SIGNUP))
                .andExpect(status().isAccepted());
        assertThat(users.count()).isZero();

        // Es lo que hace la app al crear la cuenta: el código del registro va con la contraseña.
        mockMvc.perform(post("/api/auth/password").contentType(MediaType.APPLICATION_JSON)
                        .content(passwordBody(lastSentCode(), "tres leches 2026")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.name").value("Ana"))
                .andExpect(jsonPath("$.user.role").value("owner"))
                .andExpect(jsonPath("$.user.hasPassword").value(true));
        assertThat(shops.findAll()).extracting("name").containsExactly("Pastelería Doña Lupe");

        mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(loginBody("ana@ejemplo.com", "tres leches 2026")))
                .andExpect(status().isOk());
    }

    @Test
    void siLaContrasenaDelRegistroNoSirveNoSeCreaLaCuenta() throws Exception {
        mockMvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON).content(SIGNUP))
                .andExpect(status().isAccepted());
        String code = lastSentCode();

        mockMvc.perform(post("/api/auth/password").contentType(MediaType.APPLICATION_JSON).content(passwordBody(code, "corta")))
                .andExpect(status().isBadRequest());
        assertThat(users.count()).isZero();
        assertThat(shops.count()).isZero();

        // El código sigue sirviendo para intentar con otra.
        mockMvc.perform(post("/api/auth/password").contentType(MediaType.APPLICATION_JSON).content(passwordBody(code, "una más larga")))
                .andExpect(status().isOk());
        assertThat(users.count()).isOne();
    }

    @Test
    void creaLaContrasenaConUnCodigoYDespuesEntraConElla() throws Exception {
        createAccount();

        String session = mockMvc.perform(post("/api/auth/password").contentType(MediaType.APPLICATION_JSON)
                        .content(passwordBody(requestCode(), "tres leches 2026")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.hasPassword").value(true))
                .andReturn().getResponse().getContentAsString();
        assertThat(codes.count()).isZero();

        // Se guarda el hash de BCrypt, nunca la contraseña.
        String hash = users.findByEmail("ana@ejemplo.com").orElseThrow().getPasswordHash();
        assertThat(hash).startsWith("$2a$").doesNotContain("tres leches");

        mockMvc.perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + JsonPath.read(session, "$.token")))
                .andExpect(jsonPath("$.hasPassword").value(true))
                .andExpect(jsonPath("$.email").value("ana@ejemplo.com"));

        // El correo se escribe como sea: se normaliza igual que al pedir un código.
        mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(loginBody(" Ana@Ejemplo.com ", "tres leches 2026")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.name").value("Ana"))
                .andExpect(jsonPath("$.token").isNotEmpty());

        mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(loginBody("ana@ejemplo.com", "tres leches 2025")))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.detail").value("Correo o contraseña incorrectos."));
    }

    @Test
    void daElMismoErrorSiElCorreoNoExisteONoTieneContrasena() throws Exception {
        mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(loginBody("nadie@ejemplo.com", "una contraseña")))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.detail").value("Correo o contraseña incorrectos."));

        // Ana existe, pero entra solo con código.
        createAccount();
        mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(loginBody("ana@ejemplo.com", "una contraseña")))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.detail").value("Correo o contraseña incorrectos."));
    }

    @Test
    void laContrasenaVaDe8CaracteresA72BytesYElCodigoNoSeGastaSiNoSirve() throws Exception {
        createAccount();
        String code = requestCode();

        mockMvc.perform(post("/api/auth/password").contentType(MediaType.APPLICATION_JSON).content(passwordBody(code, "pastel")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Usa al menos 8 caracteres."));

        // 37 letras ñ: son 37 caracteres, pero 74 bytes en UTF-8.
        mockMvc.perform(post("/api/auth/password").contentType(MediaType.APPLICATION_JSON).content(passwordBody(code, "ñ".repeat(37))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Esa contraseña es demasiado larga. Usa una más corta."));

        // El mismo código sigue sirviendo con una contraseña válida.
        mockMvc.perform(post("/api/auth/password").contentType(MediaType.APPLICATION_JSON).content(passwordBody(code, "ñ".repeat(36))))
                .andExpect(status().isOk());
    }

    @Test
    void sinElCodigoCorrectoNoCambiaLaContrasena() throws Exception {
        createAccount();
        String wrong = requestCode().equals("000000") ? "111111" : "000000";

        mockMvc.perform(post("/api/auth/password").contentType(MediaType.APPLICATION_JSON).content(passwordBody(wrong, "tres leches 2026")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Ese código no es. Revisa los 6 números."));

        assertThat(users.findByEmail("ana@ejemplo.com").orElseThrow().hasPassword()).isFalse();
    }
}
