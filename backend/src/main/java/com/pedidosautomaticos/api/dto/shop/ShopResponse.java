package com.pedidosautomaticos.api.dto.shop;

import java.util.UUID;

/** La pastelería de quien entró. slug es la parte final de su link para clientes. */
public record ShopResponse(UUID id, String name, String slug) {
}
