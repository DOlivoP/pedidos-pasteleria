package com.pedidosautomaticos.api.service;

/**
 * Avisos que PhotoService publica para que PhotoFileListener borre archivos en el momento
 * correcto: cuando ya se sabe si la transacción se guardó o se deshizo.
 */
final class PhotoFileEvents {

    private PhotoFileEvents() {
    }

    /** Se subió o copió un archivo. Si la transacción se deshace, nadie lo va a usar. */
    record Written(String key) {
    }

    /** Se borró la fila de una foto. Cuando la transacción se confirme, sobra el archivo. */
    record Discarded(String key) {
    }
}
