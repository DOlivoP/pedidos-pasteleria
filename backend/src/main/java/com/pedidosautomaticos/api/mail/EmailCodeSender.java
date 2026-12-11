package com.pedidosautomaticos.api.mail;

import com.pedidosautomaticos.api.exception.EmailNotSentException;
import com.pedidosautomaticos.api.model.EmailAddress;
import com.pedidosautomaticos.api.security.CodeSender;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;

/**
 * Manda el código por correo con SMTP. JavaMailSender lo crea Spring a partir de las líneas
 * spring.mail.* (servidor, puerto, usuario, contraseña), así que cambiar de proveedor es
 * cambiar el .env, no este código.
 *
 * Solo existe con pedidos.mail.enabled=true. Si no, Spring usa LogCodeSender.
 */
@Component
@ConditionalOnProperty(name = "pedidos.mail.enabled", havingValue = "true")
public class EmailCodeSender implements CodeSender {

    private static final Logger log = LoggerFactory.getLogger(EmailCodeSender.class);

    static final String NOT_SENT = "No pudimos mandar el correo. Intenta otra vez en un momento.";

    private final JavaMailSender mailSender;
    private final CodeMailProperties properties;

    public EmailCodeSender(JavaMailSender mailSender, CodeMailProperties properties) {
        this.mailSender = mailSender;
        this.properties = properties;
    }

    @Override
    public void send(EmailAddress to, String code, String shopName, Duration validFor) {
        CodeEmail email = CodeEmail.of(code, shopName, validFor.toMinutes());
        try {
            MimeMessage message = mailSender.createMimeMessage();
            // true: el mensaje lleva varias partes (texto y HTML). UTF-8 para los acentos.
            MimeMessageHelper helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            helper.setFrom(properties.from());
            helper.setTo(to.value());
            helper.setSubject(email.subject());
            helper.setText(email.text(), email.html());
            mailSender.send(message);
        } catch (MailException | MessagingException e) {
            // El código nunca va en el log: quien lo lea podría entrar a la cuenta.
            log.error("No se pudo mandar el código a {}", to, e);
            throw new EmailNotSentException(NOT_SENT, e);
        }
    }
}
