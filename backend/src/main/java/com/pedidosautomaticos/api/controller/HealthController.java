package com.pedidosautomaticos.api.controller;

import com.pedidosautomaticos.api.dto.HealthResponse;
import com.pedidosautomaticos.api.service.HealthService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * GET /api/health: dice si la API está viva y si alcanza la base de datos.
 *
 * @RestController = este objeto atiende peticiones HTTP y lo que regresa se manda como JSON.
 * El controlador no habla con la base: le pregunta al servicio. Así cada capa hace una sola cosa.
 */
@RestController
@RequestMapping("/api/health")
public class HealthController {

    private final HealthService healthService;

    public HealthController(HealthService healthService) {
        this.healthService = healthService;
    }

    @GetMapping
    public ResponseEntity<HealthResponse> health() {
        if (healthService.isDatabaseUp()) {
            return ResponseEntity.ok(HealthResponse.up());
        }
        // 503 Service Unavailable: la API corre, pero no puede hacer su trabajo sin la base.
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(HealthResponse.databaseDown());
    }
}
