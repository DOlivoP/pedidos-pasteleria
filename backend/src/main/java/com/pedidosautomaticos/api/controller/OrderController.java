package com.pedidosautomaticos.api.controller;

import com.pedidosautomaticos.api.dto.order.CreateOrderRequest;
import com.pedidosautomaticos.api.dto.order.OrderResponse;
import com.pedidosautomaticos.api.dto.order.PaymentRequest;
import com.pedidosautomaticos.api.dto.order.StatusChangeRequest;
import com.pedidosautomaticos.api.dto.order.UnpaidOrdersResponse;
import com.pedidosautomaticos.api.dto.order.UpdateOrderRequest;
import com.pedidosautomaticos.api.service.OrderService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.io.IOException;
import java.net.URI;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * Los endpoints de pedidos. El controlador solo traduce HTTP: lee la petición, llama al
 * servicio y elige el código de respuesta. Las reglas viven en OrderService.
 *
 * @Valid revisa las reglas de Bean Validation del cuerpo. Si alguna falla, el método ni
 * siquiera se llama y GlobalExceptionHandler responde 400.
 */
@RestController
@RequestMapping("/api/orders")
@Tag(name = "Pedidos")
// Todas estas rutas piden el JWT. En Swagger se marcan con un candado.
@SecurityRequirement(name = "bearer")
public class OrderController {

    /** Los resultados de una búsqueda: suficientes para encontrar a un cliente, sin traer la base entera. */
    static final int SEARCH_LIMIT = 50;

    private final OrderService orders;

    public OrderController(OrderService orders) {
        this.orders = orders;
    }

    @GetMapping
    @Operation(summary = "Pedidos con entrega entre dos momentos", description = "from se incluye, to no. Fechas ISO 8601, por ejemplo 2026-12-10T06:00:00Z.")
    public List<OrderResponse> list(@RequestParam Instant from, @RequestParam Instant to) {
        return orders.findBetween(from, to);
    }

    /**
     * La búsqueda de la pantalla Buscar, en todos los pedidos y no solo en los que la app tiene
     * cargados. Es la misma que usa la herramienta search_orders del MCP.
     *
     * Spring prefiere una ruta fija como /search a una con variable como /{id}, así que "search"
     * nunca se confunde con el id de un pedido.
     */
    @GetMapping("/search")
    @Operation(summary = "Busca pedidos por cliente", description = "Por nombre (sin importar mayúsculas) o por parte del teléfono. Del pedido más reciente al más viejo, hasta 50.")
    public List<OrderResponse> search(@RequestParam String q) {
        return orders.searchByCustomer(q, SEARCH_LIMIT);
    }

    @GetMapping("/unpaid")
    @Operation(summary = "Lo que falta por cobrar", description = "Los pedidos pendientes que todavía deben dinero, de cualquier fecha, y la suma de sus saldos.")
    public UnpaidOrdersResponse unpaid() {
        return orders.findUnpaid();
    }

    @GetMapping("/{id}")
    @Operation(summary = "Un pedido")
    public OrderResponse get(@PathVariable UUID id) {
        return orders.find(id);
    }

    /** 201 Created, con la dirección del pedido nuevo en el encabezado Location. */
    @PostMapping
    @Operation(summary = "Crea un pedido, con anticipo opcional")
    public ResponseEntity<OrderResponse> create(@Valid @RequestBody CreateOrderRequest request) {
        OrderResponse created = orders.create(request);
        return ResponseEntity.created(URI.create("/api/orders/" + created.id())).body(created);
    }

    @PutMapping("/{id}")
    @Operation(summary = "Reemplaza los datos del pedido", description = "Responde 409 si version ya no es la del pedido.")
    public OrderResponse update(@PathVariable UUID id, @Valid @RequestBody UpdateOrderRequest request) {
        return orders.update(id, request);
    }

    @PatchMapping("/{id}/status")
    @Operation(summary = "Cambia el estado: pendiente, entregado o cancelado")
    public OrderResponse changeStatus(@PathVariable UUID id, @Valid @RequestBody StatusChangeRequest request) {
        return orders.changeStatus(id, request);
    }

    @PostMapping(value = "/{id}/photos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Sube una foto al pedido", description = "kind es reference (la idea del cliente) o finished (el pastel terminado).")
    public OrderResponse addPhoto(@PathVariable UUID id, @RequestPart("file") MultipartFile file, @RequestParam String kind) throws IOException {
        return orders.addPhoto(id, file.getBytes(), kind);
    }

    @DeleteMapping("/{id}/photos/{photoId}")
    @Operation(summary = "Quita una foto del pedido y la borra")
    public OrderResponse removePhoto(@PathVariable UUID id, @PathVariable UUID photoId) {
        return orders.removePhoto(id, photoId);
    }

    @PostMapping("/{id}/payments")
    @Operation(summary = "Registra un pago", description = "Regresa el pedido completo, con el pago nuevo.")
    public OrderResponse addPayment(@PathVariable UUID id, @Valid @RequestBody PaymentRequest request) {
        return orders.addPayment(id, request);
    }
}
