package com.pedidosautomaticos.api.controller;

import com.pedidosautomaticos.api.dto.catalog.MoveRequest;
import com.pedidosautomaticos.api.dto.product.ProductInput;
import com.pedidosautomaticos.api.dto.product.ProductResponse;
import com.pedidosautomaticos.api.security.Roles;
import com.pedidosautomaticos.api.service.ProductService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Los productos de la pastelería. Todo el equipo los lee para tomar pedidos; solo la dueña los
 * cambia, porque ahí están los precios.
 */
@RestController
@RequestMapping("/api/products")
@Tag(name = "Productos")
@SecurityRequirement(name = "bearer")
public class ProductController {

    private final ProductService products;

    public ProductController(ProductService products) {
        this.products = products;
    }

    @GetMapping
    @Operation(summary = "Todos los productos, visibles y ocultos, con sus grupos de opciones")
    public List<ProductResponse> list() {
        return products.list();
    }

    @PreAuthorize(Roles.OWNER_ONLY)
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Agrega un producto al final. Solo admin (403 si no); 409 si ya hay uno con ese nombre")
    public ProductResponse create(@Valid @RequestBody ProductInput input) {
        return products.create(input);
    }

    @PreAuthorize(Roles.OWNER_ONLY)
    @PutMapping("/{id}")
    @Operation(
            summary = "Cambia un producto completo. Solo admin (403 si no)",
            description = "Los grupos y opciones con id se conservan; los que no vienen se borran.")
    public ProductResponse update(@PathVariable UUID id, @Valid @RequestBody ProductInput input) {
        return products.update(id, input);
    }

    @PreAuthorize(Roles.OWNER_ONLY)
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Borra un producto con sus modelos del catálogo. Solo admin (403 si no). Los pedidos no cambian")
    public void delete(@PathVariable UUID id) {
        products.delete(id);
    }

    @PreAuthorize(Roles.OWNER_ONLY)
    @PostMapping("/{id}/move")
    @Operation(summary = "Sube o baja un producto un lugar. Solo admin (403 si no)", description = "Regresa la lista completa con el orden nuevo.")
    public List<ProductResponse> move(@PathVariable UUID id, @Valid @RequestBody MoveRequest request) {
        return products.move(id, request.direction());
    }
}
