package com.pedidosautomaticos.api.exception;

/**
 * El servidor de correo no aceptó el mensaje: está caído, la contraseña cambió o se pasó del
 * límite diario. La API responde 503, porque el problema no es de la persona y puede intentar
 * otra vez en un momento.
 */
public class EmailNotSentException extends RuntimeException {

    public EmailNotSentException(String message, Throwable cause) {
        super(message, cause);
    }
}
