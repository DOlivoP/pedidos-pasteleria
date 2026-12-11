package com.pedidosautomaticos.api.service;

import java.text.Normalizer;
import java.util.Locale;

/** Convierte un nombre en la parte final de un link: "Pastelería Doña Lupe" queda "pasteleria-dona-lupe". */
public final class Slugs {

    static final int MAX_LENGTH = 50;

    private Slugs() {
    }

    /** Minúsculas, números y guiones sueltos entre palabras: "dona-lupe" sí, "-dona--lupe" no. */
    public static boolean isValid(String slug) {
        return slug != null && slug.length() <= MAX_LENGTH && slug.matches("[a-z0-9]+(-[a-z0-9]+)*");
    }

    public static String from(String name) {
        // NFD separa cada letra de su acento ("í" queda "i" más un acento suelto), y luego se
        // borran los acentos sueltos.
        String plain = Normalizer.normalize(name, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        String slug = plain.toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-|-$", "");
        if (slug.length() > MAX_LENGTH) {
            slug = slug.substring(0, MAX_LENGTH).replaceAll("-$", "");
        }
        return slug.isEmpty() ? "pasteleria" : slug;
    }
}
