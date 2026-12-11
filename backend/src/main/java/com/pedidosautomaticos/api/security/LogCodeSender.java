package com.pedidosautomaticos.api.security;

import com.pedidosautomaticos.api.model.EmailAddress;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Escribe el código en el log del servidor en lugar de mandarlo. Sirve para desarrollar sin
 * una cuenta de correo.
 *
 * TODO backend: antes de publicar la app, reemplazar por un CodeSender que mande correos (con
 * un SMTP gratuito) y quitar este. Con él, el código solo lo ve quien lee el log.
 */
@Component
public class LogCodeSender implements CodeSender {

    private static final Logger log = LoggerFactory.getLogger(LogCodeSender.class);

    @Override
    public void send(EmailAddress to, String code) {
        log.info("Código para entrar de {}: {}", to, code);
    }
}
