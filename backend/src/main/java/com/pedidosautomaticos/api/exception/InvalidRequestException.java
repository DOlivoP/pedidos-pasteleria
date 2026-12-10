package com.pedidosautomaticos.api.exception;

/**
 * Los datos rompen una regla del negocio que Bean Validation no puede revisar sola, como
 * "el anticipo no puede ser mayor al precio". La API responde 400.
 */
public class InvalidRequestException extends RuntimeException {

    public InvalidRequestException(String message) {
        super(message);
    }
}
