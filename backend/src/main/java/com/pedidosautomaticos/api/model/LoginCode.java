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
 * Un código para entrar que se mandó y todavía no se usa. Guarda el hash del código, nunca el
 * código: así se guardan también las contraseñas.
 */
@Entity
@Table(name = "login_codes")
public class LoginCode {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, unique = true, length = 254)
    private String contact;

    @Column(name = "code_hash", nullable = false, length = 100)
    private String codeHash;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "resend_at", nullable = false)
    private Instant resendAt;

    @Column(nullable = false)
    private int attempts;

    @Column(name = "signup_name", length = 120)
    private String signupName;

    @Column(name = "signup_shop_name", length = 120)
    private String signupShopName;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected LoginCode() {
    }

    public LoginCode(String contact, Instant now) {
        this.contact = contact;
        this.createdAt = now;
    }

    /**
     * Pone un código nuevo. Si ya había uno para este contacto, se reutiliza la misma fila en
     * lugar de borrarla y crear otra, porque la columna contact es única.
     */
    public void renew(String codeHash, Instant expiresAt, Instant resendAt, String signupName, String signupShopName) {
        this.codeHash = codeHash;
        this.expiresAt = expiresAt;
        this.resendAt = resendAt;
        this.attempts = 0;
        this.signupName = signupName;
        this.signupShopName = signupShopName;
    }

    public boolean isExpired(Instant now) {
        return !now.isBefore(expiresAt);
    }

    public boolean canResend(Instant now) {
        return !now.isBefore(resendAt);
    }

    /** Suma un intento fallido y regresa cuántos van. */
    public int failAttempt() {
        attempts += 1;
        return attempts;
    }

    public boolean isSignup() {
        return signupName != null;
    }

    public UUID getId() {
        return id;
    }

    public String getContact() {
        return contact;
    }

    public String getCodeHash() {
        return codeHash;
    }

    public Instant getExpiresAt() {
        return expiresAt;
    }

    public Instant getResendAt() {
        return resendAt;
    }

    public int getAttempts() {
        return attempts;
    }

    public String getSignupName() {
        return signupName;
    }

    public String getSignupShopName() {
        return signupShopName;
    }
}
