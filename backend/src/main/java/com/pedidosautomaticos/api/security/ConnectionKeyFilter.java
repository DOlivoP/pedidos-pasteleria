package com.pedidosautomaticos.api.security;

import com.pedidosautomaticos.api.service.ConnectionKeyService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.http.HttpHeaders;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Revisa la llave de conexión en las peticiones al servidor MCP. Llega en el header
 * "Authorization: Bearer pa_...", igual que un JWT, pero no es un JWT: se busca en la base.
 *
 * Si la llave es válida, deja a su dueña en el SecurityContext. Si falta o no sirve, no hace nada:
 * la regla "authenticated" de la cadena de seguridad responde 401 después.
 *
 * No es un @Component a propósito. Spring Boot registra cualquier Filter que sea bean para todas
 * las rutas de la app; este solo debe correr en la cadena de /mcp (ver SecurityConfig).
 */
public class ConnectionKeyFilter extends OncePerRequestFilter {

    private static final String BEARER = "Bearer ";

    private final ConnectionKeyService keys;

    public ConnectionKeyFilter(ConnectionKeyService keys) {
        this.keys = keys;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (header != null && header.startsWith(BEARER)) {
            keys.authenticate(header.substring(BEARER.length()).trim()).ifPresent(user -> {
                SecurityContext context = SecurityContextHolder.createEmptyContext();
                context.setAuthentication(new ConnectionKeyAuthentication(user));
                SecurityContextHolder.setContext(context);
            });
        }
        chain.doFilter(request, response);
    }
}
