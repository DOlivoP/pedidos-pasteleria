package com.pedidosautomaticos.api.dto.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** El código que escribió la persona, junto con el contacto al que se mandó. */
public record VerifyRequest(
        @NotBlank(message = "Escribe tu correo o tu teléfono.")
        @Size(max = 254, message = "Ese correo es demasiado largo.")
        String contact,

        @NotBlank(message = "Escribe el código.")
        @Size(max = 20, message = "Ese código no es. Revisa los 6 números.")
        String code) {
}
