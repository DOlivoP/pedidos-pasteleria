package com.pedidosautomaticos.api.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import org.junit.jupiter.api.Test;

/** Pruebas sin Spring ni base de datos: el periodo y el porcentaje son cuentas de Java puras. */
class StatsPeriodTest {

    private static final ZoneId MEXICO = ZoneId.of("America/Mexico_City");

    @Test
    void laSemanaVaDeLunesADomingo() {
        // El martes 15 de diciembre de 2026 está en la semana del lunes 14 al domingo 20.
        StatsPeriod.Range week = StatsPeriod.WEEK.around(LocalDate.of(2026, 12, 15));
        assertThat(week.first()).isEqualTo(LocalDate.of(2026, 12, 14));
        assertThat(week.last()).isEqualTo(LocalDate.of(2026, 12, 20));
        // Un domingo es el último día de su semana, no el primero de la siguiente.
        assertThat(StatsPeriod.WEEK.around(LocalDate.of(2026, 12, 20)).first()).isEqualTo(LocalDate.of(2026, 12, 14));
    }

    @Test
    void elMesYElAnoEmpiezanEnSuPrimerDia() {
        StatsPeriod.Range february = StatsPeriod.MONTH.around(LocalDate.of(2028, 2, 10));
        assertThat(february.first()).isEqualTo(LocalDate.of(2028, 2, 1));
        assertThat(february.last()).isEqualTo(LocalDate.of(2028, 2, 29));
        assertThat(StatsPeriod.YEAR.around(LocalDate.of(2026, 12, 15)).first()).isEqualTo(LocalDate.of(2026, 1, 1));
        assertThat(StatsPeriod.DAY.around(LocalDate.of(2026, 12, 15)).last()).isEqualTo(LocalDate.of(2026, 12, 15));
    }

    @Test
    void elPeriodoAnteriorEsDelMismoTamano() {
        StatsPeriod.Range march = StatsPeriod.MONTH.around(LocalDate.of(2026, 3, 31));
        StatsPeriod.Range february = StatsPeriod.MONTH.before(march);
        assertThat(february.first()).isEqualTo(LocalDate.of(2026, 2, 1));
        assertThat(february.last()).isEqualTo(LocalDate.of(2026, 2, 28));
        assertThat(StatsPeriod.WEEK.before(StatsPeriod.WEEK.around(LocalDate.of(2026, 12, 15))).first())
                .isEqualTo(LocalDate.of(2026, 12, 7));
    }

    @Test
    void elDiaEmpiezaALaMedianocheDeLaPasteleria() {
        StatsPeriod.Range day = StatsPeriod.DAY.around(LocalDate.of(2026, 12, 15));
        // Ciudad de México está en UTC-6 todo el año: medianoche allá son las 06:00 en UTC.
        assertThat(day.from(MEXICO)).isEqualTo(Instant.parse("2026-12-15T06:00:00Z"));
        assertThat(day.to(MEXICO)).isEqualTo(Instant.parse("2026-12-16T06:00:00Z"));
    }

    @Test
    void elCambioSeRedondeaYSinPeriodoAnteriorNoHayPorcentaje() {
        assertThat(StatsService.changePercent(new BigDecimal("1340"), new BigDecimal("1000"))).isEqualTo(34);
        assertThat(StatsService.changePercent(new BigDecimal("500"), new BigDecimal("1000"))).isEqualTo(-50);
        assertThat(StatsService.changePercent(new BigDecimal("980"), new BigDecimal("300"))).isEqualTo(227);
        assertThat(StatsService.changePercent(new BigDecimal("980"), BigDecimal.ZERO)).isNull();
    }
}
