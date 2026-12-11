package com.pedidosautomaticos.api.dto.catalog;

import com.pedidosautomaticos.api.dto.order.OrderItemDto;
import java.util.List;

/** Lo que se guarda en la columna JSONB content de un modelo: sus productos y extras. */
public record CatalogContent(List<OrderItemDto> items, List<String> extras) {
}
