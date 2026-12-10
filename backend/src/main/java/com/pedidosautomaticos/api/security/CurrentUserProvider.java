package com.pedidosautomaticos.api.security;

/**
 * Responde "¿quién hace esta petición?". Los servicios dependen de esta interfaz y no de una
 * clase concreta. Hoy la implementa JwtCurrentUserProvider, que lee el JWT; en las pruebas se
 * puede reemplazar por un mock sin tocar ningún servicio.
 */
public interface CurrentUserProvider {

    CurrentUser get();
}
