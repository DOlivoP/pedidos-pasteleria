package com.pedidosautomaticos.api.dto.order;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public record IndividualDto(
        @Positive(message = "Escribe cuántos individuales son.") int quantity,
        @NotBlank(message = "Falta el sabor de los individuales.") @Size(max = 80) String flavor,
        @NotBlank(message = "Falta el relleno de los individuales.") @Size(max = 80) String filling)
        implements OrderItemDto {
}
