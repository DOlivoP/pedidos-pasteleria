package com.pedidosautomaticos.api.security;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.stereotype.Component;

/**
 * Lo que responde la API cuando una petición no trae token, o trae uno vencido o falso.
 *
 * Esto pasa en los filtros de Spring Security, antes de llegar a un controlador, así que
 * GlobalExceptionHandler no lo ve. Aquí se arma a mano el mismo formato ProblemDetail, para
 * que la app lea el error igual que los demás.
 */
@Component
public class ProblemAuthenticationEntryPoint implements AuthenticationEntryPoint {

    static final String MESSAGE = "Tu sesión terminó. Entra de nuevo.";

    private static final String BODY = """
            {"type":"about:blank","title":"Sin sesión","status":401,"detail":"%s"}""".formatted(MESSAGE);

    @Override
    public void commence(HttpServletRequest request, HttpServletResponse response, AuthenticationException e)
            throws IOException {
        response.setStatus(HttpStatus.UNAUTHORIZED.value());
        // El estándar de OAuth2 pide este header en un 401 de un recurso protegido con token.
        response.setHeader("WWW-Authenticate", "Bearer");
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write(BODY);
    }
}
