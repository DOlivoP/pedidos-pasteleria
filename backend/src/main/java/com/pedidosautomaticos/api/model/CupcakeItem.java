package com.pedidosautomaticos.api.model;

import jakarta.persistence.DiscriminatorValue;
import jakarta.persistence.Entity;

@Entity
@DiscriminatorValue("CUPCAKE")
public class CupcakeItem extends FlavoredItem {

    protected CupcakeItem() {
    }

    public CupcakeItem(int quantity, String flavor, String filling) {
        super(quantity, flavor, filling);
    }
}
