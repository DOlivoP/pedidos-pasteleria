package com.pedidosautomaticos.api.exception;

/** No se sabe quién hace la petición. La API responde 401. */
public class UnauthorizedException extends RuntimeException {

    public UnauthorizedException(String message) {
        super(message);
    }
}
