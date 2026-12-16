package com.pedidosautomaticos.api.dto.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Entrar con correo y contraseña. El límite de 200 es solo para no recibir textos enormes;
 * la regla de la contraseña (de 8 caracteres a 72 bytes) se revisa al crearla.
 */
public record PasswordLoginRequest(
        @NotBlank(message = "Escribe tu correo.")
        @Size(max = 254, message = "Ese correo es demasiado largo.")
        String email,

        @NotBlank(message = "Escribe tu contraseña.")
        @Size(max = 200, message = "Correo o contraseña incorrectos.")
        String password) {
}
