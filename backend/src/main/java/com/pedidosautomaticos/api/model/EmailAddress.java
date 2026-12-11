package com.pedidosautomaticos.api.model;

import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * El correo con el que entra una persona, ya limpio: sin espacios y en minúsculas. Usa las
 * mismas reglas que la app (frontend/src/utils/email.ts) para que los dos lados lo entiendan
 * igual. Ana@Ejemplo.com y ana@ejemplo.com son la misma cuenta.
 */
public record EmailAddress(String value) {

    private static final Pattern EMAIL = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$");

    /** El largo máximo que permite el estándar de correo (RFC 5321). */
    private static final int MAX_LENGTH = 254;

    /** Regresa el correo limpio, o vacío si el texto no parece un correo. */
    public static Optional<EmailAddress> parse(String text) {
        if (text == null) {
            return Optional.empty();
        }
        String email = text.trim().toLowerCase(Locale.ROOT);
        return EMAIL.matcher(email).matches() && email.length() <= MAX_LENGTH
                ? Optional.of(new EmailAddress(email))
                : Optional.empty();
    }

    @Override
    public String toString() {
        return value;
    }
}
