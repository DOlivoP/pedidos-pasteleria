package com.pedidosautomaticos.api.dto.product;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/**
 * Lo que manda la app al crear o cambiar un producto. Siempre viene completo, con todos sus
 * grupos y opciones; los que no vienen se borran.
 *
 * @param basePrice el precio de una pieza cuando ningún grupo define el precio
 * @param photoId una foto recién subida con POST /api/photos, la que ya tenía, o null
 * @param visible si sale en el link para clientes
 */
public record ProductInput(
        @NotBlank(message = "Escribe el nombre del producto.")
        @Size(max = 80, message = "El nombre del producto es demasiado largo.")
        String name,

        @Size(max = 40, message = "La categoría es demasiado larga.")
        String category,

        @Size(max = 2000, message = "La descripción es demasiado larga.")
        String description,

        UUID photoId,

        @NotNull(message = "Falta el precio del producto.")
        @PositiveOrZero(message = "Los precios no pueden ser negativos.")
        @Digits(integer = 8, fraction = 0, message = "Los precios deben ser pesos enteros.")
        BigDecimal basePrice,

        @NotNull(message = "Indica si el producto se muestra en el link.")
        Boolean visible,

        @NotNull(message = "Faltan los grupos de opciones.")
        @Size(max = 15, message = "El producto tiene demasiados grupos de opciones.")
        List<@Valid @NotNull OptionGroupInput> groups) {
}
