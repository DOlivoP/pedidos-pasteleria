package com.pedidosautomaticos.api.dto.auth;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;

/**
 * Lo que regresa la API después de mandar un código.
 *
 * @param sentTo el correo al que se mandó
 * @param expiresAt hasta cuándo sirve el código
 * @param resendAt desde cuándo se puede pedir otro
 * @param demoCode el código mismo, solo en desarrollo. En cualquier otro caso no aparece en el JSON.
 */
public record CodeChallengeResponse(
        String sentTo,
        Instant expiresAt,
        Instant resendAt,
        @JsonInclude(JsonInclude.Include.NON_NULL) String demoCode) {
}
