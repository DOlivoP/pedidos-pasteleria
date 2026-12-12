package com.pedidosautomaticos.api.controller;

import com.pedidosautomaticos.api.dto.shop.ShopResponse;
import com.pedidosautomaticos.api.service.ShopService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import com.pedidosautomaticos.api.dto.shop.BrandInput;
import jakarta.validation.Valid;
import com.pedidosautomaticos.api.security.Roles;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/shop")
@Tag(name = "Pastelería")
@SecurityRequirement(name = "bearer")
public class ShopController {

    private final ShopService shops;

    public ShopController(ShopService shops) {
        this.shops = shops;
    }

    @GetMapping
    @Operation(summary = "La pastelería de quien entró, con su marca y el slug de su link para clientes")
    public ShopResponse mine() {
        return shops.mine();
    }

    @PreAuthorize(Roles.OWNER_ONLY)
    @PutMapping("/brand")
    @Operation(summary = "Cambia el nombre, el link, el color y el logo. Solo la dueña (403 si no); 409 si otra pastelería ya usa el link")
    public ShopResponse updateBrand(@Valid @RequestBody BrandInput input) {
        return shops.updateBrand(input);
    }

    @PreAuthorize(Roles.OWNER_ONLY)
    @PostMapping("/setup-complete")
    @Operation(summary = "Marca la configuración inicial como terminada. Solo la dueña (403 si no). Repetirla no cambia nada")
    public ShopResponse completeSetup() {
        return shops.completeSetup();
    }
}
