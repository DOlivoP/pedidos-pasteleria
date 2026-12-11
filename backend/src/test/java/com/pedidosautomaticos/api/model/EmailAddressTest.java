package com.pedidosautomaticos.api.model;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** Las mismas reglas que la app: si aquí cambian, también en frontend/src/utils/email.ts. */
class EmailAddressTest {

    @Test
    void limpiaElCorreo() {
        assertThat(EmailAddress.parse("  Ana@Ejemplo.COM ")).contains(new EmailAddress("ana@ejemplo.com"));
    }

    @Test
    void rechazaLoQueNoEsCorreo() {
        assertThat(EmailAddress.parse("ana@ejemplo")).isEmpty();
        assertThat(EmailAddress.parse("ana ejemplo@correo.com")).isEmpty();
        assertThat(EmailAddress.parse("55 1234 5678")).isEmpty();
        assertThat(EmailAddress.parse("Ana")).isEmpty();
        assertThat(EmailAddress.parse(null)).isEmpty();
    }

    @Test
    void rechazaUnCorreoDemasiadoLargo() {
        assertThat(EmailAddress.parse("a".repeat(250) + "@ej.com")).isEmpty();
    }
}
