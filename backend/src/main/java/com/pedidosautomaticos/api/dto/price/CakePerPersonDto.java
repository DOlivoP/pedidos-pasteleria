package com.pedidosautomaticos.api.dto.price;

import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;

/** Precio por persona de un pastel de un piso, según su forma. */
public record CakePerPersonDto(
        @NotNull(message = "Falta el precio por persona.") BigDecimal round,
        @NotNull(message = "Falta el precio por persona.") BigDecimal sheet) {
}
