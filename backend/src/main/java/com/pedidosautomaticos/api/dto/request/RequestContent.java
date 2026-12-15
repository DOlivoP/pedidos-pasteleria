package com.pedidosautomaticos.api.dto.request;

import com.pedidosautomaticos.api.dto.order.DeliveryDto;
import com.pedidosautomaticos.api.dto.order.OrderLineDto;
import java.util.List;

/**
 * Lo que se guarda en la columna JSONB content de una solicitud. Los renglones tienen la misma
 * forma que en /api/orders, con la copia del producto y los precios del día en que llegó.
 */
public record RequestContent(List<OrderLineDto> lines, String design, DeliveryDto delivery) {
}
