package com.pedidosautomaticos.api.exception;

/** El archivo que llegó pesa más de lo permitido. La API responde 413. */
public class PayloadTooLargeException extends RuntimeException {

    public PayloadTooLargeException(String message) {
        super(message);
    }
}
