package com.pedidosautomaticos.api.dto.request;

import com.pedidosautomaticos.api.dto.order.DeliveryDto;
import com.pedidosautomaticos.api.dto.order.OrderItemDto;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Lo que manda el formulario del link público. No trae precio: lo calcula el servidor.
 *
 * @param modelId el modelo del catálogo del que partió el cliente. Debe estar visible.
 * @param referencePhotoId la foto que subió el cliente con POST /api/public/shops/{slug}/photos
 */
public record PublicRequestInput(
        @Valid @NotNull(message = "Faltan tus datos.") PublicCustomerDto customer,

        @NotNull(message = "Escoge al menos un producto.")
        @Size(max = 20, message = "La solicitud tiene demasiados productos.")
        List<@Valid @NotNull OrderItemDto> items,

        @NotNull(message = "Escoge el nivel de decoración.")
        @Schema(allowableValues = {"simple", "medium", "elaborate"})
        String decoration,

        @Size(max = 20, message = "La solicitud tiene demasiados extras.")
        List<@NotBlank(message = "Hay un extra sin nombre.") @Size(max = 80) String> extras,

        @Size(max = 2000, message = "La descripción del diseño es demasiado larga.")
        String design,

        @NotNull(message = "Revisa la fecha de entrega.") Instant deliveryAt,

        @Valid @NotNull(message = "Escoge cómo quieres recibirlo.") DeliveryDto delivery,

        UUID modelId,

        UUID referencePhotoId) {
}
