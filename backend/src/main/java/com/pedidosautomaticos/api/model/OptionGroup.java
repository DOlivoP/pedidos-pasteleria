package com.pedidosautomaticos.api.model;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Un grupo de opciones de un producto, como Tamaño o Relleno. Solo se cambia desde su producto
 * (Product.replaceGroups), por eso su constructor y update no son públicos.
 */
@Entity
@Table(name = "option_groups")
public class OptionGroup {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false)
    private int position;

    @Column(nullable = false, length = 60)
    private String name;

    /** Si hay que escoger al menos una opción. */
    @Column(nullable = false)
    private boolean required;

    /** Si se pueden escoger varias opciones o solo una. */
    @Column(nullable = false)
    private boolean multiple;

    /** Si la opción escogida es el precio completo de la pieza, como el tamaño de un pastel. */
    @Column(name = "sets_price", nullable = false)
    private boolean setsPrice;

    @OneToMany(cascade = CascadeType.ALL, orphanRemoval = true)
    @JoinColumn(name = "group_id", nullable = false)
    @OrderBy("position")
    private List<ProductOption> options = new ArrayList<>();

    // protected y no private: Hibernate crea los objetos con este constructor al leer de la base.
    protected OptionGroup() {
    }

    /** Igual que Product.replaceGroups: las opciones con id se cambian en su lugar y las que faltan se borran. */
    void update(String name, boolean required, boolean multiple, boolean setsPrice, int position, List<Product.OptionDraft> drafts) {
        this.name = name;
        this.required = required;
        this.multiple = multiple;
        this.setsPrice = setsPrice;
        this.position = position;
        List<ProductOption> next = new ArrayList<>();
        for (Product.OptionDraft draft : drafts) {
            ProductOption option = draft.id() == null ? new ProductOption() : findOption(draft.id()).orElseThrow();
            option.update(draft.name(), draft.price(), next.size());
            next.add(option);
        }
        options.clear();
        options.addAll(next);
    }

    public Optional<ProductOption> findOption(UUID optionId) {
        return options.stream().filter(option -> optionId.equals(option.getId())).findFirst();
    }

    public UUID getId() {
        return id;
    }

    public int getPosition() {
        return position;
    }

    public String getName() {
        return name;
    }

    public boolean isRequired() {
        return required;
    }

    public boolean isMultiple() {
        return multiple;
    }

    public boolean isSetsPrice() {
        return setsPrice;
    }

    public List<ProductOption> getOptions() {
        return List.copyOf(options);
    }
}
