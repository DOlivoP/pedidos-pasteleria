package com.pedidosautomaticos.api.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import org.junit.jupiter.api.Test;

class BrandColorsTest {

    @Test
    void losExtremosDanUnoYVeintiuno() {
        assertThat(BrandColors.contrastWithWhite("#ffffff")).isCloseTo(1.0, within(0.001));
        assertThat(BrandColors.contrastWithWhite("#000000")).isCloseTo(21.0, within(0.001));
    }

    @Test
    void elGrisDeLaOrillaAA() {
        // #767676 es el gris más claro que pasa AA con texto blanco; #777777 ya no pasa.
        assertThat(BrandColors.contrastWithWhite("#767676")).isCloseTo(4.54, within(0.01));
        assertThat(BrandColors.readableWithWhite("#767676")).isTrue();
        assertThat(BrandColors.readableWithWhite("#777777")).isFalse();
    }

    @Test
    void elColorPorDefectoPasa() {
        assertThat(BrandColors.readableWithWhite(BrandColors.DEFAULT)).isTrue();
    }

    @Test
    void normalizaAMinusculasYRechazaLoQueNoEsColor() {
        assertThat(BrandColors.normalize(" #0F766E ")).isEqualTo("#0f766e");
        assertThat(BrandColors.normalize("0f766e")).isNull();
        assertThat(BrandColors.normalize("#fff")).isNull();
        assertThat(BrandColors.normalize("red")).isNull();
        assertThat(BrandColors.normalize(null)).isNull();
    }
}
