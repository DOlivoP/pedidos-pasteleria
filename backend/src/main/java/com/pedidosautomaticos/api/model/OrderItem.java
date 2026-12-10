package com.pedidosautomaticos.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.DiscriminatorColumn;
import jakarta.persistence.DiscriminatorType;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Inheritance;
import jakarta.persistence.InheritanceType;
import jakarta.persistence.Table;
import java.util.UUID;

/**
 * Un producto del pedido. Es abstracta: siempre es un pastel, cupcakes o individuales.
 *
 * SINGLE_TABLE guarda las tres subclases en la misma tabla order_items. La columna kind
 * (el "discriminador") le dice a Hibernate qué clase crear al leer cada fila.
 */
@Entity
@Table(name = "order_items")
@Inheritance(strategy = InheritanceType.SINGLE_TABLE)
@DiscriminatorColumn(name = "kind", discriminatorType = DiscriminatorType.STRING, length = 20)
public abstract class OrderItem {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    /** El lugar dentro del pedido. Lo pone Order.addItem. */
    @Column(nullable = false)
    private int position;

    public UUID getId() {
        return id;
    }

    public int getPosition() {
        return position;
    }

    void setPosition(int position) {
        this.position = position;
    }
}
