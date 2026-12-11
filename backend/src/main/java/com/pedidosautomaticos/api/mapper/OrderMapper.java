package com.pedidosautomaticos.api.mapper;

import com.pedidosautomaticos.api.dto.order.CakeDto;
import com.pedidosautomaticos.api.dto.order.CupcakeDto;
import com.pedidosautomaticos.api.dto.order.CustomerDto;
import com.pedidosautomaticos.api.dto.order.DeliveryDto;
import com.pedidosautomaticos.api.dto.order.HomeDeliveryDto;
import com.pedidosautomaticos.api.dto.order.IndividualDto;
import com.pedidosautomaticos.api.dto.order.OrderItemDto;
import com.pedidosautomaticos.api.dto.order.OrderPhotoDto;
import com.pedidosautomaticos.api.dto.order.OrderResponse;
import com.pedidosautomaticos.api.dto.order.PaymentResponse;
import com.pedidosautomaticos.api.dto.order.PickupDto;
import com.pedidosautomaticos.api.dto.order.TierDto;
import com.pedidosautomaticos.api.dto.order.UserSummary;
import com.pedidosautomaticos.api.model.CakeItem;
import com.pedidosautomaticos.api.model.CakeShape;
import com.pedidosautomaticos.api.model.CakeTier;
import com.pedidosautomaticos.api.model.Channel;
import com.pedidosautomaticos.api.model.CupcakeItem;
import com.pedidosautomaticos.api.model.Customer;
import com.pedidosautomaticos.api.model.Delivery;
import com.pedidosautomaticos.api.model.IndividualItem;
import com.pedidosautomaticos.api.model.Order;
import com.pedidosautomaticos.api.model.OrderItem;
import com.pedidosautomaticos.api.model.Payment;
import com.pedidosautomaticos.api.model.User;
import java.util.List;
import org.springframework.stereotype.Component;

/**
 * Convierte entre entidades y DTOs. Está escrito a mano (sin MapStruct) para que se vea
 * cada campo. @Component: Spring crea una sola instancia y la inyecta donde se pida.
 */
@Component
public class OrderMapper {

    public OrderResponse toResponse(Order order) {
        return new OrderResponse(
                order.getId(),
                toDto(order.getCustomer()),
                order.getItems().stream().map(this::toDto).toList(),
                ApiEnums.toApi(order.getDecoration()),
                order.getExtras(),
                order.getDesign(),
                order.getDeliveryAt(),
                toDto(order.getDelivery()),
                order.getTotalPrice(),
                order.getPayments().stream().map(this::toDto).toList(),
                order.getPhotos().stream().map(photo -> new OrderPhotoDto(photo.photoId(), ApiEnums.toApi(photo.kind()))).toList(),
                ApiEnums.toApi(order.getStatus()),
                toSummary(order.getCreatedBy()),
                order.getCreatedAt(),
                order.getVersion());
    }

    public Customer toCustomer(CustomerDto dto) {
        return new Customer(dto.name().trim(), dto.phone().trim(), ApiEnums.fromApi(Channel.class, dto.channel(), "el canal"));
    }

    /**
     * Un switch con "patrones": revisa de qué record se trata y, en el mismo paso, le da un
     * nombre para usar sus campos. Como OrderItemDto es sealed, Java sabe que estos tres son
     * todos los casos posibles; si mañana se agrega un cuarto, esto deja de compilar.
     */
    public OrderItem toItem(OrderItemDto dto) {
        return switch (dto) {
            case CakeDto cake -> new CakeItem(
                    cake.people(),
                    ApiEnums.fromApi(CakeShape.class, cake.shape(), "la forma del pastel"),
                    cake.tiers().stream().map(t -> new CakeTier(t.flavor().trim(), t.filling().trim())).toList());
            case CupcakeDto c -> new CupcakeItem(c.quantity(), c.flavor().trim(), c.filling().trim());
            case IndividualDto i -> new IndividualItem(i.quantity(), i.flavor().trim(), i.filling().trim());
        };
    }

    public Delivery toDelivery(DeliveryDto dto) {
        return switch (dto) {
            case PickupDto p -> Delivery.pickup();
            case HomeDeliveryDto home -> Delivery.toAddress(home.address().trim());
        };
    }

    private CustomerDto toDto(Customer customer) {
        return new CustomerDto(customer.getName(), customer.getPhone(), ApiEnums.toApi(customer.getChannel()));
    }

    /** Del lado de las entidades no hay sealed, por eso aquí sí hace falta el caso default. */
    private OrderItemDto toDto(OrderItem item) {
        return switch (item) {
            case CakeItem cake -> new CakeDto(
                    cake.getPeople(),
                    ApiEnums.toApi(cake.getShape()),
                    cake.getTiers().stream().map(t -> new TierDto(t.getFlavor(), t.getFilling())).toList());
            case CupcakeItem c -> new CupcakeDto(c.getQuantity(), c.getFlavor(), c.getFilling());
            case IndividualItem i -> new IndividualDto(i.getQuantity(), i.getFlavor(), i.getFilling());
            default -> throw new IllegalStateException("Tipo de producto sin traducción: " + item.getClass());
        };
    }

    private DeliveryDto toDto(Delivery delivery) {
        return switch (delivery.getMethod()) {
            case PICKUP -> new PickupDto();
            case DELIVERY -> new HomeDeliveryDto(delivery.getAddress());
        };
    }

    private PaymentResponse toDto(Payment payment) {
        return new PaymentResponse(payment.getId(), payment.getAmount(), payment.getPaidAt(), toSummary(payment.getReceivedBy()));
    }

    private UserSummary toSummary(User user) {
        return new UserSummary(user.getId(), user.getName());
    }

    /** Para los extras: quita espacios y descarta los vacíos. */
    public List<String> cleanExtras(List<String> extras) {
        return extras == null ? List.of() : extras.stream().map(String::trim).filter(s -> !s.isEmpty()).toList();
    }
}
