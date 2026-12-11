package com.pedidosautomaticos.api.dto.team;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Lo que escribe la dueña para agregar a alguien. Esa persona entra con el código de siempre. */
public record AddMemberInput(
        @NotBlank(message = "Escribe su nombre.")
        @Size(max = 120, message = "El nombre es demasiado largo.")
        String name,

        @NotBlank(message = "Escribe su correo o su teléfono.")
        @Size(max = 254, message = "Ese correo es demasiado largo.")
        String contact,

        @NotNull(message = "Escoge su rol.")
        @Pattern(regexp = "owner|staff", message = "El rol no es válido.")
        @Schema(allowableValues = {"owner", "staff"})
        String role) {
}
