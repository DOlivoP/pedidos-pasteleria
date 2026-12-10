package com.pedidosautomaticos.api.dto.order;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

public record StatusChangeRequest(
        @NotNull(message = "Falta el estado.")
        @Schema(allowableValues = {"pending", "delivered", "cancelled"})
        String status) {
}
