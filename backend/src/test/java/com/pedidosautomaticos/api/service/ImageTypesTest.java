package com.pedidosautomaticos.api.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;

class ImageTypesTest {

    private static byte[] bytes(int... values) {
        byte[] result = new byte[values.length];
        for (int i = 0; i < values.length; i++) {
            result[i] = (byte) values[i];
        }
        return result;
    }

    @Test
    void reconoceJpegPngYWebpPorSusPrimerosBytes() {
        assertThat(ImageTypes.detect(bytes(0xFF, 0xD8, 0xFF, 0xE0, 0, 0x10))).contains("image/jpeg");
        assertThat(ImageTypes.detect(bytes(0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0))).contains("image/png");
        assertThat(ImageTypes.detect(bytes('R', 'I', 'F', 'F', 1, 2, 3, 4, 'W', 'E', 'B', 'P', 'V', 'P'))).contains("image/webp");
    }

    @Test
    void rechazaLoQueNoEsUnaImagenAunqueSeLlameFoto() {
        assertThat(ImageTypes.detect("<script>alert(1)</script>".getBytes(StandardCharsets.UTF_8))).isEmpty();
        // Un RIFF que no es WebP (por ejemplo, un audio WAV).
        assertThat(ImageTypes.detect(bytes('R', 'I', 'F', 'F', 1, 2, 3, 4, 'W', 'A', 'V', 'E'))).isEmpty();
    }

    @Test
    void noFallaConArchivosMuyCortos() {
        assertThat(ImageTypes.detect(new byte[0])).isEmpty();
        assertThat(ImageTypes.detect(bytes(0xFF, 0xD8))).isEmpty();
    }
}
