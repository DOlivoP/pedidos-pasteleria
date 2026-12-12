package com.pedidosautomaticos.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/**
 * La llave con la que un cliente de IA entra al servidor MCP en nombre de una persona. Como con
 * los códigos de entrada, se guarda el hash y nunca la llave.
 */
@Entity
@Table(name = "connection_keys")
public class ConnectionKey {

    /** Cada cuánto se anota el último uso. Escribir en cada petición sería una escritura de más. */
    private static final Duration USE_PRECISION = Duration.ofHours(1);

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false, updatable = false, unique = true)
    private User user;

    @Column(name = "key_hash", nullable = false, unique = true, length = 64)
    private String keyHash;

    @Column(name = "key_prefix", nullable = false, length = 16)
    private String keyPrefix;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "last_used_at")
    private Instant lastUsedAt;

    protected ConnectionKey() {
    }

    public ConnectionKey(User user, String keyHash, String keyPrefix, Instant now) {
        this.user = user;
        replace(keyHash, keyPrefix, now);
    }

    /** Pone una llave nueva en la misma fila. La anterior deja de servir en ese momento. */
    public void replace(String keyHash, String keyPrefix, Instant now) {
        this.keyHash = keyHash;
        this.keyPrefix = keyPrefix;
        this.createdAt = now;
        this.lastUsedAt = null;
    }

    /** Anota que se usó, a lo más una vez por hora. Regresa true si cambió algo. */
    public boolean markUsed(Instant now) {
        if (lastUsedAt != null && now.isBefore(lastUsedAt.plus(USE_PRECISION))) {
            return false;
        }
        lastUsedAt = now;
        return true;
    }

    public UUID getId() {
        return id;
    }

    public User getUser() {
        return user;
    }

    public String getKeyPrefix() {
        return keyPrefix;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getLastUsedAt() {
        return lastUsedAt;
    }
}
