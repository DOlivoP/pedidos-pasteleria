package com.pedidosautomaticos.api.dto.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Crear o cambiar la contraseña con un código que llegó al correo. Sirve también para
 * "Olvidé mi contraseña": quien recibe el código demuestra que el correo es suyo.
 */
public record SetPasswordRequest(
        @NotBlank(message = "Escribe tu correo.")
        @Size(max = 254, message = "Ese correo es demasiado largo.")
        String email,

        @NotBlank(message = "Escribe el código.")
        @Size(max = 20, message = "Ese código no es. Revisa los 6 números.")
        String code,

        @NotBlank(message = "Escribe una contraseña.")
        @Size(max = 200, message = "Esa contraseña es demasiado larga. Usa una más corta.")
        String password) {
}
