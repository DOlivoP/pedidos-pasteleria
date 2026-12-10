package com.pedidosautomaticos.api.dto.order;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * El cuerpo de POST /api/orders: el formulario más el anticipo, si dejaron uno.
 *
 * @param requestId si el pedido sale de una solicitud del link público, su id. La API acepta la
 *     solicitud en la misma transacción en que crea el pedido.
 */
public record CreateOrderRequest(
        @Valid @NotNull(message = "Faltan los datos del cliente.")
        CustomerDto customer,

        @NotEmpty(message = "El pedido necesita al menos un producto.")
        @Size(max = 20, message = "El pedido tiene demasiados productos.")
        List<@Valid @NotNull OrderItemDto> items,

        @NotNull(message = "Escoge el nivel de decoración.")
        @Schema(allowableValues = {"simple", "medium", "elaborate"})
        String decoration,

        @Size(max = 20, message = "El pedido tiene demasiados extras.")
        List<@NotBlank(message = "Hay un extra sin nombre.") @Size(max = 80) String> extras,

        @Size(max = 2000, message = "La descripción del diseño es demasiado larga.")
        String design,

        @NotNull(message = "Falta la fecha de entrega.")
        Instant deliveryAt,

        @Valid @NotNull(message = "Falta cómo se entrega.")
        DeliveryDto delivery,

        // Hasta 8 dígitos de pesos y 2 de centavos, igual que NUMERIC(10, 2).
        @NotNull(message = "Falta el precio.")
        @Positive(message = "El precio debe ser mayor a cero.")
        @Digits(integer = 8, fraction = 2, message = "Revisa el precio.")
        BigDecimal totalPrice,

        @PositiveOrZero(message = "El anticipo no puede ser negativo.")
        @Digits(integer = 8, fraction = 2, message = "Revisa el anticipo.")
        BigDecimal deposit,

        UUID requestId) implements OrderFields {
}
