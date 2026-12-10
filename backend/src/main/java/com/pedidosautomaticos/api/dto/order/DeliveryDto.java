package com.pedidosautomaticos.api.dto.order;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;

/** Cómo se entrega. Igual que los productos, el campo "method" dice cuál de los dos es. */
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "method")
@JsonSubTypes({
    @JsonSubTypes.Type(value = PickupDto.class, name = "pickup"),
    @JsonSubTypes.Type(value = HomeDeliveryDto.class, name = "delivery")
})
public sealed interface DeliveryDto permits PickupDto, HomeDeliveryDto {
}
