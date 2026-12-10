package com.pedidosautomaticos.api.dto.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Crear una cuenta: la persona, su pastelería y con qué va a entrar. */
public record SignupRequest(
        @NotBlank(message = "Escribe tu nombre.")
        @Size(max = 120, message = "El nombre puede tener hasta 120 letras.")
        String name,

        @NotBlank(message = "Escribe el nombre de tu pastelería.")
        @Size(max = 120, message = "El nombre de la pastelería puede tener hasta 120 letras.")
        String shopName,

        @NotBlank(message = "Escribe tu correo o tu teléfono.")
        @Size(max = 254, message = "Ese correo es demasiado largo.")
        String contact) {
}
