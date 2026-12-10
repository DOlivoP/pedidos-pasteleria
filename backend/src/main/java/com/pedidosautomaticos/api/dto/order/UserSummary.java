package com.pedidosautomaticos.api.dto.order;

import java.util.UUID;

/** Solo lo que la app muestra de una persona del equipo. Nunca su correo ni su teléfono. */
public record UserSummary(UUID id, String name) {
}
