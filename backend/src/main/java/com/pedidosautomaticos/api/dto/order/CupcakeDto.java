package com.pedidosautomaticos.api.dto.order;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public record CupcakeDto(
        @Positive(message = "Escribe cuántos cupcakes son.") int quantity,
        @NotBlank(message = "Falta el sabor de los cupcakes.") @Size(max = 80) String flavor,
        @NotBlank(message = "Falta el relleno de los cupcakes.") @Size(max = 80) String filling)
        implements OrderItemDto {
}
