package com.pedidosautomaticos.api.storage;

/**
 * Dónde viven los archivos de las fotos. Los servicios dependen de esta interfaz, no de S3: las
 * pruebas pueden usar otra implementación, y cambiar de proveedor no toca ningún servicio.
 *
 * Cada archivo se identifica con una llave (su ruta dentro del bucket). Los archivos nunca se
 * modifican: una foto nueva siempre tiene una llave nueva.
 */
public interface PhotoStorage {

    void put(String key, byte[] content, String contentType);

    /** Los bytes del archivo. Lanza StoredFileNotFoundException si no existe. */
    byte[] get(String key);

    void copy(String fromKey, String toKey);

    /** Borra el archivo. Si ya no existía, no pasa nada. */
    void delete(String key);
}
