package com.pedidosautomaticos.api.dto.product;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/** Un producto con sus grupos y opciones, en su orden. */
public record ProductResponse(
        UUID id,
        String name,
        String category,
        String description,
        UUID photoId,
        BigDecimal basePrice,
        boolean visible,
        List<Group> groups) {

    public record Group(UUID id, String name, boolean required, boolean multiple, boolean setsPrice, List<Option> options) {
    }

    public record Option(UUID id, String name, BigDecimal price) {
    }
}
