package com.pedidosautomaticos.api.dto.order;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

/**
 * Un renglón del formulario del pedido. Viene de una de dos formas:
 *
 * <ul>
 *   <li>Con {@code keepLineId}: un renglón que ya tenía el pedido y no se tocó. Se queda igual,
 *       con el nombre y los precios de cuando se hizo.</li>
 *   <li>Con {@code productId}, {@code quantity} y {@code optionIds}: un renglón nuevo o cambiado.
 *       El servidor lo arma con los datos actuales del producto.</li>
 * </ul>
 *
 * OrderService revisa que venga exactamente una de las dos.
 */
public record OrderLineInput(
        UUID keepLineId,

        UUID productId,

        @Positive(message = "La cantidad debe ser mayor a cero.")
        @Max(value = 999, message = "La cantidad es demasiado grande.")
        Integer quantity,

        @Size(max = 30, message = "Un renglón tiene demasiadas opciones.")
        List<UUID> optionIds) {

    public LineInput toLineInput() {
        return new LineInput(productId, quantity, optionIds);
    }
}
