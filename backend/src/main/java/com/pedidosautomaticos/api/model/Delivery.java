package com.pedidosautomaticos.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;

/** Cómo se entrega: pasan por él o se lleva a una dirección. Se guarda dentro de orders. */
@Embeddable
public class Delivery {

    @Enumerated(EnumType.STRING)
    @Column(name = "delivery_method", nullable = false, length = 20)
    private DeliveryMethod method;

    @Column(name = "delivery_address", length = 300)
    private String address;

    protected Delivery() {
    }

    private Delivery(DeliveryMethod method, String address) {
        this.method = method;
        this.address = address;
    }

    public static Delivery pickup() {
        return new Delivery(DeliveryMethod.PICKUP, null);
    }

    public static Delivery toAddress(String address) {
        return new Delivery(DeliveryMethod.DELIVERY, address);
    }

    public DeliveryMethod getMethod() {
        return method;
    }

    public String getAddress() {
        return address;
    }
}
