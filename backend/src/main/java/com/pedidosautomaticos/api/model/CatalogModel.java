package com.pedidosautomaticos.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.UUID;
import org.hibernate.annotations.ColumnTransformer;

/**
 * Un modelo del catálogo: un pastel que la pastelería ya hizo, con su foto y lo que lleva. El
 * precio no se guarda; se calcula con la lista de precios, así que siempre está al día.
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

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private DecorationLevel decoration;

    /** Productos y extras como texto JSON, igual que el contenido de una solicitud (CatalogMapper). */
    @Column(nullable = false, columnDefinition = "jsonb")
    @ColumnTransformer(write = "?::jsonb")
    private String content;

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

    public void update(String name, String description, UUID photoId, DecorationLevel decoration, String content, boolean visible) {
        this.name = name;
        this.description = description;
        this.photoId = photoId;
        this.decoration = decoration;
        this.content = content;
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

    public DecorationLevel getDecoration() {
        return decoration;
    }

    public String getContent() {
        return content;
    }

    public boolean isVisible() {
        return visible;
    }

    public int getPosition() {
        return position;
    }
}
