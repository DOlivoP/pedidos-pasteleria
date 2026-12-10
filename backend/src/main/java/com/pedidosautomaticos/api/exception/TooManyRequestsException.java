package com.pedidosautomaticos.api.exception;

/** La persona pidió algo demasiadas veces seguidas. La API responde 429. */
public class TooManyRequestsException extends RuntimeException {

    public TooManyRequestsException(String message) {
        super(message);
    }
}
