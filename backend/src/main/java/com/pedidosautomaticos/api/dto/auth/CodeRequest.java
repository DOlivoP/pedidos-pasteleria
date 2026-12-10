package com.pedidosautomaticos.api.dto.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Pedir un código para entrar con una cuenta que ya existe. */
public record CodeRequest(
        @NotBlank(message = "Escribe tu correo o tu teléfono.")
        @Size(max = 254, message = "Ese correo es demasiado largo.")
        String contact) {
}
