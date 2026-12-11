package com.pedidosautomaticos.api.dto.team;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.UUID;

/**
 * Una persona del equipo.
 *
 * @param email el correo con el que entra. Solo lo ve la dueña; para el resto llega null.
 * @param you si es la persona que hizo la petición
 */
public record TeamMemberResponse(
        UUID id,
        String name,
        String email,
        @Schema(allowableValues = {"owner", "staff"}) String role,
        boolean you) {
}
