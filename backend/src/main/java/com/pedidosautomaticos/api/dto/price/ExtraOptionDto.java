package com.pedidosautomaticos.api.dto.price;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

/** Algo que se agrega al pedido con precio fijo: topper, velas, flores naturales... */
public record ExtraOptionDto(
        @NotNull(message = "Falta un nombre en la lista.")
        @Size(max = 80, message = "Un nombre de la lista es demasiado largo.")
        String name,

        @NotNull(message = "Falta un precio en la lista.")
        BigDecimal price) {
}
