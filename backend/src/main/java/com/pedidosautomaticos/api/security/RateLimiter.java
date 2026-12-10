package com.pedidosautomaticos.api.security;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.pedidosautomaticos.api.exception.TooManyRequestsException;
import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import io.github.bucket4j.ConsumptionProbe;
import java.time.Duration;
import java.util.concurrent.TimeUnit;
import org.springframework.stereotype.Component;

/**
 * Limita cuántas veces se usa un endpoint público, por IP o por teléfono.
 *
 * Cada llave ("solicitudes por IP 187.1.2.3") tiene una cubeta de fichas (el algoritmo "token
 * bucket" de Bucket4j). Cada petición gasta una ficha, y las fichas vuelven poco a poco: con 5
 * por hora, regresa una cada 12 minutos. Sin fichas, la API responde 429.
 *
 * Las cubetas viven en memoria, en un caché de Caffeine que olvida las que nadie usa en dos
 * horas y nunca guarda más de 100 mil, para que la memoria no crezca sin límite. Si la API se
 * reinicia, los contadores empiezan de cero (decisión 17).
 */
@Component
public class RateLimiter {

    /** Un límite: su nombre (para armar la llave) y cuántas veces por hora. */
    public record Limit(String name, int perHour) {
    }

    private final Cache<String, Bucket> buckets = Caffeine.newBuilder()
            .expireAfterAccess(Duration.ofHours(2))
            .maximumSize(100_000)
            .build();

    /** Gasta una ficha de la cubeta de esa llave, o lanza TooManyRequestsException si ya no hay. */
    public void check(Limit limit, String key) {
        Bucket bucket = buckets.get(limit.name() + ":" + key, k -> newBucket(limit.perHour()));
        ConsumptionProbe probe = bucket.tryConsumeAndReturnRemaining(1);
        if (!probe.isConsumed()) {
            long minutes = Math.max(1, (long) Math.ceil(probe.getNanosToWaitForRefill() / (double) TimeUnit.MINUTES.toNanos(1)));
            throw new TooManyRequestsException("Hiciste demasiados intentos seguidos. Vuelve a intentarlo en "
                    + minutes + (minutes == 1 ? " minuto." : " minutos."));
        }
    }

    private static Bucket newBucket(int perHour) {
        // refillGreedy: las fichas vuelven repartidas a lo largo de la hora, no todas juntas al final.
        Bandwidth bandwidth = Bandwidth.builder().capacity(perHour).refillGreedy(perHour, Duration.ofHours(1)).build();
        return Bucket.builder().addLimit(bandwidth).build();
    }
}
