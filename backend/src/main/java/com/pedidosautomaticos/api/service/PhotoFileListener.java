package com.pedidosautomaticos.api.service;

import com.pedidosautomaticos.api.storage.PhotoStorage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Mantiene el almacenamiento de acuerdo con la base.
 *
 * La base y el almacenamiento son dos sistemas distintos: una transacción de PostgreSQL no puede
 * deshacer un archivo ya subido a S3. Por eso los archivos se borran hasta que se conoce el final
 * de la transacción. @TransactionalEventListener guarda el aviso y llama al método solo en la
 * fase indicada: al confirmarse (AFTER_COMMIT) o al deshacerse (AFTER_ROLLBACK).
 */
@Component
class PhotoFileListener {

    private static final Logger log = LoggerFactory.getLogger(PhotoFileListener.class);

    private final PhotoStorage storage;

    PhotoFileListener(PhotoStorage storage) {
        this.storage = storage;
    }

    /** La foto no llegó a guardarse en la base: su archivo sobra. */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_ROLLBACK)
    void onRollback(PhotoFileEvents.Written event) {
        delete(event.key());
    }

    /** La fila ya se borró de verdad: ahora sí se puede borrar el archivo. */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    void onCommit(PhotoFileEvents.Discarded event) {
        delete(event.key());
    }

    /**
     * Si el almacenamiento falla aquí, la transacción ya terminó y no hay nada que deshacer. Queda
     * un archivo sin fila, que ocupa espacio pero nadie puede ver; se anota en el log.
     */
    private void delete(String key) {
        try {
            storage.delete(key);
        } catch (RuntimeException e) {
            log.warn("No se pudo borrar el archivo {}", key, e);
        }
    }
}
