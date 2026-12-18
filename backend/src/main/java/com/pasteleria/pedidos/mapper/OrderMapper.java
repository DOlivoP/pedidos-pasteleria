package com.pasteleria.pedidos.mapper;

import com.pasteleria.pedidos.dto.order.CustomerDto;
import com.pasteleria.pedidos.dto.order.DeliveryDto;
import com.pasteleria.pedidos.dto.order.HomeDeliveryDto;
import com.pasteleria.pedidos.dto.order.OrderLineDto;
import com.pasteleria.pedidos.dto.order.OrderPhotoDto;
import com.pasteleria.pedidos.dto.order.OrderResponse;
import com.pasteleria.pedidos.dto.order.PaymentResponse;
import com.pasteleria.pedidos.dto.order.PickupDto;
import com.pasteleria.pedidos.dto.order.UserSummary;
import com.pasteleria.pedidos.model.Channel;
import com.pasteleria.pedidos.model.Customer;
import com.pasteleria.pedidos.model.Delivery;
import com.pasteleria.pedidos.model.Order;
import com.pasteleria.pedidos.model.OrderLine;
import com.pasteleria.pedidos.model.Payment;
import com.pasteleria.pedidos.model.User;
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
                order.getLines().stream().map(OrderMapper::toDto).toList(),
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
     * nombre para usar sus campos. Como DeliveryDto es sealed, Java sabe que estos dos son
     * todos los casos posibles; si mañana se agrega un tercero, esto deja de compilar.
     */
    public Delivery toDelivery(DeliveryDto dto) {
        return switch (dto) {
            case PickupDto p -> Delivery.pickup();
            case HomeDeliveryDto home -> Delivery.toAddress(home.address().trim());
        };
    }

    private CustomerDto toDto(Customer customer) {
        return new CustomerDto(customer.getName(), customer.getPhone(), ApiEnums.toApi(customer.getChannel()));
    }

    /** Un renglón con su copia del producto. También lo usan las solicitudes, que lo guardan en JSON. */
    public static OrderLineDto toDto(OrderLine line) {
        return new OrderLineDto(
                line.getId(),
                line.getProductId(),
                line.getProductName(),
                line.getQuantity(),
                line.getUnitPrice(),
                line.getOptions().stream()
                        .map(option -> new OrderLineDto.Option(option.getOptionId(), option.getGroupName(), option.getOptionName(), option.getPrice()))
                        .toList());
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
}
