package com.pedidosautomaticos.api.model;

/**
 * El papel de una persona en su pastelería. Se guarda como texto ("OWNER", "STAFF") gracias a
 * @Enumerated(EnumType.STRING) en User.
 */
public enum Role {
    /** La dueña: además de todo lo demás, cambia la lista de precios, la marca y el equipo. */
    OWNER,
    /** Alguien del equipo: pedidos, solicitudes, pagos, fotos y catálogo. */
    STAFF
}
