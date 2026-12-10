package com.pedidosautomaticos.api.model;

import jakarta.persistence.DiscriminatorValue;
import jakarta.persistence.Entity;

/** Pasteles individuales (una porción cada uno). */
@Entity
@DiscriminatorValue("INDIVIDUAL")
public class IndividualItem extends FlavoredItem {

    protected IndividualItem() {
    }

    public IndividualItem(int quantity, String flavor, String filling) {
        super(quantity, flavor, filling);
    }
}
