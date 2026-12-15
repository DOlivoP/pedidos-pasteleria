package com.pedidosautomaticos.api.dto.catalog;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

/**
 * Lo que manda la app al crear o cambiar un modelo. Los mensajes son los mismos del modo muestra.
 *
 * @param photoId una foto recién subida con POST /api/photos, o la que ya tenía el modelo
 * @param productId el producto que es el modelo, como "Pastel redondo"
 * @param optionIds las opciones que lleva. Puede dejar grupos sin escoger, como el tamaño.
 */
public record CatalogModelInput(
        @NotBlank(message = "Escribe el nombre del modelo.")
        @Size(max = 120, message = "El nombre del modelo es demasiado largo.")
        String name,

        @Size(max = 2000, message = "La descripción es demasiado larga.")
        String description,

        @NotNull(message = "Agrega una foto del modelo.") UUID photoId,

        @NotNull(message = "Escoge de qué producto es el modelo.") UUID productId,

        @Size(max = 30, message = "El modelo tiene demasiadas opciones.")
        List<@NotNull UUID> optionIds,

        @NotNull(message = "Indica si el modelo se muestra en el link.") Boolean visible) {
}
