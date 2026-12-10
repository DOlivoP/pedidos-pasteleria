package com.pedidosautomaticos.api.dto.order;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.util.List;

public record CakeDto(
        @Positive(message = "El pastel necesita para cuántas personas es.")
        int people,

        @NotNull(message = "Falta la forma del pastel.")
        @Schema(allowableValues = {"round", "sheet"})
        String shape,

        // @Valid revisa también las reglas de cada piso de la lista.
        @NotEmpty(message = "El pastel necesita al menos un piso.")
        @Size(max = 6, message = "El pastel tiene demasiados pisos.")
        List<@Valid TierDto> tiers) implements OrderItemDto {
}
