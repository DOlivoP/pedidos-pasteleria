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
    void usaUnNombreGenericoSiNoQuedaNada() {
        assertThat(Slugs.from("¡¡!!")).isEqualTo("pasteleria");
    }
}
