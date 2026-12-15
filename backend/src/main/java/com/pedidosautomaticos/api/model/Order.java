package com.pedidosautomaticos.api.model;

import jakarta.persistence.CascadeType;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Un pedido. Es la raíz de todo lo que cuelga de él: sus renglones, pagos y fotos se
 * guardan y se borran junto con el pedido, y solo se cambian con sus métodos.
 *
 * La clase se llama Order, pero la tabla es orders porque ORDER es palabra reservada de SQL.
 */
@Entity
@Table(name = "orders")
public class Order {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "shop_id", nullable = false, updatable = false)
    private Shop shop;

    @Embedded
    private Customer customer;

    @Column(nullable = false, length = 2000)
    private String design;

    @Column(name = "delivery_at", nullable = false)
    private Instant deliveryAt;

    @Embedded
    private Delivery delivery;

    @Column(name = "total_price", nullable = false, precision = 10, scale = 2)
    private BigDecimal totalPrice;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private OrderStatus status;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "created_by", nullable = false, updatable = false)
    private User createdBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    // Hibernate la sube en cada UPDATE y agrega "WHERE version = ?". Si otra persona guardó
    // antes, no se actualiza ninguna fila y Hibernate lanza un error en lugar de pisar sus cambios.
    @Version
    @Column(nullable = false)
    private long version;

    // Relación de uno a muchos solo en esta dirección: el renglón no sabe de su pedido.
    // cascade ALL: guardar o borrar el pedido guarda o borra sus renglones.
    // orphanRemoval: un renglón que se quita de la lista se borra de la base.
    @OneToMany(cascade = CascadeType.ALL, orphanRemoval = true)
    @JoinColumn(name = "order_id", nullable = false)
    @OrderBy("position")
    private List<OrderLine> lines = new ArrayList<>();

    @OneToMany(cascade = CascadeType.ALL, orphanRemoval = true)
    @JoinColumn(name = "order_id", nullable = false)
    @OrderBy("paidAt")
    private List<Payment> payments = new ArrayList<>();

    /** Las fotos, en el orden en que se agregaron. Agregar o quitar una sube la versión del pedido. */
    @ElementCollection
    @CollectionTable(name = "order_photos", joinColumns = @JoinColumn(name = "order_id"))
    @OrderColumn(name = "position")
    private List<OrderPhoto> photos = new ArrayList<>();

    protected Order() {
    }

    public Order(
            Shop shop,
            Customer customer,
            String design,
            Instant deliveryAt,
            Delivery delivery,
            BigDecimal totalPrice,
            User createdBy) {
        this.shop = shop;
        this.customer = customer;
        this.design = design;
        this.deliveryAt = deliveryAt;
        this.delivery = delivery;
        this.totalPrice = totalPrice;
        this.createdBy = createdBy;
        this.status = OrderStatus.PENDING;
        this.createdAt = Instant.now();
    }

    /** Agrega un renglón al final del pedido. */
    public void addLine(OrderLine line) {
        line.setPosition(lines.size());
        lines.add(line);
    }

    /** Un renglón de este pedido, para conservarlo tal cual al editar. */
    public Optional<OrderLine> findLine(UUID lineId) {
        return lines.stream().filter(line -> lineId.equals(line.getId())).findFirst();
    }

    public void addPayment(Payment payment) {
        payments.add(payment);
    }

    /** Lo que ya pagaron, sumando todos los pagos. */
    public BigDecimal paidSoFar() {
        return payments.stream().map(Payment::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    /** Lo que falta por pagar. */
    public BigDecimal remaining() {
        return totalPrice.subtract(paidSoFar());
    }

    /**
     * Reemplaza los datos del formulario. Los renglones que ya no vienen se quitan de la lista;
     * por orphanRemoval, Hibernate borra sus filas al guardar. Los que vienen de este mismo pedido
     * se conservan con su id. Los pagos no cambian.
     */
    public void update(
            Customer customer,
            String design,
            Instant deliveryAt,
            Delivery delivery,
            BigDecimal totalPrice,
            List<OrderLine> newLines) {
        this.customer = customer;
        this.design = design;
        this.deliveryAt = deliveryAt;
        this.delivery = delivery;
        this.totalPrice = totalPrice;
        lines.clear();
        newLines.forEach(this::addLine);
    }

    public void changeStatus(OrderStatus status) {
        this.status = status;
    }

    public void changeDesign(String design) {
        this.design = design;
    }

    public UUID getId() {
        return id;
    }

    public Shop getShop() {
        return shop;
    }

    public Customer getCustomer() {
        return customer;
    }

    public String getDesign() {
        return design;
    }

    public Instant getDeliveryAt() {
        return deliveryAt;
    }

    public Delivery getDelivery() {
        return delivery;
    }

    public BigDecimal getTotalPrice() {
        return totalPrice;
    }

    public OrderStatus getStatus() {
        return status;
    }

    public User getCreatedBy() {
        return createdBy;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public long getVersion() {
        return version;
    }

    public List<OrderLine> getLines() {
        return List.copyOf(lines);
    }

    public List<Payment> getPayments() {
        return List.copyOf(payments);
    }

    public void addPhoto(UUID photoId, PhotoKind kind) {
        photos.add(new OrderPhoto(photoId, kind));
    }

    /** Quita la foto. Regresa false si el pedido no la tenía. */
    public boolean removePhoto(UUID photoId) {
        return photos.removeIf(photo -> photo.photoId().equals(photoId));
    }

    public List<OrderPhoto> getPhotos() {
        return List.copyOf(photos);
    }
}
