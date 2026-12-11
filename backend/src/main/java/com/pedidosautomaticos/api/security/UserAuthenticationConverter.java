package com.pedidosautomaticos.api.security;

import com.pedidosautomaticos.api.model.User;
import com.pedidosautomaticos.api.repository.UserRepository;
import java.util.List;
import java.util.UUID;
import org.springframework.core.convert.converter.Converter;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.InvalidBearerTokenException;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;

/**
 * Convierte un JWT válido en la persona que hace la petición, con su rol leído de la base.
 *
 * Spring Security revisa primero la firma y el vencimiento del token. Luego llama a este
 * convertidor, que busca a la persona por su id. Así el rol siempre es el actual: si la dueña
 * le quita el permiso a alguien o lo saca del equipo, cuenta desde su siguiente petición, aunque
 * su token todavía tenga días de vida. El costo es una consulta por llave primaria en cada
 * petición.
 */
@Component
public class UserAuthenticationConverter implements Converter<Jwt, JwtAuthenticationToken> {

    /** Spring compara hasRole('OWNER') con la autoridad "ROLE_OWNER". */
    public static final String ROLE_PREFIX = "ROLE_";

    private final UserRepository users;

    public UserAuthenticationConverter(UserRepository users) {
        this.users = users;
    }

    @Override
    public JwtAuthenticationToken convert(Jwt jwt) {
        User user = users.findById(parse(jwt.getSubject()))
                .filter(found -> !found.isRemoved())
                .filter(found -> found.getShop().getId().toString().equals(jwt.getClaimAsString(TokenService.SHOP_CLAIM)))
                // Una AuthenticationException aquí termina en el ProblemAuthenticationEntryPoint: 401.
                .orElseThrow(() -> new InvalidBearerTokenException("La persona del token ya no está en el equipo."));
        var authority = new SimpleGrantedAuthority(ROLE_PREFIX + user.getRole().name());
        return new JwtAuthenticationToken(jwt, List.of(authority), jwt.getSubject());
    }

    private static UUID parse(String subject) {
        try {
            return UUID.fromString(subject);
        } catch (IllegalArgumentException | NullPointerException e) {
            throw new InvalidBearerTokenException("El token no trae un id válido.");
        }
    }
}
