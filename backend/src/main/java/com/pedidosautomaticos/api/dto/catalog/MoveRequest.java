package com.pedidosautomaticos.api.dto.catalog;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

/** -1 sube el modelo un lugar; 1 lo baja. */
public record MoveRequest(
        @NotNull(message = "Indica hacia dónde mover el modelo.")
        @Schema(allowableValues = {"-1", "1"})
        Integer direction) {
}
