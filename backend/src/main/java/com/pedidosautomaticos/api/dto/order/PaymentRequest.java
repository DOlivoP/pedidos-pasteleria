package com.pedidosautomaticos.api.dto.order;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.math.BigDecimal;

public record PaymentRequest(
        @NotNull(message = "Escribe cuánto pagaron.")
        @Positive(message = "Escribe cuánto pagaron.")
        @Digits(integer = 8, fraction = 2, message = "Revisa la cantidad.")
        BigDecimal amount) {
}
