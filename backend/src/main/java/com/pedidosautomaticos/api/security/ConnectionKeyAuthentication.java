package com.pedidosautomaticos.api.security;

import java.util.List;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

/**
 * Una petición al servidor MCP que trajo una llave de conexión válida. Lleva a la persona dueña de
 * la llave, con el mismo rol que tendría con su JWT, así @PreAuthorize funciona igual.
 */
public class ConnectionKeyAuthentication extends AbstractAuthenticationToken {

    private final CurrentUser user;

    public ConnectionKeyAuthentication(CurrentUser user) {
        super(List.of(new SimpleGrantedAuthority(UserAuthenticationConverter.ROLE_PREFIX + user.role().name())));
        this.user = user;
        setAuthenticated(true);
    }

    @Override
    public CurrentUser getPrincipal() {
        return user;
    }

    /** La llave ya se revisó y no hace falta guardarla en memoria. */
    @Override
    public Object getCredentials() {
        return null;
    }
}
