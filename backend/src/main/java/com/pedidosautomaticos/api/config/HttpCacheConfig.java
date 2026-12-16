package com.pedidosautomaticos.api.config;

import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.filter.ShallowEtagHeaderFilter;

/**
 * La app pregunta por la bandeja de solicitudes cada minuto. Este filtro saca un hash de la
 * respuesta y lo manda como ETag. Si el navegador ya tiene esa misma versión, responde 304 sin
 * cuerpo. La consulta sí se hace, pero la lista no viaja otra vez.
 */
@Configuration
public class HttpCacheConfig {

    @Bean
    public FilterRegistrationBean<ShallowEtagHeaderFilter> requestsEtagFilter() {
        FilterRegistrationBean<ShallowEtagHeaderFilter> registration = new FilterRegistrationBean<>(new ShallowEtagHeaderFilter());
        registration.addUrlPatterns("/api/requests");
        return registration;
    }
}
