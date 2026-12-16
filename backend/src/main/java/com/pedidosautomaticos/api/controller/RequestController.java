package com.pedidosautomaticos.api.controller;

import com.pedidosautomaticos.api.dto.request.OrderRequestResponse;
import com.pedidosautomaticos.api.service.RequestService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * La bandeja de solicitudes de la pastelería. Aceptar no tiene ruta propia: es POST /api/orders
 * con requestId, que crea el pedido y marca la solicitud en una sola transacción.
 */
@RestController
@RequestMapping("/api/requests")
@Tag(name = "Solicitudes")
@SecurityRequirement(name = "bearer")
public class RequestController {

    private final RequestService requests;

    public RequestController(RequestService requests) {
        this.requests = requests;
    }

    @GetMapping
    @Operation(summary = "La bandeja: primero las nuevas. Responde 304 si no cambió desde el ETag que manda el navegador")
    public ResponseEntity<List<OrderRequestResponse>> inbox() {
        // Spring Security manda no-store por defecto, y así el navegador nunca guardaría la lista.
        // Con no-cache sí la guarda, pero la confirma con el servidor (If-None-Match) cada vez.
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noCache().cachePrivate())
                .body(requests.inbox());
    }

    @PostMapping("/{id}/reject")
    @Operation(summary = "Rechaza una solicitud. 409 si ya se revisó")
    public OrderRequestResponse reject(@PathVariable UUID id) {
        return requests.reject(id);
    }
}
