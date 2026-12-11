package com.pedidosautomaticos.api.service;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class SlugsTest {

    @Test
    void quitaAcentosEspaciosYSignos() {
        assertThat(Slugs.from("Pastelería Doña Lupe!")).isEqualTo("pasteleria-dona-lupe");
        assertThat(Slugs.from("  Dulce   & Rico  ")).isEqualTo("dulce-rico");
    }

    @Test
    void cortaLosNombresLargosSinDejarUnGuionAlFinal() {
        String slug = Slugs.from("a".repeat(49) + " bcd");
        assertThat(slug).hasSizeLessThanOrEqualTo(Slugs.MAX_LENGTH).doesNotEndWith("-");
    }

    @Test
    void revisaElFormatoDeUnSlugEscritoAMano() {
        assertThat(Slugs.isValid("dona-lupe")).isTrue();
        assertThat(Slugs.isValid("pasteles2")).isTrue();
        assertThat(Slugs.isValid("Dona-Lupe")).isFalse();
        assertThat(Slugs.isValid("doña")).isFalse();
        assertThat(Slugs.isValid("-dona")).isFalse();
        assertThat(Slugs.isValid("dona--lupe")).isFalse();
        assertThat(Slugs.isValid("dona lupe")).isFalse();
        assertThat(Slugs.isValid("a".repeat(Slugs.MAX_LENGTH + 1))).isFalse();
    }

    @Test
    void usaUnNombreGenericoSiNoQuedaNada() {
        assertThat(Slugs.from("¡¡!!")).isEqualTo("pasteleria");
    }
}
