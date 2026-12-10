package com.pedidosautomaticos.api.dto.order;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Sabor y relleno pueden ir vacíos, igual que en el formulario de la app ("Sin relleno").
 * Lo que no pueden es faltar en el JSON.
 */
public record TierDto(
        @NotNull(message = "Falta el sabor de un piso.") @Size(max = 80) String flavor,
        @NotNull(message = "Falta el relleno de un piso.") @Size(max = 80) String filling) {
}
