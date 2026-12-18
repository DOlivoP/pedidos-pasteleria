package com.pasteleria.pedidos.dto.request;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.pasteleria.pedidos.dto.order.DeliveryDto;
import com.pasteleria.pedidos.dto.order.OrderLineDto;
import com.pasteleria.pedidos.dto.order.UserSummary;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Una solicitud en la bandeja, con la forma del tipo OrderRequest de la app. Los campos de la
 * revisión solo aparecen cuando ya se revisó (NON_NULL omite los que están en null).
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record OrderRequestResponse(
        UUID id,
        PublicCustomerDto customer,
        List<OrderLineDto> lines,
        String design,
        Instant deliveryAt,
        DeliveryDto delivery,
        BigDecimal estimatedPrice,
        String status,
        Instant createdAt,
        UserSummary reviewedBy,
        Instant reviewedAt,
        UUID orderId,
        UUID modelId,
        String modelName,
        UUID referencePhotoId) {
}
