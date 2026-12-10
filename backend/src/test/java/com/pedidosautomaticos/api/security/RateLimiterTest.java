package com.pedidosautomaticos.api.security;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pedidosautomaticos.api.exception.TooManyRequestsException;
import org.junit.jupiter.api.Test;

class RateLimiterTest {

    private final RateLimiter limiter = new RateLimiter();
    private final RateLimiter.Limit threePerHour = new RateLimiter.Limit("prueba", 3);

    @Test
    void dejaPasarHastaElLimiteYLuegoPideEsperar() {
        for (int i = 0; i < 3; i++) {
            limiter.check(threePerHour, "10.0.0.1");
        }

        // Con 3 por hora, la siguiente ficha vuelve en 20 minutos.
        assertThatThrownBy(() -> limiter.check(threePerHour, "10.0.0.1"))
                .isInstanceOf(TooManyRequestsException.class)
                .hasMessage("Hiciste demasiados intentos seguidos. Vuelve a intentarlo en 20 minutos.");
    }

    @Test
    void cadaLlaveTieneSuPropiaCubeta() {
        for (int i = 0; i < 3; i++) {
            limiter.check(threePerHour, "10.0.0.1");
        }

        assertThatCode(() -> limiter.check(threePerHour, "10.0.0.2")).doesNotThrowAnyException();
        // El mismo valor con otro límite tampoco comparte cubeta.
        assertThatCode(() -> limiter.check(new RateLimiter.Limit("otro", 3), "10.0.0.1")).doesNotThrowAnyException();
    }
}
