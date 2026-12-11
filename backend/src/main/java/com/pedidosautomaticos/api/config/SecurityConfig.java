package com.pedidosautomaticos.api.config;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import com.pedidosautomaticos.api.security.AuthProperties;
import com.pedidosautomaticos.api.security.ProblemAuthenticationEntryPoint;
import com.pedidosautomaticos.api.security.RateLimitProperties;
import com.pedidosautomaticos.api.security.UserAuthenticationConverter;
import java.time.Clock;
import java.util.Base64;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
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

/**
 * Las reglas de seguridad de la API.
 *
 * Spring Security revisa cada petición con una cadena de filtros que corre antes de llegar al
 * controlador. Aquí se dice qué rutas están abiertas, que todas las demás piden un JWT válido
 * en el header Authorization, y qué responder cuando falta.
 */
@Configuration
// Activa @PreAuthorize: las reglas de rol se escriben junto al endpoint que protegen.
@EnableMethodSecurity
@EnableConfigurationProperties({AuthProperties.class, RateLimitProperties.class})
public class SecurityConfig {

    /** Rutas que se usan sin sesión: entrar, crear cuenta, la salud de la API y Swagger. */
    private static final String[] PUBLIC_PATHS = {
        "/api/auth/signup", "/api/auth/code", "/api/auth/verify",
        // El link para clientes: la pastelería y su formulario.
        "/api/public/**",
        "/api/health",
        "/swagger-ui.html", "/swagger-ui/**", "/v3/api-docs/**",
        // Spring reenvía aquí algunos errores; sin abrirla, un error se volvería un 401.
        "/error",
    };

    @Bean
    SecurityFilterChain securityFilterChain(
            HttpSecurity http, ProblemAuthenticationEntryPoint entryPoint, UserAuthenticationConverter userConverter) throws Exception {
        http
                // CSRF protege a las apps que se autentican con cookies, que el navegador manda
                // solo. Esta API recibe el token en un header que la app pone a mano, y otra
                // página no puede hacer que el navegador lo agregue. Por eso no hace falta.
                .csrf(AbstractHttpConfigurer::disable)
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
