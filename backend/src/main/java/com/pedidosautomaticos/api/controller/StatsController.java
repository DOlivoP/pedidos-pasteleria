package com.pedidosautomaticos.api.controller;

import com.pedidosautomaticos.api.dto.stats.StatsResponse;
import com.pedidosautomaticos.api.mapper.ApiEnums;
import com.pedidosautomaticos.api.service.StatsPeriod;
import com.pedidosautomaticos.api.service.StatsService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/stats")
@Tag(name = "Resumen")
@SecurityRequirement(name = "bearer")
public class StatsController {

    private final StatsService stats;

    public StatsController(StatsService stats) {
        this.stats = stats;
    }

    /** El permiso lo revisa StatsService, que también usa el MCP. */
    @GetMapping
    @Operation(summary = "Ventas, cobros, productos, canales, clientes y equipo de un periodo. Solo admin (403 si no)")
    public StatsResponse summary(
            @RequestParam(defaultValue = "week") String period,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return stats.summary(ApiEnums.fromApi(StatsPeriod.class, period, "el periodo"), date);
    }
}
