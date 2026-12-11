package com.pedidosautomaticos.api.storage;

/** La base dice que la foto existe, pero el archivo no está en el almacenamiento. */
public class StoredFileNotFoundException extends RuntimeException {

    public StoredFileNotFoundException(String key) {
        super("No existe el archivo " + key);
    }
}
