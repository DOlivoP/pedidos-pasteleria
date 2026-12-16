package com.pedidosautomaticos.api.dto.auth;

import com.pedidosautomaticos.api.model.User;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.Locale;
import java.util.UUID;

/**
 * Quién abrió la sesión. La app usa el rol para esconder lo que esa persona no puede hacer;
 * la regla de verdad la revisa la API en cada petición. hasPassword le dice a Ajustes si
 * ofrecer "Crear contraseña" o "Cambiar contraseña"; el hash nunca sale de la API.
 */
public record SessionUser(UUID id, String name, @Schema(allowableValues = {"owner", "staff"}) String role, boolean hasPassword) {

    public static SessionUser of(User user) {
        return new SessionUser(user.getId(), user.getName(), user.getRole().name().toLowerCase(Locale.ROOT), user.hasPassword());
    }
}
