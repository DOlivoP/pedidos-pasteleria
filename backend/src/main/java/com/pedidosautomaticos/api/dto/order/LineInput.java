package com.pedidosautomaticos.api.dto.order;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

/**
 * Un renglón nuevo: qué producto, cuántas piezas y qué opciones. El nombre y los precios no
 * vienen: el servidor los toma del producto, así nadie puede mandar un precio inventado.
 */
public record LineInput(
        @NotNull(message = "Falta el producto de un renglón.")
        UUID productId,

        @NotNull(message = "Falta la cantidad de un renglón.")
        @Positive(message = "La cantidad debe ser mayor a cero.")
        @Max(value = 999, message = "La cantidad es demasiado grande.")
        Integer quantity,

        @Size(max = 30, message = "Un renglón tiene demasiadas opciones.")
        List<@NotNull UUID> optionIds) {
}
