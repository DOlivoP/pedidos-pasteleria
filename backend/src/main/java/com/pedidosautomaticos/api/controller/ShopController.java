package com.pedidosautomaticos.api.controller;

import com.pedidosautomaticos.api.dto.shop.ShopResponse;
import com.pedidosautomaticos.api.service.ShopService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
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
    @Operation(summary = "La pastelería de quien entró, con el slug de su link para clientes")
    public ShopResponse mine() {
        return shops.mine();
    }
}
