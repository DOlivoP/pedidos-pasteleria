package com.pedidosautomaticos.api.dto.team;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

public record RoleInput(
        @NotNull(message = "Escoge su rol.")
        @Pattern(regexp = "owner|staff", message = "El rol no es válido.")
        @Schema(allowableValues = {"owner", "staff"})
        String role) {
}
