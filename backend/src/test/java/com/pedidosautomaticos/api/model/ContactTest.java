package com.pedidosautomaticos.api.model;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** Las mismas reglas que la app: si aquí cambian, también en frontend/src/utils/contact.ts. */
class ContactTest {

    @Test
    void dejaElCorreoEnMinusculasYSinEspacios() {
        assertThat(Contact.parse("  Ana@Ejemplo.COM ")).contains(new Contact(Contact.Kind.EMAIL, "ana@ejemplo.com"));
    }

    @Test
    void dejaElTelefonoComoDiezDigitosAunqueTraigaLaClaveDeMexico() {
        assertThat(Contact.parse("55 1234 5678")).contains(new Contact(Contact.Kind.PHONE, "5512345678"));
        assertThat(Contact.parse("+52 (55) 1234-5678")).contains(new Contact(Contact.Kind.PHONE, "5512345678"));
    }

    @Test
    void rechazaLoQueNoEsCorreoNiTelefono() {
        assertThat(Contact.parse("ana@ejemplo")).isEmpty();
        assertThat(Contact.parse("55 1234")).isEmpty();
        assertThat(Contact.parse("Ana")).isEmpty();
        assertThat(Contact.parse(null)).isEmpty();
    }

    @Test
    void muestraElTelefonoEnGrupos() {
        assertThat(new Contact(Contact.Kind.PHONE, "5512345678").display()).isEqualTo("55 1234 5678");
    }
}
