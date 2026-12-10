package com.pedidosautomaticos.api.dto.order;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/**
 * Los datos que se capturan en el formulario del pedido. Los records de crear y de editar
 * la implementan, así el mapeador trabaja con los dos sin repetir código.
 */
public interface OrderFields {

    CustomerDto customer();

    List<OrderItemDto> items();

    String decoration();

    List<String> extras();

    String design();

    Instant deliveryAt();

    DeliveryDto delivery();

    BigDecimal totalPrice();
}
