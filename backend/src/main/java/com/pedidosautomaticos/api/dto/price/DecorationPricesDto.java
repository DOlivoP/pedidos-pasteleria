package com.pedidosautomaticos.api.dto.price;

import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;

/** Cargo fijo por cada nivel de decoración. */
public record DecorationPricesDto(
        @NotNull(message = "Falta el precio de la decoración.") BigDecimal simple,
        @NotNull(message = "Falta el precio de la decoración.") BigDecimal medium,
        @NotNull(message = "Falta el precio de la decoración.") BigDecimal elaborate) {
}
