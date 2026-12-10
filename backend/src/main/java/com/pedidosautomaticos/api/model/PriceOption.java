package com.pedidosautomaticos.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import java.math.BigDecimal;

/**
 * Un sabor, relleno o extra de la lista de precios. Es @Embeddable: no tiene id propio y solo
 * existe dentro de una PriceList, como los pisos de un pastel.
 *
 * @param amount para sabores y rellenos, lo que cuesta de más por porción; para extras, su precio
 */
@Embeddable
public record PriceOption(
        @Enumerated(EnumType.STRING) @Column(nullable = false, length = 10) PriceOptionKind kind,
        @Column(nullable = false, length = 80) String name,
        @Column(nullable = false, precision = 10, scale = 2) BigDecimal amount) {
}
