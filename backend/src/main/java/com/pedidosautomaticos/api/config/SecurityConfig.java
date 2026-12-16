package com.pedidosautomaticos.api.config;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import com.pedidosautomaticos.api.security.AuthProperties;
import com.pedidosautomaticos.api.security.ConnectionKeyFilter;
import com.pedidosautomaticos.api.security.ProblemAuthenticationEntryPoint;
import com.pedidosautomaticos.api.security.RateLimitProperties;
import com.pedidosautomaticos.api.security.UserAuthenticationConverter;
import com.pedidosautomaticos.api.service.ConnectionKeyService;
import java.time.Clock;
import java.time.Duration;
import java.util.Base64;
import java.util.List;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.AnonymousAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

/**
 * Las reglas de seguridad de la API.
 *
 * Spring Security revisa cada petición con una cadena de filtros que corre antes de llegar al
 * controlador. Aquí se dice qué rutas están abiertas, que todas las demás piden un JWT válido
 * en el header Authorization, y qué responder cuando falta.
 *
 * Hay dos cadenas. La del servidor MCP atiende solo /mcp y pide una llave de conexión. La
 * general atiende todo lo demás con el JWT de la app.
 */
@Configuration
// Activa @PreAuthorize: las reglas de rol se escriben junto al endpoint que protegen.
@EnableMethodSecurity
@EnableConfigurationProperties({AuthProperties.class, RateLimitProperties.class})
public class SecurityConfig {

    /** El servidor MCP (ver mcp/PedidosTools). */
    private static final String[] MCP_PATHS = {"/mcp", "/mcp/**"};

    /** Rutas que se usan sin sesión: entrar, crear cuenta, la salud de la API y Swagger. */
    private static final String[] PUBLIC_PATHS = {
        "/api/auth/signup", "/api/auth/code", "/api/auth/verify", "/api/auth/login", "/api/auth/password",
        // El link para clientes: la pastelería y su formulario.
        "/api/public/**",
        "/api/health",
        "/swagger-ui.html", "/swagger-ui/**", "/v3/api-docs/**",
        // Spring reenvía aquí algunos errores; sin abrirla, un error se volvería un 401.
        "/error",
    };

    /**
     * La cadena del servidor MCP. Corre antes que la general (@Order(1)) y solo para /mcp. Ahí no
     * se usa el JWT de la app sino la llave de conexión, que dura hasta que la dueña la borra.
     * Lo demás es igual: sin cookies, sin sesión en el servidor y el mismo 401.
     */
    @Bean
    @Order(1)
    SecurityFilterChain mcpFilterChain(
            HttpSecurity http, ProblemAuthenticationEntryPoint entryPoint, ConnectionKeyService keys) throws Exception {
        http
                .securityMatcher(MCP_PATHS)
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
                .addFilterBefore(new ConnectionKeyFilter(keys), AnonymousAuthenticationFilter.class)
                .exceptionHandling(errors -> errors.authenticationEntryPoint(entryPoint));
        return http.build();
    }

    @Bean
    SecurityFilterChain securityFilterChain(
            HttpSecurity http, ProblemAuthenticationEntryPoint entryPoint, UserAuthenticationConverter userConverter) throws Exception {
        http
                // CSRF protege a las apps que se autentican con cookies, que el navegador manda
                // solo. Esta API recibe el token en un header que la app pone a mano, y otra
                // página no puede hacer que el navegador lo agregue. Por eso no hace falta.
                .csrf(AbstractHttpConfigurer::disable)
                // CORS: deja que la app, publicada en otro dominio, llame a la API desde el navegador.
                // Usa el bean corsConfigurationSource de abajo.
                .cors(Customizer.withDefaults())
                // Sin sesión en el servidor: cada petición trae su token y se revisa sola.
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(PUBLIC_PATHS).permitAll()
                        // Ver una foto: las del catálogo visible son públicas. PhotoService revisa
                        // la sesión para las demás.
                        .requestMatchers(HttpMethod.GET, "/api/photos/*").permitAll()
                        .anyRequest().authenticated())
                // "Resource server" es el nombre de OAuth2 para una API que recibe tokens. Spring
                // lee el header "Authorization: Bearer <token>", revisa la firma y que no haya
                // vencido, y deja los datos del token en el SecurityContext.
                .oauth2ResourceServer(oauth -> oauth
                        // Después de revisar la firma, busca a la persona en la base para saber su rol.
                        .jwt(jwt -> jwt.jwtAuthenticationConverter(userConverter))
                        .authenticationEntryPoint(entryPoint))
                .exceptionHandling(errors -> errors.authenticationEntryPoint(entryPoint));
        return http.build();
    }

    /**
     * Los dominios desde donde el navegador puede llamar a la API. Sin CORS, el navegador bloquea
     * las respuestas que vienen de otro dominio: la app vive en pages.dev y la API en onrender.com.
     * En desarrollo es la app de Vite (application-dev.properties): su proxy cambia el Host de la
     * petición al de la API, y para la API el navegador viene de otro origen.
     *
     * No hace falta permitir cookies (allowCredentials): el token viaja en el header Authorization.
     */
    @Bean
    CorsConfigurationSource corsConfigurationSource(@Value("${pedidos.cors.allowed-origins:}") List<String> allowedOrigins) {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOrigins(allowedOrigins.stream().map(String::trim).filter(origin -> !origin.isEmpty()).toList());
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE"));
        config.setAllowedHeaders(List.of("Authorization", "Content-Type"));
        // El navegador recuerda la respuesta del preflight (OPTIONS) una hora y no la repite en cada petición.
        config.setMaxAge(Duration.ofHours(1));
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", config);
        return source;
    }

    /**
     * La llave con la que se firman los tokens (HMAC con SHA-256). La misma llave firma y
     * revisa, así que nunca sale del servidor.
     */
    @Bean
    SecretKey jwtKey(AuthProperties properties) {
        String secret = properties.jwtSecret();
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException("Falta JWT_SECRET en el .env. Revisa .env.example para generar uno.");
        }
        byte[] bytes = Base64.getDecoder().decode(secret.trim());
        // HS256 pide una llave de al menos 256 bits.
        if (bytes.length < 32) {
            throw new IllegalStateException("JWT_SECRET es muy corto: necesita al menos 32 bytes en Base64.");
        }
        return new SecretKeySpec(bytes, "HmacSHA256");
    }

    @Bean
    JwtEncoder jwtEncoder(SecretKey jwtKey) {
        return new NimbusJwtEncoder(new ImmutableSecret<>(jwtKey));
    }

    @Bean
    JwtDecoder jwtDecoder(SecretKey jwtKey) {
        return NimbusJwtDecoder.withSecretKey(jwtKey).macAlgorithm(MacAlgorithm.HS256).build();
    }

    /** BCrypt guarda los códigos con sal y es lento a propósito, para que adivinar cueste. */
    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    /** La hora actual. Las pruebas ponen un reloj fijo para revisar vencimientos sin esperar. */
    @Bean
    Clock clock() {
        return Clock.systemUTC();
    }
}
