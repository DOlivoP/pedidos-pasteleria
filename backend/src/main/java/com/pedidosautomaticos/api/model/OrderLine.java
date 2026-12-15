package com.pedidosautomaticos.api.model;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Un renglón del pedido: cuántas piezas de qué producto, con qué opciones. Guarda una copia del
 * nombre y los precios como estaban al hacer el pedido. Si la pastelería cambia el producto
 * después, el pedido sigue diciendo lo que se acordó con el cliente.
 */
@Entity
@Table(name = "order_lines")
public class OrderLine {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    /** El lugar dentro del pedido. Lo pone Order. */
    @Column(nullable = false)
    private int position;

    /** De qué producto salió. Null si el producto ya se borró. */
    @Column(name = "product_id")
    private UUID productId;

    @Column(name = "product_name", nullable = false, length = 80)
    private String productName;

    @Column(nullable = false)
    private int quantity;

    /** El precio de una pieza con sus opciones. Null en los pedidos de antes de los productos. */
    @Column(name = "unit_price", precision = 10, scale = 2)
    private BigDecimal unitPrice;

    @ElementCollection
    @CollectionTable(name = "order_line_options", joinColumns = @JoinColumn(name = "line_id"))
    @OrderColumn(name = "position")
    private List<LineOption> options = new ArrayList<>();

    protected OrderLine() {
    }

    public OrderLine(UUID productId, String productName, int quantity, BigDecimal unitPrice, List<LineOption> options) {
        this.productId = productId;
        this.productName = productName;
        this.quantity = quantity;
        this.unitPrice = unitPrice;
        this.options = new ArrayList<>(options);
    }

    /** Precio por cantidad. Null si el renglón no tiene precio por pieza. */
    public BigDecimal subtotal() {
        return unitPrice == null ? null : unitPrice.multiply(BigDecimal.valueOf(quantity));
    }

    void setPosition(int position) {
        this.position = position;
    }

    public UUID getId() {
        return id;
    }

    public int getPosition() {
        return position;
    }

    public UUID getProductId() {
        return productId;
    }

    public String getProductName() {
        return productName;
    }

    public int getQuantity() {
        return quantity;
    }

    public BigDecimal getUnitPrice() {
        return unitPrice;
    }

    public List<LineOption> getOptions() {
        return List.copyOf(options);
    }
}
