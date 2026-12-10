package com.pedidosautomaticos.api.dto.request;

import com.pedidosautomaticos.api.dto.order.DeliveryDto;
import com.pedidosautomaticos.api.dto.order.OrderItemDto;
import java.util.List;

/**
 * Lo que se guarda en la columna JSONB content de una solicitud. Usa los mismos records que
 * los pedidos, así el JSON tiene la misma forma que en la app y en /api/orders.
 */
public record RequestContent(
        List<OrderItemDto> items, String decoration, List<String> extras, String design, DeliveryDto delivery) {
}
