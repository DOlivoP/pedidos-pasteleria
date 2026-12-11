package com.pedidosautomaticos.api.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Borra las fotos que nadie usó. Corre en dos momentos:
 *
 * - Cada noche a las 3:30, hora de la Ciudad de México. @Scheduled hace que Spring llame al método
 *   solo, con la expresión cron "segundo minuto hora día mes día-de-la-semana". Funciona porque
 *   PedidosApplication tiene @EnableScheduling.
 * - Cada vez que la API termina de arrancar (ApplicationReadyEvent). En el plan gratis de Render
 *   la API se duerme tras 15 minutos sin visitas, así que a las 3:30 casi nunca está despierta.
 *   Arrancar sí pasa a diario: con la primera visita del día.
 */
@Component
class PhotoCleanupJob {

    private static final Logger log = LoggerFactory.getLogger(PhotoCleanupJob.class);

    private final PhotoService photos;

    PhotoCleanupJob(PhotoService photos) {
        this.photos = photos;
    }

    @Scheduled(cron = "0 30 3 * * *", zone = "America/Mexico_City")
    @EventListener(ApplicationReadyEvent.class)
    void deleteUnusedPhotos() {
        int deleted = photos.deleteUnused();
        if (deleted > 0) {
            log.info("Se borraron {} fotos sin usar", deleted);
        }
    }
}
