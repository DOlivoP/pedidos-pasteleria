package com.pedidosautomaticos.api.security;

/**
 * Responde "¿quién hace esta petición?". Los servicios dependen de esta interfaz y no de una
 * clase concreta: hoy la implementa DemoCurrentUserProvider, y en la Fase 10 otra clase que
 * lea el JWT. Al cambiarla, ningún servicio ni controlador se entera.
 */
public interface CurrentUserProvider {

    CurrentUser get();
}
