package com.pedidosautomaticos.api.dto.order;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Un pedido como lo recibe la app. Tiene la forma del tipo OrderDto del frontend.
 * Las fotos no vienen todavía: siguen guardándose en el navegador hasta la Fase 12.
 */
public record OrderResponse(
        UUID id,
        CustomerDto customer,
        List<OrderItemDto> items,
        String decoration,
        List<String> extras,
        String design,
        Instant deliveryAt,
        DeliveryDto delivery,
        BigDecimal totalPrice,
        List<PaymentResponse> payments,
        String status,
        UserSummary createdBy,
        Instant createdAt,
        long version) {
}
