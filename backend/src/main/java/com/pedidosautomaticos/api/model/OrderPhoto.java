package com.pedidosautomaticos.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import java.util.UUID;

/**
 * Una foto de un pedido, en la tabla order_photos. Como PriceOption, es @Embeddable: solo existe
 * dentro de su pedido. Guarda el id de la foto y no la entidad Photo, porque el pedido nunca
 * necesita la ruta del archivo; la llave foránea de la tabla ya cuida que la foto exista.
 */
@Embeddable
public record OrderPhoto(
        @Column(name = "photo_id", nullable = false) UUID photoId,
        @Enumerated(EnumType.STRING) @Column(nullable = false, length = 20) PhotoKind kind) {
}
