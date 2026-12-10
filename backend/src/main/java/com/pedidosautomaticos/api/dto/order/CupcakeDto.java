package com.pedidosautomaticos.api.dto.order;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

/** Sabor y relleno pueden ir vacíos, igual que en el formulario de la app ("Sin relleno"). */
public record CupcakeDto(
        @Positive(message = "Escribe cuántos cupcakes son.") int quantity,
        @NotNull(message = "Falta el sabor de los cupcakes.") @Size(max = 80) String flavor,
        @NotNull(message = "Falta el relleno de los cupcakes.") @Size(max = 80) String filling)
        implements OrderItemDto {
}
