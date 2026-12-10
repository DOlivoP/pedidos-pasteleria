package com.pedidosautomaticos.api.dto.order;

/** Pasan por el pedido. No lleva más datos: en JSON es solo {"method": "pickup"}. */
public record PickupDto() implements DeliveryDto {
}
