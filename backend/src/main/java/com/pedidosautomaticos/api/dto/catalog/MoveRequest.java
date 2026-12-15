package com.pedidosautomaticos.api.dto.catalog;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

/** -1 sube el modelo o producto un lugar; 1 lo baja. */
public record MoveRequest(
        @NotNull(message = "Indica hacia dónde moverlo.")
        @Schema(allowableValues = {"-1", "1"})
        Integer direction) {
}
