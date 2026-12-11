package com.pedidosautomaticos.api.security;

import com.pedidosautomaticos.api.model.EmailAddress;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * Escribe el código en el log del servidor en lugar de mandarlo. Es la que usan las pruebas y
 * cualquier arranque sin pedidos.mail.enabled=true. Nunca debe quedar activa en producción:
 * ahí nadie recibiría su código, y quien lea el log podría entrar a cualquier cuenta.
 */
@Component
@ConditionalOnProperty(name = "pedidos.mail.enabled", havingValue = "false", matchIfMissing = true)
public class LogCodeSender implements CodeSender {

    private static final Logger log = LoggerFactory.getLogger(LogCodeSender.class);

    @Override
    public void send(EmailAddress to, String code, String shopName, Duration validFor) {
        log.info("Código para entrar de {} a {}: {}", to, shopName, code);
    }
}
