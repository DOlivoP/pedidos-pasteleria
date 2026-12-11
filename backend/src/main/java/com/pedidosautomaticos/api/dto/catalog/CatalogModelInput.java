package com.pedidosautomaticos.api.dto.catalog;

import com.pedidosautomaticos.api.dto.order.OrderItemDto;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

/**
 * Lo que manda la app al crear o cambiar un modelo. Los mensajes son los mismos del modo muestra.
 *
 * @param photoId una foto recién subida con POST /api/photos, o la que ya tenía el modelo
 */
public record CatalogModelInput(
        @NotBlank(message = "Escribe el nombre del modelo.")
        @Size(max = 120, message = "El nombre del modelo es demasiado largo.")
        String name,

        @Size(max = 2000, message = "La descripción es demasiado larga.")
        String description,

        @NotNull(message = "Agrega una foto del modelo.") UUID photoId,

        @NotNull(message = "El modelo necesita al menos un producto.")
        @Size(min = 1, message = "El modelo necesita al menos un producto.")
        @Size(max = 20, message = "El modelo tiene demasiados productos.")
        List<@Valid @NotNull OrderItemDto> items,

        @NotNull(message = "Escoge el nivel de decoración.")
        @Schema(allowableValues = {"simple", "medium", "elaborate"})
        String decoration,

        @Size(max = 20, message = "El modelo tiene demasiados extras.")
        List<@NotBlank(message = "Hay un extra sin nombre.") @Size(max = 80) String> extras,

        @NotNull(message = "Indica si el modelo se muestra en el link.") Boolean visible) {
}
