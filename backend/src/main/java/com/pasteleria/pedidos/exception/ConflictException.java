package com.pasteleria.pedidos.exception;

/** Alguien más cambió el dato mientras tanto. La API responde 409. */
public class ConflictException extends RuntimeException {

    public ConflictException(String message) {
        super(message);
    }
}
