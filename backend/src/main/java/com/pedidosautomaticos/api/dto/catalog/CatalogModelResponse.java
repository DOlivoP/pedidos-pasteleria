package com.pedidosautomaticos.api.dto.catalog;

import com.pedidosautomaticos.api.dto.order.OrderItemDto;
import java.util.List;
import java.util.UUID;

/** Un modelo del catálogo, con la forma del tipo CatalogModel de la app. */
public record CatalogModelResponse(
        UUID id,
        String name,
        String description,
        UUID photoId,
        List<OrderItemDto> items,
        String decoration,
        List<String> extras,
        boolean visible) {
}
