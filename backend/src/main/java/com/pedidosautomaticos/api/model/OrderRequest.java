package com.pedidosautomaticos.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.ColumnTransformer;

/**
 * Lo que manda un cliente desde el link público. Todavía no es un pedido: la pastelería lo
 * revisa y lo acepta (y entonces se crea el pedido) o lo rechaza.
 */
@Entity
@Table(name = "order_requests")
public class OrderRequest {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "shop_id", nullable = false)
    private Shop shop;

    @Column(name = "customer_name", nullable = false, length = 120)
    private String customerName;

    @Column(name = "customer_phone", nullable = false, length = 20)
    private String customerPhone;

    @Column(name = "delivery_at", nullable = false)
    private Instant deliveryAt;

    @Column(name = "estimated_price", nullable = false, precision = 10, scale = 2)
    private BigDecimal estimatedPrice;

    /**
     * Productos, decoración, extras, diseño y entrega, como texto JSON. Para Java es un String;
     * RequestMapper lo convierte en objetos. @ColumnTransformer agrega "::jsonb" al guardar,
     * porque PostgreSQL no convierte solo un texto en JSONB.
     */
    @Column(nullable = false, columnDefinition = "jsonb")
    @ColumnTransformer(write = "?::jsonb")
    private String content;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private RequestStatus status;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reviewed_by")
    private User reviewedBy;

    @Column(name = "reviewed_at")
    private Instant reviewedAt;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "order_id")
    private Order order;

    /** La foto que subió el cliente, si mandó una. */
    @Column(name = "reference_photo_id")
    private UUID referencePhotoId;

    /**
     * El modelo del catálogo del que partió el cliente. Se guarda también su nombre, porque la
     * pastelería puede borrar el modelo después y la solicitud debe seguir diciendo cuál era.
     */
    @Column(name = "model_id")
    private UUID modelId;

    @Column(name = "model_name", length = 120)
    private String modelName;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Version
    private long version;

    protected OrderRequest() {
    }

    public OrderRequest(
            Shop shop, String customerName, String customerPhone, Instant deliveryAt, BigDecimal estimatedPrice,
            String content, Instant createdAt) {
        this.shop = shop;
        this.customerName = customerName;
        this.customerPhone = customerPhone;
        this.deliveryAt = deliveryAt;
        this.estimatedPrice = estimatedPrice;
        this.content = content;
        this.status = RequestStatus.NEW;
        this.createdAt = createdAt;
    }

    /** El cliente mandó una foto o partió de un modelo. Se llama antes de guardarla. */
    public void setOrigin(UUID referencePhotoId, UUID modelId, String modelName) {
        this.referencePhotoId = referencePhotoId;
        this.modelId = modelId;
        this.modelName = modelName;
    }

    public boolean isNew() {
        return status == RequestStatus.NEW;
    }

    /** La pastelería la aceptó y con ella creó este pedido. */
    public void accept(Order order, User reviewer, Instant now) {
        this.status = RequestStatus.ACCEPTED;
        this.order = order;
        this.reviewedBy = reviewer;
        this.reviewedAt = now;
    }

    public void reject(User reviewer, Instant now) {
        this.status = RequestStatus.REJECTED;
        this.reviewedBy = reviewer;
        this.reviewedAt = now;
    }

    public UUID getId() {
        return id;
    }

    public Shop getShop() {
        return shop;
    }

    public String getCustomerName() {
        return customerName;
    }

    public String getCustomerPhone() {
        return customerPhone;
    }

    public Instant getDeliveryAt() {
        return deliveryAt;
    }

    public BigDecimal getEstimatedPrice() {
        return estimatedPrice;
    }

    public String getContent() {
        return content;
    }

    public RequestStatus getStatus() {
        return status;
    }

    public User getReviewedBy() {
        return reviewedBy;
    }

    public Instant getReviewedAt() {
        return reviewedAt;
    }

    public Order getOrder() {
        return order;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public UUID getReferencePhotoId() {
        return referencePhotoId;
    }

    public UUID getModelId() {
        return modelId;
    }

    public String getModelName() {
        return modelName;
    }

    public long getVersion() {
        return version;
    }
}
