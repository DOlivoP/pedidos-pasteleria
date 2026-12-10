package com.pedidosautomaticos.api.dto.order;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;

/**
 * Un producto del pedido en el JSON. Es la misma idea que la unión discriminada de TypeScript
 * (Cake | Cupcake | IndividualCake): el campo "kind" dice cuál es.
 *
 * sealed + permits: solo estos tres records pueden implementar la interfaz. Así el compilador
 * sabe que no hay más tipos, y un switch sobre ellos no necesita caso "default".
 *
 * @JsonTypeInfo y @JsonSubTypes le dicen a Jackson (la librería que convierte entre JSON y
 * objetos) que lea "kind" para saber qué record crear, y que lo escriba al responder.
 */
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "kind")
@JsonSubTypes({
    @JsonSubTypes.Type(value = CakeDto.class, name = "cake"),
    @JsonSubTypes.Type(value = CupcakeDto.class, name = "cupcake"),
    @JsonSubTypes.Type(value = IndividualDto.class, name = "individual")
})
public sealed interface OrderItemDto permits CakeDto, CupcakeDto, IndividualDto {
}
