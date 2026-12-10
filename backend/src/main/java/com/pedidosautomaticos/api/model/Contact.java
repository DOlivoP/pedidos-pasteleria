package com.pedidosautomaticos.api.model;

import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * Con qué entra una persona: su correo o su celular, escritos en el mismo campo. Las mismas
 * reglas que usa la app (frontend/src/utils/contact.ts), para que los dos lados lo entiendan
 * igual: el correo en minúsculas y el teléfono como 10 dígitos.
 */
public record Contact(Kind kind, String value) {

    public enum Kind {
        EMAIL,
        PHONE
    }

    private static final Pattern EMAIL = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$");
    private static final Pattern PHONE_CHARS = Pattern.compile("^[\\d\\s()+-]*$");

    /** Regresa el contacto limpio, o vacío si el texto no parece correo ni teléfono. */
    public static Optional<Contact> parse(String text) {
        if (text == null) {
            return Optional.empty();
        }
        String trimmed = text.trim();
        if (trimmed.contains("@")) {
            String email = trimmed.toLowerCase(Locale.ROOT);
            return EMAIL.matcher(email).matches() && email.length() <= 254
                    ? Optional.of(new Contact(Kind.EMAIL, email))
                    : Optional.empty();
        }
        if (!PHONE_CHARS.matcher(trimmed).matches()) {
            return Optional.empty();
        }
        String digits = trimmed.replaceAll("\\D", "");
        // Acepta el número con la clave de México al inicio (+52 o 52).
        if (digits.length() == 12 && digits.startsWith("52")) {
            digits = digits.substring(2);
        }
        return digits.length() == 10 ? Optional.of(new Contact(Kind.PHONE, digits)) : Optional.empty();
    }

    public boolean isEmail() {
        return kind == Kind.EMAIL;
    }

    /** Cómo se muestra: el correo tal cual y el teléfono en grupos de 2, 4 y 4. */
    public String display() {
        if (isEmail()) {
            return value;
        }
        return value.substring(0, 2) + " " + value.substring(2, 6) + " " + value.substring(6);
    }

    /** "ese correo" o "ese teléfono", para armar mensajes. */
    public String describe() {
        return isEmail() ? "ese correo" : "ese teléfono";
    }
}
