package com.pedidosautomaticos.api.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Cada noche borra las fotos que nadie usó. @Scheduled hace que Spring llame al método solo, con
 * la expresión cron "segundo minuto hora día mes día-de-la-semana": aquí, todos los días a las
 * 3:30 de la mañana, hora de la Ciudad de México. Funciona porque PedidosApplication tiene
 * @EnableScheduling.
 */
@Component
class PhotoCleanupJob {

    private static final Logger log = LoggerFactory.getLogger(PhotoCleanupJob.class);

    private final PhotoService photos;

    PhotoCleanupJob(PhotoService photos) {
        this.photos = photos;
    }

    @Scheduled(cron = "0 30 3 * * *", zone = "America/Mexico_City")
    void deleteUnusedPhotos() {
        int deleted = photos.deleteUnused();
        if (deleted > 0) {
            log.info("Se borraron {} fotos sin usar", deleted);
        }
    }
}
