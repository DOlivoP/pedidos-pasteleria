package com.pedidosautomaticos.api.mail;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class CodeEmailTest {

    @Test
    void elCodigoVaEnElAsuntoYEnLasDosVersiones() {
        CodeEmail email = CodeEmail.of("042917", "Pastelería Doña Lupe", 10);

        assertThat(email.subject()).isEqualTo("042917 es tu código para entrar");
        assertThat(email.text()).contains("Pastelería Doña Lupe", "042917", "Vence en 10 minutos");
        assertThat(email.html()).contains("Pastelería Doña Lupe", "042917", "Vence en 10 minutos");
    }

    @Test
    void elNombreDeLaPasteleriaNoSeVuelveHtml() {
        CodeEmail email = CodeEmail.of("123456", "Pan & <b>Dulce</b>", 10);

        assertThat(email.html()).contains("Pan &amp; &lt;b&gt;Dulce&lt;/b&gt;").doesNotContain("<b>Dulce");
        // El texto simple no es HTML: se queda tal cual.
        assertThat(email.text()).contains("Pan & <b>Dulce</b>");
    }
}
