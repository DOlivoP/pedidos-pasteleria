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
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Un producto que vende la pastelería: un pastel, cupcakes, galletas. Sus opciones van en grupos
 * (Tamaño, Sabor, Relleno...), y los grupos y opciones solo se cambian a través del producto: es
 * la raíz de ese conjunto, como Order lo es de sus renglones y pagos.
 */
@Entity
@Table(name = "products")
public class Product {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "shop_id", nullable = false, updatable = false)
    private UUID shopId;

    @Column(nullable = false, length = 80)
    private String name;

    @Column(nullable = false, length = 40)
    private String category;

    @Column(nullable = false, length = 2000)
    private String description;

    @Column(name = "photo_id")
    private UUID photoId;

    /** El precio de una pieza cuando ningún grupo define el precio. */
    @Column(name = "base_price", nullable = false, precision = 10, scale = 2)
    private BigDecimal basePrice;

    /** Si sale en el link para clientes. */
    @Column(nullable = false)
    private boolean visible;

    @Column(nullable = false)
    private int position;

    // cascade ALL y orphanRemoval: guardar el producto guarda sus grupos, y un grupo que sale de
    // la lista se borra. Los grupos, a su vez, hacen lo mismo con sus opciones.
    @OneToMany(cascade = CascadeType.ALL, orphanRemoval = true)
    @JoinColumn(name = "product_id", nullable = false)
    @OrderBy("position")
    private List<OptionGroup> groups = new ArrayList<>();

    protected Product() {
    }

    public Product(UUID shopId, int position) {
        this.shopId = shopId;
        this.position = position;
    }

    /** Un grupo como lo manda la app. Sin id es nuevo; con id, cambia el grupo que ya existía. */
    public record GroupDraft(UUID id, String name, boolean required, boolean multiple, boolean setsPrice, List<OptionDraft> options) {
    }

    /** Una opción como la manda la app. Igual que el grupo: sin id es nueva. */
    public record OptionDraft(UUID id, String name, BigDecimal price) {
    }

    public void update(String name, String category, String description, UUID photoId, BigDecimal basePrice, boolean visible) {
        this.name = name;
        this.category = category;
        this.description = description;
        this.photoId = photoId;
        this.basePrice = basePrice;
        this.visible = visible;
    }

    /**
     * Deja los grupos como vienen en la lista. Los que traen id se cambian en su lugar, así sus
     * opciones conservan el id y los modelos del catálogo que las usan no se rompen. Los que no
     * vienen se borran (orphanRemoval). ProductService ya revisó que cada id sea de este producto.
     */
    public void replaceGroups(List<GroupDraft> drafts) {
        List<OptionGroup> next = new ArrayList<>();
        for (GroupDraft draft : drafts) {
            OptionGroup group = draft.id() == null ? new OptionGroup() : findGroup(draft.id()).orElseThrow();
            group.update(draft.name(), draft.required(), draft.multiple(), draft.setsPrice(), next.size(), draft.options());
            next.add(group);
        }
        // Se cambia el contenido de la misma lista: Hibernate la vigila para saber qué borrar.
        groups.clear();
        groups.addAll(next);
    }

    /** Para intercambiar lugares con otro producto (ProductService.move). */
    public void moveTo(int position) {
        this.position = position;
    }

    public Optional<OptionGroup> findGroup(UUID groupId) {
        return groups.stream().filter(group -> groupId.equals(group.getId())).findFirst();
    }

    public UUID getId() {
        return id;
    }

    public UUID getShopId() {
        return shopId;
    }

    public String getName() {
        return name;
    }

    public String getCategory() {
        return category;
    }

    public String getDescription() {
        return description;
    }

    public UUID getPhotoId() {
        return photoId;
    }

    public BigDecimal getBasePrice() {
        return basePrice;
    }

    public boolean isVisible() {
        return visible;
    }

    public int getPosition() {
        return position;
    }

    public List<OptionGroup> getGroups() {
        return List.copyOf(groups);
    }
}
