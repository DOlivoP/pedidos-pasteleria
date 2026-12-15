package com.pedidosautomaticos.api.dto.order;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/**
 * Un renglón como lo regresa la API, con su copia del producto. También es la forma en que una
 * solicitud guarda sus renglones en JSON, sin id.
 *
 * @param productId null si el producto ya se borró
 * @param unitPrice el precio de una pieza con sus opciones; null en los pedidos de antes de los productos
 */
public record OrderLineDto(
        UUID id,
        UUID productId,
        String productName,
        int quantity,
        BigDecimal unitPrice,
        List<Option> options) {

    /** @param optionId la opción del producto de la que salió; puede ya no existir */
    public record Option(UUID optionId, String group, String name, BigDecimal price) {
    }
}
