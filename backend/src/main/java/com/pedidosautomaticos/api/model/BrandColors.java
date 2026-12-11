package com.pedidosautomaticos.api.model;

import java.util.Locale;
import java.util.regex.Pattern;

/**
 * El color principal de la marca y su contraste con el texto blanco, según WCAG 2.1.
 *
 * Los botones llevan texto blanco sobre el color principal. Para que se lean bien (nivel AA),
 * la razón de contraste entre los dos debe ser 4.5 o más. La app hace la misma cuenta en
 * frontend/src/utils/brandRules.ts para avisar antes de guardar.
 */
public final class BrandColors {

    public static final String DEFAULT = "#0f766e";
    public static final double MIN_CONTRAST = 4.5;
    private static final Pattern HEX = Pattern.compile("^#[0-9a-fA-F]{6}$");

    private BrandColors() {
    }

    /** "#0F766E" queda "#0f766e". Regresa null si no es un color "#rrggbb". */
    public static String normalize(String color) {
        if (color == null || !HEX.matcher(color.trim()).matches()) {
            return null;
        }
        return color.trim().toLowerCase(Locale.ROOT);
    }

    /**
     * La razón de contraste contra el blanco: de 1 (blanco sobre blanco) a 21 (blanco sobre negro).
     * La fórmula de WCAG es (L1 + 0.05) / (L2 + 0.05), con L la luminancia de cada color. La
     * luminancia del blanco es 1.
     */
    public static double contrastWithWhite(String color) {
        return (1 + 0.05) / (luminance(color) + 0.05);
    }

    public static boolean readableWithWhite(String color) {
        return contrastWithWhite(color) >= MIN_CONTRAST;
    }

    /**
     * Qué tan claro se ve un color, de 0 (negro) a 1 (blanco). El ojo ve el verde mucho más
     * claro que el azul, por eso cada canal pesa distinto.
     */
    static double luminance(String color) {
        int rgb = Integer.parseInt(color.substring(1), 16);
        double r = channel((rgb >> 16) & 0xFF);
        double g = channel((rgb >> 8) & 0xFF);
        double b = channel(rgb & 0xFF);
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }

    /**
     * Pasa un canal de 0-255 a su valor lineal. Las pantallas guardan los colores con una curva
     * (sRGB); esta fórmula la deshace para poder sumar la luz de los tres canales.
     */
    private static double channel(int value) {
        double c = value / 255.0;
        return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }
}
