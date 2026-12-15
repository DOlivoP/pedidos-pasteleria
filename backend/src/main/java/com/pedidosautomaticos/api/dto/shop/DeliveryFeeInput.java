package com.pedidosautomaticos.api.dto.shop;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import java.math.BigDecimal;

/** El cuerpo de PUT /api/shop/delivery-fee. Cero si la pastelería no cobra el envío. */
public record DeliveryFeeInput(
        @NotNull(message = "Falta el costo de envío.")
        @PositiveOrZero(message = "El costo de envío no puede ser negativo.")
        @Digits(integer = 8, fraction = 0, message = "El costo de envío debe ser en pesos enteros.")
        BigDecimal deliveryFee) {
}
