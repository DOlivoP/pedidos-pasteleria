package com.pedidosautomaticos.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;

/**
 * El cliente de un pedido. @Embeddable: en Java es su propia clase, pero sus campos
 * se guardan como columnas de la tabla orders (customer_name, customer_phone, channel).
 */
@Embeddable
public class Customer {

    @Column(name = "customer_name", nullable = false, length = 120)
    private String name;

    @Column(name = "customer_phone", nullable = false, length = 20)
    private String phone;

    // STRING guarda el nombre del valor ("IN_PERSON"). El número de posición se rompería
    // si alguien reordena el enum.
    @Enumerated(EnumType.STRING)
    @Column(name = "channel", nullable = false, length = 20)
    private Channel channel;

    /** JPA necesita un constructor sin argumentos para crear el objeto al leer de la base. */
    protected Customer() {
    }

    public Customer(String name, String phone, Channel channel) {
        this.name = name;
        this.phone = phone;
        this.channel = channel;
    }

    public String getName() {
        return name;
    }

    public String getPhone() {
        return phone;
    }

    public Channel getChannel() {
        return channel;
    }
}
