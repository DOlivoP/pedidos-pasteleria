package com.pedidosautomaticos.api.dto.auth;

import com.pedidosautomaticos.api.model.User;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.Locale;
import java.util.UUID;

/**
 * Quién abrió la sesión. La app usa el rol para esconder lo que esa persona no puede hacer;
 * la regla de verdad la revisa la API en cada petición.
 */
public record SessionUser(UUID id, String name, @Schema(allowableValues = {"owner", "staff"}) String role) {

    public static SessionUser of(User user) {
        return new SessionUser(user.getId(), user.getName(), user.getRole().name().toLowerCase(Locale.ROOT));
    }
}
