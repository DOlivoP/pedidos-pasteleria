package com.pedidosautomaticos.api.service;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;

/**
 * El periodo del Resumen: un día, una semana (de lunes a domingo), un mes o un año.
 *
 * Los periodos se piensan en días de calendario de la pastelería y solo al final se vuelven
 * instantes, con su zona horaria. "El 15 de diciembre" empieza a las 00:00 de Ciudad de México,
 * que son las 06:00 en UTC; si se cortara en UTC, un pedido de las 11 de la noche caería en el
 * día siguiente.
 */
public enum StatsPeriod {
    DAY,
    WEEK,
    MONTH,
    YEAR;

    /** Los días que cubre el periodo que contiene a {@code date}. */
    public Range around(LocalDate date) {
        LocalDate first = switch (this) {
            case DAY -> date;
            case WEEK -> date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            case MONTH -> date.withDayOfMonth(1);
            case YEAR -> date.withDayOfYear(1);
        };
        return new Range(first, next(first));
    }

    private LocalDate next(LocalDate first) {
        return switch (this) {
            case DAY -> first.plusDays(1);
            case WEEK -> first.plusWeeks(1);
            case MONTH -> first.plusMonths(1);
            case YEAR -> first.plusYears(1);
        };
    }

    /**
     * Del día {@code first} (incluido) al día {@code end} (sin incluir). Con el final abierto, un
     * periodo termina justo donde empieza el siguiente y ningún instante cae en los dos.
     */
    public record Range(LocalDate first, LocalDate end) {

        /** El último día que sí cuenta, para mostrarlo: la semana del 15 va "del 14 al 20". */
        public LocalDate last() {
            return end.minusDays(1);
        }

        public Instant from(ZoneId zone) {
            return first.atStartOfDay(zone).toInstant();
        }

        public Instant to(ZoneId zone) {
            return end.atStartOfDay(zone).toInstant();
        }
    }

    /** El periodo anterior del mismo tamaño: el mes antes de diciembre es noviembre completo. */
    public Range before(Range range) {
        return around(range.first().minusDays(1));
    }
}
