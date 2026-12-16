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
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** Una persona del equipo de una pastelería, con su rol. */
@Entity
@Table(name = "users")
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    // Muchos usuarios pertenecen a una pastelería. LAZY: la pastelería se lee de la base
    // solo si alguien la pide, no cada vez que se carga un usuario.
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "shop_id", nullable = false)
    private Shop shop;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(nullable = false, unique = true, length = 254)
    private String email;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    // STRING guarda el nombre ("OWNER"). Con ORDINAL guardaría la posición (0, 1), y reordenar el
    // enum cambiaría el rol de todos sin que nadie lo note.
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Role role;

    /** Cuándo la quitaron del equipo. null mientras siga en él. */
    @Column(name = "removed_at")
    private Instant removedAt;

    /** El hash de BCrypt de su contraseña. null si nunca creó una y entra solo con código. */
    @Column(name = "password_hash", length = 60)
    private String passwordHash;

    protected User() {
    }

    public User(Shop shop, String name, String email, Role role) {
        this.role = role;
        this.shop = shop;
        this.name = name;
        this.email = email;
        this.createdAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public Shop getShop() {
        return shop;
    }

    public String getName() {
        return name;
    }

    public String getEmail() {
        return email;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Role getRole() {
        return role;
    }

    public boolean isOwner() {
        return role == Role.OWNER;
    }

    public void changeRole(Role role) {
        this.role = role;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public boolean hasPassword() {
        return passwordHash != null;
    }

    /** Guarda el hash, nunca la contraseña. Quien llama ya la pasó por el PasswordEncoder. */
    public void changePassword(String passwordHash) {
        this.passwordHash = passwordHash;
    }

    public boolean isRemoved() {
        return removedAt != null;
    }

    /** Sale del equipo. Su nombre se sigue viendo en los pedidos y pagos que registró. */
    public void remove(Instant now) {
        this.removedAt = now;
    }

    /** Regresa al equipo, por ejemplo si la dueña la vuelve a agregar. */
    public void rejoin(String name, Role role) {
        this.name = name;
        this.role = role;
        this.removedAt = null;
    }
}
