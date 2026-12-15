package com.pedidosautomaticos.api.mcp;

import com.pedidosautomaticos.api.dto.order.DeliveryDto;
import com.pedidosautomaticos.api.dto.order.HomeDeliveryDto;
import com.pedidosautomaticos.api.dto.order.OrderLineDto;
import com.pedidosautomaticos.api.dto.order.OrderResponse;
import com.pedidosautomaticos.api.dto.order.PaymentResponse;
import com.pedidosautomaticos.api.dto.order.PickupDto;
import com.pedidosautomaticos.api.dto.product.ProductResponse;
import com.pedidosautomaticos.api.dto.request.OrderRequestResponse;
import java.math.BigDecimal;
import java.text.NumberFormat;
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
 * de la pastelería y cada renglón descrito en una línea.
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
            String design,
            String catalogModel,
            BigDecimal estimatedPrice,
            String receivedAt) {
    }

    /**
     * Un producto con sus grupos de opciones y precios, para que el modelo sepa qué nombres usar.
     *
     * @param basePrice el precio de una pieza si ningún grupo define el precio
     */
    public record ProductSummary(String name, String category, BigDecimal basePrice, boolean visibleInLink, List<GroupSummary> groups) {
    }

    /**
     * @param rule en palabras: si es obligatorio, si se escogen varias y si define el precio
     * @param options cada opción con su precio, como "20 personas: $900"
     */
    public record GroupSummary(String name, String rule, List<String> options) {
    }

    /** Los productos y lo que cuesta el envío a domicilio. */
    public record Catalog(List<ProductSummary> products, BigDecimal deliveryFee) {
    }

    /** Un renglón cotizado. */
    public record QuoteLine(String description, int quantity, BigDecimal unitPrice, BigDecimal subtotal) {
    }

    /** La cotización: cada renglón, el envío (cero si pasan por él) y el total. */
    public record Quote(List<QuoteLine> lines, BigDecimal delivery, BigDecimal total) {
    }

    static ProductSummary of(ProductResponse product) {
        return new ProductSummary(
                product.name(),
                product.category(),
                product.basePrice(),
                product.visible(),
                product.groups().stream()
                        .map(group -> new GroupSummary(group.name(), rule(group), group.options().stream()
                                .map(option -> option.name() + ": " + money(option.price()))
                                .toList()))
                        .toList());
    }

    static OrderSummary of(OrderResponse order, ZoneId zone) {
        BigDecimal paid = order.payments().stream().map(PaymentResponse::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
        return new OrderSummary(
                order.id(),
                order.customer().name(),
                order.customer().phone(),
                when(order.deliveryAt(), zone),
                deliveryMethod(order.delivery()),
                lines(order.lines()),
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
                lines(request.lines()),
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

    private static List<String> lines(List<OrderLineDto> lines) {
        return lines.stream().map(Summaries::describe).toList();
    }

    /** "2 × Cupcakes (Sabor: Chocolate, Relleno: Nutella)". */
    static String describe(OrderLineDto line) {
        String options = String.join(", ", line.options().stream().map(option -> option.group() + ": " + option.name()).toList());
        return line.quantity() + " × " + line.productName() + (options.isEmpty() ? "" : " (" + options + ")");
    }

    private static String rule(ProductResponse.Group group) {
        String rule = group.required() ? "obligatorio" : "opcional";
        rule += group.multiple() ? ", se escogen varias" : ", se escoge una";
        return rule + (group.setsPrice() ? ", la opción es el precio de la pieza" : ", cada opción suma su precio");
    }

    static String money(BigDecimal amount) {
        return NumberFormat.getCurrencyInstance(SPANISH).format(amount);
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
