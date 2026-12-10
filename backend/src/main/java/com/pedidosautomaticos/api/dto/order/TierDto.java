package com.pedidosautomaticos.api.dto.order;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record TierDto(
        @NotBlank(message = "Falta el sabor de un piso.") @Size(max = 80) String flavor,
        @NotBlank(message = "Falta el relleno de un piso.") @Size(max = 80) String filling) {
}
