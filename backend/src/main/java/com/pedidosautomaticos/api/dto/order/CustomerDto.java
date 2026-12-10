package com.pedidosautomaticos.api.dto.order;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Un record es una clase de solo datos: Java escribe el constructor, los métodos para leer
 * cada campo (name(), phone()...), equals, hashCode y toString. Sus campos no se pueden cambiar.
 *
 * Las anotaciones de jakarta.validation son las reglas de Bean Validation. Spring las revisa
 * antes de llamar al controlador, gracias al @Valid que va en el controlador.
 */
public record CustomerDto(
        @NotBlank(message = "Falta el nombre del cliente.")
        @Size(max = 120, message = "El nombre del cliente es demasiado largo.")
        String name,

        // Puede ir vacío: no siempre se tiene (por ejemplo, alguien que pide en el mostrador).
        @NotNull(message = "Falta el teléfono del cliente.")
        @Size(max = 20, message = "El teléfono del cliente es demasiado largo.")
        String phone,

        @NotNull(message = "Falta por dónde llegó el pedido.")
        @Schema(allowableValues = {"whatsapp", "facebook", "in-person", "link"})
        String channel) {
}
