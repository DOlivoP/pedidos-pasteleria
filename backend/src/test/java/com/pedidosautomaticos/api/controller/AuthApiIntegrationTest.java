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
}
