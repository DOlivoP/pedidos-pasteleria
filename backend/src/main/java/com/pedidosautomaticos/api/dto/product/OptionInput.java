package com.pedidosautomaticos.api.dto.product;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.UUID;

/**
 * Una opción de un grupo, como la manda la app.
 *
 * @param id el de la opción que ya existía, o null si es nueva
 * @param price el precio completo de la pieza si el grupo define el precio; si no, lo que suma
 */
public record OptionInput(
        UUID id,

        @NotBlank(message = "Hay una opción sin nombre.")
        @Size(max = 80, message = "El nombre de una opción es demasiado largo.")
        String name,

        @NotNull(message = "Falta el precio de una opción.")
        @PositiveOrZero(message = "Los precios no pueden ser negativos.")
        @Digits(integer = 8, fraction = 0, message = "Los precios deben ser pesos enteros.")
        BigDecimal price) {
}
