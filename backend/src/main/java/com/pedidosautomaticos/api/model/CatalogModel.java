package com.pedidosautomaticos.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.UUID;
import org.hibernate.annotations.ColumnTransformer;

/**
 * Un modelo del catálogo: un trabajo que la pastelería ya hizo, con su foto, el producto que es y
 * las opciones que lleva. El precio no se guarda; se calcula con los precios actuales del
 * producto, así que siempre está al día.
 */
@Entity
@Table(name = "catalog_models")
public class CatalogModel {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "shop_id", nullable = false, updatable = false)
    private UUID shopId;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(nullable = false, length = 2000)
    private String description;

    @Column(name = "photo_id", nullable = false)
    private UUID photoId;

    @Column(name = "product_id", nullable = false)
    private UUID productId;

    /**
     * Los ids de las opciones que lleva, como texto JSON (CatalogMapper lo convierte). Nunca se
     * busca por ellas, así que no necesitan una tabla propia.
     */
    @Column(name = "option_ids", nullable = false, columnDefinition = "jsonb")
    @ColumnTransformer(write = "?::jsonb")
    private String optionIds;

    @Column(nullable = false)
    private boolean visible;

    @Column(nullable = false)
    private int position;

    protected CatalogModel() {
    }

    public CatalogModel(UUID shopId, int position) {
        this.shopId = shopId;
        this.position = position;
    }

    public void update(String name, String description, UUID photoId, UUID productId, String optionIds, boolean visible) {
        this.name = name;
        this.description = description;
        this.photoId = photoId;
        this.productId = productId;
        this.optionIds = optionIds;
        this.visible = visible;
    }

    /** Intercambia su lugar con otro modelo. */
    public void swapPositionWith(CatalogModel other) {
        int mine = this.position;
        this.position = other.position;
        other.position = mine;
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

    public String getDescription() {
        return description;
    }

    public UUID getPhotoId() {
        return photoId;
    }

    public UUID getProductId() {
        return productId;
    }

    public String getOptionIds() {
        return optionIds;
    }

    public boolean isVisible() {
        return visible;
    }

    public int getPosition() {
        return position;
    }
}
