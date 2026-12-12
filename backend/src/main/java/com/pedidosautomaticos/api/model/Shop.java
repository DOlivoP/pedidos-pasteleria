package com.pedidosautomaticos.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.ZoneId;
import java.util.UUID;

/** Una pastelería. @Entity: cada objeto es una fila de la tabla shops. */
@Entity
@Table(name = "shops")
public class Shop {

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

    /** Color principal en formato "#rrggbb". Con texto blanco encima debe pasar el contraste AA. */
    @Column(name = "primary_color", nullable = false, length = 7)
    private String primaryColor = BrandColors.DEFAULT;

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

    public String getPrimaryColor() {
        return primaryColor;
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

    /** Cambia la marca. ShopService revisa antes el slug, el color y el logo. */
    public void rebrand(String name, String slug, String primaryColor, UUID logoPhotoId) {
        this.name = name;
        this.slug = slug;
        this.primaryColor = primaryColor;
        this.logoPhotoId = logoPhotoId;
    }
}
