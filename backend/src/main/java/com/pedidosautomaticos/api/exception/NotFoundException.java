package com.pedidosautomaticos.api.exception;

/** Lo que se busca no existe, o es de otra pastelería. La API responde 404. */
public class NotFoundException extends RuntimeException {

    public NotFoundException(String message) {
        super(message);
    }
}
