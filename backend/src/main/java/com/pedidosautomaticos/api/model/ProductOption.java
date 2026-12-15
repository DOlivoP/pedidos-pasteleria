package com.pedidosautomaticos.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.util.UUID;

/**
 * Una opción de un grupo, como "20 personas" o "Nutella". Es entidad y no @Embeddable porque
 * necesita un id propio: los modelos del catálogo y los renglones de los pedidos la apuntan.
 */
@Entity
@Table(name = "product_options")
public class ProductOption {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false)
    private int position;

    @Column(nullable = false, length = 80)
    private String name;

    /** El precio completo de la pieza si su grupo define el precio; si no, lo que suma. */
    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal price;

    protected ProductOption() {
    }

    void update(String name, BigDecimal price, int position) {
        this.name = name;
        this.price = price;
        this.position = position;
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

    public BigDecimal getPrice() {
        return price;
    }
}
