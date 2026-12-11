package com.pedidosautomaticos.api.controller;

import com.pedidosautomaticos.api.dto.catalog.CatalogModelInput;
import com.pedidosautomaticos.api.dto.catalog.CatalogModelResponse;
import com.pedidosautomaticos.api.dto.catalog.MoveRequest;
import com.pedidosautomaticos.api.service.CatalogService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** El catálogo de modelos. Los visibles también salen en GET /api/public/shops/{slug}. */
@RestController
@RequestMapping("/api/catalog")
@Tag(name = "Catálogo")
@SecurityRequirement(name = "bearer")
public class CatalogController {

    private final CatalogService catalog;

    public CatalogController(CatalogService catalog) {
        this.catalog = catalog;
    }

    @GetMapping
    @Operation(summary = "Todos los modelos, visibles y ocultos, en su orden")
    public List<CatalogModelResponse> list() {
        return catalog.list();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Agrega un modelo al final", description = "photoId es una foto recién subida con POST /api/photos.")
    public CatalogModelResponse create(@Valid @RequestBody CatalogModelInput input) {
        return catalog.create(input);
    }

    @PutMapping("/{id}")
    @Operation(summary = "Cambia un modelo", description = "Si cambia la foto, la anterior se borra.")
    public CatalogModelResponse update(@PathVariable UUID id, @Valid @RequestBody CatalogModelInput input) {
        return catalog.update(id, input);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Borra un modelo con su foto")
    public void delete(@PathVariable UUID id) {
        catalog.delete(id);
    }

    @PostMapping("/{id}/move")
    @Operation(summary = "Sube o baja un modelo un lugar", description = "Regresa el catálogo completo con el orden nuevo.")
    public List<CatalogModelResponse> move(@PathVariable UUID id, @Valid @RequestBody MoveRequest request) {
        return catalog.move(id, request.direction());
    }
}
