package com.pedidosautomaticos.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * Los datos de una foto. El archivo no está aquí: vive en el almacenamiento S3, en storageKey.
 * La base guarda poco y rápido de consultar; el almacenamiento, los bytes.
 */
@Entity
@Table(name = "photos")
public class Photo {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    /** Solo el id: para revisar permisos basta con compararlo, no hace falta cargar la pastelería. */
    @Column(name = "shop_id", nullable = false, updatable = false)
    private UUID shopId;

    @Column(name = "storage_key", nullable = false, updatable = false, length = 200)
    private String storageKey;

    @Column(name = "content_type", nullable = false, updatable = false, length = 20)
    private String contentType;

    @Column(name = "size_bytes", nullable = false, updatable = false)
    private int sizeBytes;

    @Column(nullable = false)
    private boolean attached;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected Photo() {
    }

    public Photo(UUID shopId, String storageKey, String contentType, int sizeBytes, Instant createdAt) {
        this.shopId = shopId;
        this.storageKey = storageKey;
        this.contentType = contentType;
        this.sizeBytes = sizeBytes;
        this.createdAt = createdAt;
    }

    /** Un modelo, pedido o solicitud empezó a usarla: ya no es candidata a la limpieza de la noche. */
    public void attach() {
        this.attached = true;
    }

    public UUID getId() {
        return id;
    }

    public UUID getShopId() {
        return shopId;
    }

    public String getStorageKey() {
        return storageKey;
    }

    public String getContentType() {
        return contentType;
    }

    public int getSizeBytes() {
        return sizeBytes;
    }

    public boolean isAttached() {
        return attached;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
