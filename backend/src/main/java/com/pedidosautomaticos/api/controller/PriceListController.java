package com.pedidosautomaticos.api.controller;

import com.pedidosautomaticos.api.dto.price.PriceListDto;
import com.pedidosautomaticos.api.service.PriceListService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import com.pedidosautomaticos.api.security.Roles;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/price-list")
@Tag(name = "Lista de precios")
@SecurityRequirement(name = "bearer")
public class PriceListController {

    private final PriceListService priceLists;

    public PriceListController(PriceListService priceLists) {
        this.priceLists = priceLists;
    }

    @GetMapping
    @Operation(summary = "La lista de precios de la pastelería")
    public PriceListDto get() {
        return priceLists.get();
    }

    // PUT y no PATCH: la app manda la lista completa y esta reemplaza a la anterior.
    @PreAuthorize(Roles.OWNER_ONLY)
    @PutMapping
    @Operation(summary = "Reemplaza la lista de precios completa. Solo la dueña (403 si no)")
    public PriceListDto update(@Valid @RequestBody PriceListDto request) {
        return priceLists.update(request);
    }
}
