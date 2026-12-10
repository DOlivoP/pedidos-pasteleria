package com.pedidosautomaticos.api.security;

import com.pedidosautomaticos.api.model.User;
import java.time.Clock;
import java.time.Instant;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;

/**
 * Crea el JWT que recibe una persona al entrar.
 *
 * Un JWT tiene tres partes separadas por puntos: el header (cómo se firmó), los datos
 * ("claims") y la firma. Los datos van en Base64, no cifrados: cualquiera puede leerlos, así
 * que aquí no va nada secreto. Lo que nadie puede hacer sin la llave es cambiarlos, porque la
 * firma dejaría de coincidir y Spring rechazaría el token.
 */
@Service
public class TokenService {

    /** El claim con el id de la pastelería. "sub" (subject) ya lleva el id de la persona. */
    public static final String SHOP_CLAIM = "shop";
    static final String ISSUER = "pedidos-automaticos";

    private final JwtEncoder encoder;
    private final AuthProperties properties;
    private final Clock clock;

    public TokenService(JwtEncoder encoder, AuthProperties properties, Clock clock) {
        this.encoder = encoder;
        this.properties = properties;
        this.clock = clock;
    }

    public String issue(User user) {
        Instant now = clock.instant();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(ISSUER)
                .subject(user.getId().toString())
                .claim(SHOP_CLAIM, user.getShop().getId().toString())
                .issuedAt(now)
                .expiresAt(now.plus(properties.tokenTtl()))
                .build();
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        return encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
    }
}
