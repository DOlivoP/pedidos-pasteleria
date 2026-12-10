package com.pedidosautomaticos.api.controller;

import com.pedidosautomaticos.api.dto.request.CreatedResponse;
import com.pedidosautomaticos.api.dto.request.PublicRequestInput;
import com.pedidosautomaticos.api.dto.shop.PublicShopResponse;
import com.pedidosautomaticos.api.service.RequestService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** El link para clientes. Estas rutas no piden sesión (ver SecurityConfig). */
@RestController
@RequestMapping("/api/public/shops/{slug}")
@Tag(name = "Link para clientes", description = "Lo que usa el cliente sin cuenta")
public class PublicShopController {

    private final RequestService requests;

    public PublicShopController(RequestService requests) {
        this.requests = requests;
    }

    @GetMapping
    @Operation(summary = "Nombre de la pastelería, lista de precios y modelos visibles")
    public PublicShopResponse shop(@PathVariable String slug) {
        return requests.publicShop(slug);
    }

    /**
     * getRemoteAddr es la IP que abrió la conexión. Detrás de un proxy (como en un hosting) sería
     * la del proxy; al publicar hay que configurar server.forward-headers-strategy para leer la
     * IP real del cliente.
     */
    @PostMapping("/requests")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Manda una solicitud. El precio lo calcula el servidor")
    public CreatedResponse submit(@PathVariable String slug, @Valid @RequestBody PublicRequestInput input, HttpServletRequest http) {
        return requests.submit(slug, input, http.getRemoteAddr());
    }
}
