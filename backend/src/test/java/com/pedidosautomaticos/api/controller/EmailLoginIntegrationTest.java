package com.pedidosautomaticos.api.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.icegreen.greenmail.junit5.GreenMailExtension;
import com.icegreen.greenmail.util.ServerSetupTest;
import com.pedidosautomaticos.api.TestcontainersConfiguration;
import com.pedidosautomaticos.api.repository.LoginCodeRepository;
import jakarta.mail.Multipart;
import jakarta.mail.Part;
import jakarta.mail.internet.MimeMessage;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.RegisterExtension;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/**
 * El código sale por correo de verdad, por SMTP, hacia GreenMail: un servidor de correo que vive
 * dentro de la prueba. Así se revisa todo el camino, desde la petición hasta el correo que llega.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@TestPropertySource(properties = {
    "pedidos.mail.enabled=true",
    "pedidos.mail.from=Pedidos <codigos@pedidos.test>",
    "spring.mail.host=127.0.0.1",
    // El puerto de prueba de GreenMail para SMTP.
    "spring.mail.port=3025",
})
class EmailLoginIntegrationTest {

    private static final String SIGNUP = """
            {"name": "Ana", "shopName": "Pastelería Doña Lupe", "email": "Ana@Ejemplo.com"}
            """;

    // Arranca un GreenMail nuevo antes de cada prueba y lo apaga al terminar.
    @RegisterExtension
    static final GreenMailExtension greenMail = new GreenMailExtension(ServerSetupTest.SMTP);

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private LoginCodeRepository codes;

    @Autowired
    private TestcontainersConfiguration.DatabaseCleaner database;

    @BeforeEach
    void resetDatabase() {
        codes.deleteAll();
        database.clean();
    }

    private ResultActions postJson(String url, String body) throws Exception {
        return mockMvc.perform(post(url).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    /** El texto simple del correo, ya decodificado. Viene dentro de varias partes anidadas (texto y HTML). */
    private static String plainText(Part part) throws Exception {
        if (part.isMimeType("text/plain")) {
            return (String) part.getContent();
        }
        if (part.getContent() instanceof Multipart multipart) {
            for (int i = 0; i < multipart.getCount(); i++) {
                String text = plainText(multipart.getBodyPart(i));
                if (text != null) {
                    return text;
                }
            }
        }
        return null;
    }

    @Test
    void elCodigoLlegaPorCorreoYSirveParaEntrar() throws Exception {
        postJson("/api/auth/signup", SIGNUP)
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.sentTo").value("ana@ejemplo.com"))
                // Fuera del perfil dev, el código solo viaja en el correo.
                .andExpect(jsonPath("$.demoCode").doesNotExist());

        MimeMessage[] received = greenMail.getReceivedMessages();
        assertThat(received).hasSize(1);
        MimeMessage email = received[0];
        assertThat(email.getAllRecipients()[0].toString()).isEqualTo("ana@ejemplo.com");
        assertThat(email.getFrom()[0].toString()).contains("codigos@pedidos.test");

        Matcher subject = Pattern.compile("^(\\d{6}) es tu código para entrar$").matcher(email.getSubject());
        assertThat(subject.matches()).isTrue();
        String code = subject.group(1);
        assertThat(plainText(email)).contains("Pastelería Doña Lupe", code);

        postJson("/api/auth/verify", "{\"email\": \"ana@ejemplo.com\", \"code\": \"" + code + "\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty());
    }

    @Test
    void siElCorreoNoSaleRespondeQueNoSePudoYNoGuardaElCodigo() throws Exception {
        greenMail.stop();

        postJson("/api/auth/signup", SIGNUP)
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.detail").value("No pudimos mandar el correo. Intenta otra vez en un momento."));

        // La transacción se deshizo: no quedó un código que nadie recibió, y se puede pedir otro
        // sin esperar los 30 segundos.
        assertThat(codes.findByEmail("ana@ejemplo.com")).isEmpty();
        greenMail.start();
        postJson("/api/auth/signup", SIGNUP).andExpect(status().isAccepted());
        assertThat(greenMail.getReceivedMessages()).hasSize(1);
    }
}
