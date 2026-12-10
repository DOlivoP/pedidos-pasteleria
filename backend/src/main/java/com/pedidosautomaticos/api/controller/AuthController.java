package com.pedidosautomaticos.api.controller;

import com.pedidosautomaticos.api.dto.auth.AuthResponse;
import com.pedidosautomaticos.api.dto.auth.CodeChallengeResponse;
import com.pedidosautomaticos.api.dto.auth.CodeRequest;
import com.pedidosautomaticos.api.dto.auth.SignupRequest;
import com.pedidosautomaticos.api.dto.auth.VerifyRequest;
import com.pedidosautomaticos.api.dto.order.UserSummary;
import com.pedidosautomaticos.api.security.RateLimitProperties;
import com.pedidosautomaticos.api.security.RateLimiter;
import com.pedidosautomaticos.api.service.AuthService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
@Tag(name = "Sesión", description = "Entrar y crear cuenta con un código, sin contraseña")
public class AuthController {

    private final AuthService authService;
    private final RateLimiter rateLimiter;
    // Crear cuenta y pedir código comparten el límite: los dos mandan un código.
    private final RateLimiter.Limit codesPerIp;

    public AuthController(AuthService authService, RateLimiter rateLimiter, RateLimitProperties limits) {
        this.authService = authService;
        this.rateLimiter = rateLimiter;
        this.codesPerIp = new RateLimiter.Limit("codigos-ip", limits.codesPerIp());
    }

    // 202 Accepted: la petición se aceptó y el código va en camino.
    @PostMapping("/signup")
    @ResponseStatus(HttpStatus.ACCEPTED)
    @Operation(summary = "Manda un código para crear una cuenta nueva con su pastelería")
    public CodeChallengeResponse signup(@Valid @RequestBody SignupRequest request, HttpServletRequest http) {
        rateLimiter.check(codesPerIp, http.getRemoteAddr());
        return authService.requestSignupCode(request);
    }

    @PostMapping("/code")
    @ResponseStatus(HttpStatus.ACCEPTED)
    @Operation(summary = "Manda un código para entrar con una cuenta que ya existe")
    public CodeChallengeResponse code(@Valid @RequestBody CodeRequest request, HttpServletRequest http) {
        rateLimiter.check(codesPerIp, http.getRemoteAddr());
        return authService.requestLoginCode(request);
    }

    @PostMapping("/verify")
    @Operation(summary = "Revisa el código y regresa un JWT")
    public AuthResponse verify(@Valid @RequestBody VerifyRequest request) {
        return authService.verify(request);
    }

    @GetMapping("/me")
    @SecurityRequirement(name = "bearer")
    @Operation(summary = "La persona dueña del token")
    public UserSummary me() {
        return authService.me();
    }
}
