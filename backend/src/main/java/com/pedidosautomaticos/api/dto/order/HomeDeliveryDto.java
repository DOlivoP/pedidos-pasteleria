package com.pedidosautomaticos.api.dto.order;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record HomeDeliveryDto(
        @NotBlank(message = "Falta la dirección de entrega.")
        @Size(max = 300, message = "La dirección es demasiado larga.")
        String address) implements DeliveryDto {
}
