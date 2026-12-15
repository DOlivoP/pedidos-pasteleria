package com.pedidosautomaticos.api.dto.order;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * Los datos que se capturan en el formulario del pedido. Los records de crear y de editar
 * la implementan, así el mapeador trabaja con los dos sin repetir código. Los renglones no
 * están aquí porque cada uno los manda distinto: al editar, un renglón puede venir sin cambios.
 */
public interface OrderFields {

    CustomerDto customer();

    String design();

    Instant deliveryAt();

    DeliveryDto delivery();

    BigDecimal totalPrice();
}
