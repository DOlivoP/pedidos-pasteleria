package com.pedidosautomaticos.api.controller;

import com.pedidosautomaticos.api.dto.connection.ConnectionKeyResponse;
import com.pedidosautomaticos.api.security.Roles;
import com.pedidosautomaticos.api.service.ConnectionKeyService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** La llave para conectar un cliente de IA al servidor MCP. Solo la dueña la maneja. */
@RestController
@RequestMapping("/api/connection-key")
@Tag(name = "Conexión con IA")
@SecurityRequirement(name = "bearer")
@PreAuthorize(Roles.OWNER_ONLY)
public class ConnectionKeyController {

    private final ConnectionKeyService keys;

    public ConnectionKeyController(ConnectionKeyService keys) {
        this.keys = keys;
    }

    @GetMapping
    @Operation(summary = "La llave actual, sin la llave en sí. 204 si no hay")
    public ResponseEntity<ConnectionKeyResponse> mine() {
        return keys.mine()
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Crea una llave y la regresa completa, solo esta vez. Reemplaza la anterior")
    public ConnectionKeyResponse create() {
        return keys.create();
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Borra la llave: el cliente de IA conectado deja de tener acceso")
    public void revoke() {
        keys.revoke();
    }
}
