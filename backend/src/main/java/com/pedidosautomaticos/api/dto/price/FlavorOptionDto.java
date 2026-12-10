package com.pedidosautomaticos.api.dto.price;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

/** Un sabor o relleno, con lo que cuesta de más por porción. */
public record FlavorOptionDto(
        @NotNull(message = "Falta un nombre en la lista.")
        @Size(max = 80, message = "Un nombre de la lista es demasiado largo.")
        String name,

        @NotNull(message = "Falta un precio en la lista.")
        BigDecimal extraPerPortion) {
}
