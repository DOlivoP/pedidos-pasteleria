package com.pedidosautomaticos.api.mcp;

import com.pedidosautomaticos.api.dto.order.CakeDto;
import com.pedidosautomaticos.api.dto.order.CupcakeDto;
import com.pedidosautomaticos.api.dto.order.DeliveryDto;
import com.pedidosautomaticos.api.dto.order.HomeDeliveryDto;
import com.pedidosautomaticos.api.dto.order.OrderItemDto;
import com.pedidosautomaticos.api.dto.order.OrderResponse;
import com.pedidosautomaticos.api.dto.order.PaymentResponse;
import com.pedidosautomaticos.api.dto.order.PickupDto;
import com.pedidosautomaticos.api.dto.order.TierDto;
import com.pedidosautomaticos.api.dto.request.OrderRequestResponse;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/**
 * Lo que regresan las herramientas: los pedidos y solicitudes en texto que se lee de corrido.
 *
 * Los DTOs de la API están hechos para la app, que hace sus propias cuentas y formatos. Un modelo
 * de lenguaje trabaja mejor con la cuenta ya hecha (cuánto falta por pagar), la hora en la zona
 * de la pastelería y los productos descritos en una línea.
 */
public final class Summaries {

    private static final Locale SPANISH = Locale.forLanguageTag("es-MX");
    private static final DateTimeFormatter WHEN = DateTimeFormatter.ofPattern("EEEE d 'de' MMMM yyyy, HH:mm", SPANISH);

    private Summaries() {
    }

    /**
     * @param delivery la fecha y hora de entrega en la zona de la pastelería, como "sábado 14 de
     *     diciembre 2026, 16:00".
     * @param remaining lo que falta por pagar: el precio menos los pagos.
     */
    public record OrderSummary(
            UUID id,
            String customer,
            String phone,
            String delivery,
            String deliveryMethod,
            List<String> products,
            List<String> extras,
            String design,
            BigDecimal total,
            BigDecimal paid,
            BigDecimal remaining,
            String status) {
    }

    /** Los pedidos con saldo pendiente y la suma de lo que falta cobrar. */
    public record PendingPayments(List<OrderSummary> orders, BigDecimal totalRemaining) {
    }

    /** Una solicitud del link público que nadie ha revisado. */
    public record RequestSummary(
            UUID id,
            String customer,
            String phone,
            String delivery,
            String deliveryMethod,
            List<String> products,
            List<String> extras,
            String design,
            String catalogModel,
            BigDecimal estimatedPrice,
            String receivedAt) {
    }

    static OrderSummary of(OrderResponse order, ZoneId zone) {
        BigDecimal paid = order.payments().stream().map(PaymentResponse::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
        return new OrderSummary(
                order.id(),
                order.customer().name(),
                order.customer().phone(),
                when(order.deliveryAt(), zone),
                deliveryMethod(order.delivery()),
                products(order.items()),
                order.extras(),
                order.design(),
                order.totalPrice(),
                paid,
                order.totalPrice().subtract(paid),
                status(order.status()));
    }

    static RequestSummary of(OrderRequestResponse request, ZoneId zone) {
        return new RequestSummary(
                request.id(),
                request.customer().name(),
                request.customer().phone(),
                when(request.deliveryAt(), zone),
                deliveryMethod(request.delivery()),
                products(request.items()),
                request.extras(),
                request.design(),
                request.modelName(),
                request.estimatedPrice(),
                when(request.createdAt(), zone));
    }

    static String when(Instant instant, ZoneId zone) {
        return WHEN.format(instant.atZone(zone));
    }

    private static String deliveryMethod(DeliveryDto delivery) {
        return switch (delivery) {
            case PickupDto pickup -> "Pasan por él";
            case HomeDeliveryDto home -> "A domicilio: " + home.address();
        };
    }

    private static List<String> products(List<OrderItemDto> items) {
        return items.stream().map(Summaries::product).toList();
    }

    private static String product(OrderItemDto item) {
        return switch (item) {
            case CakeDto cake -> "Pastel " + ("round".equals(cake.shape()) ? "redondo" : "de plancha")
                    + " para " + cake.people() + " personas, "
                    + (cake.tiers().size() == 1 ? "1 piso: " : cake.tiers().size() + " pisos: ")
                    + String.join("; ", cake.tiers().stream().map(Summaries::tier).toList());
            case CupcakeDto cupcake -> cupcake.quantity() + " cupcakes, " + flavor(cupcake.flavor(), cupcake.filling());
        };
    }

    private static String tier(TierDto tier) {
        return flavor(tier.flavor(), tier.filling());
    }

    private static String flavor(String flavor, String filling) {
        String base = flavor.isBlank() ? "sabor sin definir" : flavor;
        return base + (filling.isBlank() ? " sin relleno" : " con relleno de " + filling);
    }

    private static String status(String status) {
        return switch (status) {
            case "pending" -> "pendiente";
            case "delivered" -> "entregado";
            case "cancelled" -> "cancelado";
            default -> status;
        };
    }
}
