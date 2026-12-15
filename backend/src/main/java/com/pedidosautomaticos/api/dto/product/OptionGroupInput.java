package com.pedidosautomaticos.api.dto.product;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

/**
 * Un grupo de opciones, como lo manda la app.
 *
 * @param id el del grupo que ya existía, o null si es nuevo
 * @param required si hay que escoger al menos una opción
 * @param multiple si se pueden escoger varias opciones
 * @param setsPrice si la opción escogida es el precio completo de la pieza, como el tamaño
 */
public record OptionGroupInput(
        UUID id,

        @NotBlank(message = "Hay un grupo sin nombre.")
        @Size(max = 60, message = "El nombre de un grupo es demasiado largo.")
        String name,

        boolean required,

        boolean multiple,

        boolean setsPrice,

        @NotEmpty(message = "Cada grupo necesita al menos una opción.")
        @Size(max = 50, message = "Un grupo tiene demasiadas opciones.")
        List<@Valid @NotNull OptionInput> options) {
}
