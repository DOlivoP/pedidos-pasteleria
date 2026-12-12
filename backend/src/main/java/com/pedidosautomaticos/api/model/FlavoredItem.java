package com.pedidosautomaticos.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;

/**
 * Un producto que se cuenta por piezas, con un solo sabor y relleno. Hoy solo lo usan los cupcakes.
 * También es abstracta; no tiene valor de kind propio.
 */
@Entity
public abstract class FlavoredItem extends OrderItem {

    @Column(name = "quantity")
    private Integer quantity;

    @Column(name = "flavor", length = 80)
    private String flavor;

    @Column(name = "filling", length = 80)
    private String filling;

    protected FlavoredItem() {
    }

    protected FlavoredItem(int quantity, String flavor, String filling) {
        this.quantity = quantity;
        this.flavor = flavor;
        this.filling = filling;
    }

    public int getQuantity() {
        return quantity;
    }

    public String getFlavor() {
        return flavor;
    }

    public String getFilling() {
        return filling;
    }
}
