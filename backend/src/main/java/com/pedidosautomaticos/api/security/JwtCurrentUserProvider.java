package com.pedidosautomaticos.api.security;

import com.pedidosautomaticos.api.exception.UnauthorizedException;
import com.pedidosautomaticos.api.model.Role;
import java.util.Optional;
import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;

/**
 * Saca a la persona del JWT de la petición.
 *
 * Cuando el token es válido, Spring Security lo deja en el SecurityContext antes de llamar al
 * controlador. El SecurityContext es de cada petición (vive en el hilo que la atiende), así
 * que dos peticiones al mismo tiempo no se mezclan. El rol no viene del token: lo puso
 * UserAuthenticationConverter después de leerlo de la base.
 */
@Component
public class JwtCurrentUserProvider implements CurrentUserProvider {

    @Override
    public CurrentUser get() {
        return find().orElseThrow(() -> new UnauthorizedException(ProblemAuthenticationEntryPoint.MESSAGE));
    }

    @Override
    public Optional<CurrentUser> find() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (!(authentication instanceof JwtAuthenticationToken token)) {
            return Optional.empty();
        }
        Jwt jwt = token.getToken();
        Optional<Role> role = token.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .filter(name -> name.startsWith(UserAuthenticationConverter.ROLE_PREFIX))
                .map(name -> Role.valueOf(name.substring(UserAuthenticationConverter.ROLE_PREFIX.length())))
                .findFirst();
        try {
            return Optional.of(new CurrentUser(
                    UUID.fromString(jwt.getSubject()),
                    UUID.fromString(jwt.getClaimAsString(TokenService.SHOP_CLAIM)),
                    role.orElseThrow(() -> new IllegalArgumentException("Sin rol"))));
        } catch (IllegalArgumentException | NullPointerException e) {
            // Un token firmado por nosotros siempre trae los dos ids, y el convertidor siempre pone
            // el rol. Si falta algo, no se confía en él.
            throw new UnauthorizedException(ProblemAuthenticationEntryPoint.MESSAGE);
        }
    }
}
