package com.pedidosautomaticos.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZoneId;
import java.util.UUID;

/** Una pastelería. @Entity: cada objeto es una fila de la tabla shops. */
@Entity
@Table(name = "shops")
public class Shop {

    /** El costo de envío con el que empieza una pastelería nueva. */
    public static final BigDecimal DEFAULT_DELIVERY_FEE = BigDecimal.valueOf(80);

    // Hibernate genera el UUID antes de insertar la fila.
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(nullable = false, unique = true, length = 60)
    private String slug;

    @Column(name = "time_zone", nullable = false, length = 60)
    private String timeZone;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    /** El logo, una foto de la tabla photos. Si es null, la app dibuja la inicial del nombre. */
    @Column(name = "logo_photo_id")
    private UUID logoPhotoId;

    /** Los colores con los que la app se pinta para esta pastelería. */
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Palette palette = Palette.DEFAULT;

    /** Lo que cuesta llevar un pedido a domicilio. Pasar por él no cuesta. */
    @Column(name = "delivery_fee", nullable = false, precision = 10, scale = 2)
    private BigDecimal deliveryFee = DEFAULT_DELIVERY_FEE;

    /** Cuándo terminó o saltó la dueña la configuración inicial. Null en una pastelería recién creada. */
    @Column(name = "setup_completed_at")
    private Instant setupCompletedAt;

    protected Shop() {
    }

    public Shop(String name, String slug, ZoneId timeZone) {
        this.name = name;
        this.slug = slug;
        this.timeZone = timeZone.getId();
        this.createdAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public String getSlug() {
        return slug;
    }

    public ZoneId getTimeZone() {
        return ZoneId.of(timeZone);
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public UUID getLogoPhotoId() {
        return logoPhotoId;
    }

    public Palette getPalette() {
        return palette;
    }

    public BigDecimal getDeliveryFee() {
        return deliveryFee;
    }

    public void changeDeliveryFee(BigDecimal deliveryFee) {
        this.deliveryFee = deliveryFee;
    }

    public boolean isSetupCompleted() {
        return setupCompletedAt != null;
    }

    public Instant getSetupCompletedAt() {
        return setupCompletedAt;
    }

    /** Marca la configuración inicial como terminada. Si ya lo estaba, conserva la fecha de la primera vez. */
    public void completeSetup(Instant now) {
        if (setupCompletedAt == null) {
            setupCompletedAt = now;
        }
    }

    /** Cambia la marca. ShopService revisa antes el slug y el logo. */
    public void rebrand(String name, String slug, Palette palette, UUID logoPhotoId) {
        this.name = name;
        this.slug = slug;
        this.palette = palette;
        this.logoPhotoId = logoPhotoId;
    }
}
