package com.pedidosautomaticos.api.exception;

/** Alguien más cambió el dato mientras tanto. La API responde 409. */
public class ConflictException extends RuntimeException {

    public ConflictException(String message) {
        super(message);
    }
}
