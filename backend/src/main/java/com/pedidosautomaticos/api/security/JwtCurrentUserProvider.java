package com.pedidosautomaticos.api.security;

import com.pedidosautomaticos.api.exception.UnauthorizedException;
import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;

/**
 * Saca a la persona del JWT de la petición.
 *
 * Cuando el token es válido, Spring Security lo deja en el SecurityContext antes de llamar al
 * controlador. El SecurityContext es de cada petición (vive en el hilo que la atiende), así
 * que dos peticiones al mismo tiempo no se mezclan.
 */
@Component
public class JwtCurrentUserProvider implements CurrentUserProvider {

    @Override
    public CurrentUser get() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication instanceof JwtAuthenticationToken token) {
            Jwt jwt = token.getToken();
            try {
                return new CurrentUser(UUID.fromString(jwt.getSubject()), UUID.fromString(jwt.getClaimAsString(TokenService.SHOP_CLAIM)));
            } catch (IllegalArgumentException | NullPointerException e) {
                // Un token firmado por nosotros siempre trae los dos ids. Si no, no se confía en él.
                throw new UnauthorizedException(ProblemAuthenticationEntryPoint.MESSAGE);
            }
        }
        throw new UnauthorizedException(ProblemAuthenticationEntryPoint.MESSAGE);
    }
}
