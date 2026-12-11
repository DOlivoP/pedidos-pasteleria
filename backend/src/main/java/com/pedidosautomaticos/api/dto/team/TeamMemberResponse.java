package com.pedidosautomaticos.api.dto.team;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.UUID;

/**
 * Una persona del equipo.
 *
 * @param contact su correo o teléfono, para que la dueña sepa con qué entra. Solo lo ve la dueña;
 *     para el resto llega null.
 * @param you si es la persona que hizo la petición
 */
public record TeamMemberResponse(
        UUID id,
        String name,
        String contact,
        @Schema(allowableValues = {"owner", "staff"}) String role,
        boolean you) {
}
