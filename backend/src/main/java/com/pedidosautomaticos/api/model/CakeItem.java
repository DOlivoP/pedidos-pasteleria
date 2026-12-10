package com.pedidosautomaticos.api.model;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.DiscriminatorValue;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import java.util.ArrayList;
import java.util.List;

/** Un pastel: para cuántas personas, la forma y sus pisos. En order_items su kind es CAKE. */
@Entity
@DiscriminatorValue("CAKE")
public class CakeItem extends OrderItem {

    @Column(name = "people")
    private Integer people;

    @Enumerated(EnumType.STRING)
    @Column(name = "shape", length = 10)
    private CakeShape shape;

    // Los pisos no son entidades: no tienen id ni se buscan solos. @ElementCollection los
    // guarda en cake_tiers, y @OrderColumn guarda su orden en la columna position.
    @ElementCollection
    @CollectionTable(name = "cake_tiers", joinColumns = @JoinColumn(name = "item_id"))
    @OrderColumn(name = "position")
    private List<CakeTier> tiers = new ArrayList<>();

    protected CakeItem() {
    }

    public CakeItem(int people, CakeShape shape, List<CakeTier> tiers) {
        this.people = people;
        this.shape = shape;
        this.tiers = new ArrayList<>(tiers);
    }

    public int getPeople() {
        return people;
    }

    public CakeShape getShape() {
        return shape;
    }

    /** Una copia de solo lectura: los pisos se cambian con métodos, no desde fuera. */
    public List<CakeTier> getTiers() {
        return List.copyOf(tiers);
    }
}
