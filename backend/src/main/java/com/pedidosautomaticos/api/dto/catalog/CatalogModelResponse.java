package com.pedidosautomaticos.api.dto.catalog;

import java.util.List;
import java.util.UUID;

/** Un modelo del catálogo, con la forma del tipo CatalogModel de la app. El precio lo calcula la app con el producto. */
public record CatalogModelResponse(
        UUID id,
        String name,
        String description,
        UUID photoId,
        UUID productId,
        List<UUID> optionIds,
        boolean visible) {
}
