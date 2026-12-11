package com.pedidosautomaticos.api.service;

import java.util.Optional;

/**
 * Reconoce el tipo de una imagen por sus primeros bytes (su "firma" o "número mágico"). El
 * navegador también manda un tipo, pero lo escribe quien hace la petición y puede mentir; los
 * bytes no.
 */
final class ImageTypes {

    private ImageTypes() {
    }

    static Optional<String> detect(byte[] bytes) {
        // JPEG empieza con FF D8 FF.
        if (startsWith(bytes, 0, 0xFF, 0xD8, 0xFF)) {
            return Optional.of("image/jpeg");
        }
        // PNG empieza con 89 "PNG" 0D 0A 1A 0A.
        if (startsWith(bytes, 0, 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A)) {
            return Optional.of("image/png");
        }
        // WebP es "RIFF", cuatro bytes con el tamaño y luego "WEBP".
        if (startsWith(bytes, 0, 'R', 'I', 'F', 'F') && startsWith(bytes, 8, 'W', 'E', 'B', 'P')) {
            return Optional.of("image/webp");
        }
        return Optional.empty();
    }

    private static boolean startsWith(byte[] bytes, int offset, int... expected) {
        if (bytes.length < offset + expected.length) {
            return false;
        }
        for (int i = 0; i < expected.length; i++) {
            // & 0xFF: en Java los bytes van de -128 a 127, y así se comparan como 0 a 255.
            if ((bytes[offset + i] & 0xFF) != expected[i]) {
                return false;
            }
        }
        return true;
    }
}
