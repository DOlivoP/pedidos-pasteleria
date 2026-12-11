package com.pedidosautomaticos.api.dto.photo;

import java.util.UUID;

/** La foto quedó guardada; con este id se usa en un modelo, pedido o solicitud. */
public record PhotoIdResponse(UUID id) {
}
