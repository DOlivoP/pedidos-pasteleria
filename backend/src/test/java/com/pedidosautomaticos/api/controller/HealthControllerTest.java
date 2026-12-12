package com.pedidosautomaticos.api.controller;

import static org.mockito.BDDMockito.given;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.pedidosautomaticos.api.config.SecurityConfig;
import com.pedidosautomaticos.api.security.ProblemAuthenticationEntryPoint;
import com.pedidosautomaticos.api.security.UserAuthenticationConverter;
import com.pedidosautomaticos.api.service.ConnectionKeyService;
import com.pedidosautomaticos.api.service.HealthService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/**
 * @WebMvcTest arranca solo la parte web de Spring (este controlador y la conversión a JSON),
 * sin base de datos. El servicio se reemplaza por uno falso con @MockitoBean, así la prueba
 * decide qué responde y revisa solo lo que hace el controlador.
 */
@WebMvcTest(HealthController.class)
// Con la seguridad de la API, para comprobar que /api/health responde sin sesión.
@Import({SecurityConfig.class, ProblemAuthenticationEntryPoint.class})
class HealthControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private HealthService healthService;

    // SecurityConfig lo pide para leer el rol de la base; /api/health no lo usa.
    @MockitoBean
    private UserAuthenticationConverter userConverter;

    // También lo pide SecurityConfig, para la cadena del servidor MCP.
    @MockitoBean
    private ConnectionKeyService connectionKeys;

    @Test
    void respondeOkCuandoLaBaseContesta() throws Exception {
        given(healthService.isDatabaseUp()).willReturn(true);

        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ok"))
                .andExpect(jsonPath("$.database").value("ok"));
    }

    @Test
    void responde503CuandoLaBaseNoContesta() throws Exception {
        given(healthService.isDatabaseUp()).willReturn(false);

        mockMvc.perform(get("/api/health"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.status").value("error"))
                .andExpect(jsonPath("$.database").value("sin conexión"));
    }
}
