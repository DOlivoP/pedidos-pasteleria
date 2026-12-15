package com.pedidosautomaticos.api.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import com.pedidosautomaticos.api.dto.auth.AuthResponse;
import com.pedidosautomaticos.api.dto.auth.CodeChallengeResponse;
import com.pedidosautomaticos.api.dto.auth.CodeRequest;
import com.pedidosautomaticos.api.dto.auth.SignupRequest;
import com.pedidosautomaticos.api.dto.auth.VerifyRequest;
import com.pedidosautomaticos.api.exception.ConflictException;
import com.pedidosautomaticos.api.exception.InvalidRequestException;
import com.pedidosautomaticos.api.exception.NotFoundException;
import com.pedidosautomaticos.api.exception.TooManyRequestsException;
import com.pedidosautomaticos.api.model.EmailAddress;
import com.pedidosautomaticos.api.model.LoginCode;
import com.pedidosautomaticos.api.model.Role;
import com.pedidosautomaticos.api.model.Shop;
import com.pedidosautomaticos.api.model.User;
import com.pedidosautomaticos.api.repository.LoginCodeRepository;
import com.pedidosautomaticos.api.repository.ShopRepository;
import com.pedidosautomaticos.api.repository.UserRepository;
import com.pedidosautomaticos.api.security.AuthProperties;
import com.pedidosautomaticos.api.security.CodeSender;
import com.pedidosautomaticos.api.security.CurrentUserProvider;
import com.pedidosautomaticos.api.security.TokenService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

/**
 * Las reglas del código para entrar, sin base de datos ni Spring. El reloj es fijo, así una
 * prueba puede "adelantar" el tiempo para revisar los vencimientos sin esperar.
 */
@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-10T18:00:00Z");
    private static final String EMAIL = "ana@ejemplo.com";

    @Mock
    private UserRepository users;

    @Mock
    private ShopRepository shops;

    @Mock
    private ProductService products;

    @Mock
    private LoginCodeRepository codes;

    @Mock
    private CodeSender codeSender;

    @Mock
    private TokenService tokens;

    @Mock
    private CurrentUserProvider currentUser;

    // BCrypt de verdad, con el costo mínimo (4) para que las pruebas sean rápidas.
    private final PasswordEncoder encoder = new BCryptPasswordEncoder(4);

    private AuthService serviceAt(Instant now, boolean exposeCode) {
        return new AuthService(users, shops, products, codes, encoder, codeSender, tokens, currentUser,
                new AuthProperties("no-se-usa", Duration.ofDays(30), exposeCode), Clock.fixed(now, ZoneOffset.UTC));
    }

    private AuthService service() {
        return serviceAt(NOW, false);
    }

    private LoginCode pendingCode(String code, String signupName, String signupShopName) {
        LoginCode pending = new LoginCode(EMAIL, NOW);
        pending.renew(encoder.encode(code), NOW.plus(AuthService.CODE_TTL), NOW.plus(AuthService.RESEND_AFTER),
                signupName, signupShopName);
        return pending;
    }

    private User ana() {
        Shop shop = new Shop("Mi pastelería", "mia", ZoneId.of("America/Mexico_City"));
        return new User(shop, "Ana", EMAIL, Role.OWNER);
    }

    @Test
    void guardaSoloElHashYMandaElCodigo() {
        given(users.findByEmail(EMAIL)).willReturn(Optional.of(ana()));
        given(codes.findByEmail(EMAIL)).willReturn(Optional.empty());

        CodeChallengeResponse response = service().requestLoginCode(new CodeRequest("Ana@Ejemplo.com"));

        ArgumentCaptor<String> sent = ArgumentCaptor.forClass(String.class);
        verify(codeSender).send(eq(new EmailAddress(EMAIL)), sent.capture(), eq(ana().getShop().getName()), eq(AuthService.CODE_TTL));
        ArgumentCaptor<LoginCode> saved = ArgumentCaptor.forClass(LoginCode.class);
        verify(codes).save(saved.capture());

        assertThat(sent.getValue()).matches("\\d{6}");
        assertThat(saved.getValue().getCodeHash()).isNotEqualTo(sent.getValue());
        assertThat(encoder.matches(sent.getValue(), saved.getValue().getCodeHash())).isTrue();
        assertThat(response.sentTo()).isEqualTo(EMAIL);
        assertThat(response.expiresAt()).isEqualTo(NOW.plus(AuthService.CODE_TTL));
        // Fuera del perfil dev, el código nunca viaja en la respuesta.
        assertThat(response.demoCode()).isNull();
    }

    @Test
    void enDesarrolloRegresaElCodigoEnLaRespuesta() {
        given(users.findByEmail(EMAIL)).willReturn(Optional.of(ana()));
        given(codes.findByEmail(EMAIL)).willReturn(Optional.empty());

        CodeChallengeResponse response = serviceAt(NOW, true).requestLoginCode(new CodeRequest(EMAIL));

        assertThat(response.demoCode()).matches("\\d{6}");
    }

    @Test
    void noMandaCodigoParaEntrarSiLaCuentaNoExiste() {
        given(users.findByEmail(EMAIL)).willReturn(Optional.empty());

        assertThatThrownBy(() -> service().requestLoginCode(new CodeRequest(EMAIL)))
                .isInstanceOf(NotFoundException.class)
                .hasMessage("No hay una cuenta con ese correo. Revisa cómo lo escribiste o crea una cuenta.");
        verify(codeSender, never()).send(any(), anyString(), anyString(), any());
    }

    @Test
    void noCreaUnaCuentaQueYaExiste() {
        given(users.findByEmail(EMAIL)).willReturn(Optional.of(ana()));

        assertThatThrownBy(() -> service().requestSignupCode(new SignupRequest("Ana", "Dulce Rico", " ANA@ejemplo.com ")))
                .isInstanceOf(ConflictException.class)
                .hasMessage("Ya hay una cuenta con ese correo. Entra con él.");
    }

    @Test
    void rechazaLoQueNoEsCorreo() {
        // Un teléfono ya no sirve para entrar: mandarle el código por SMS costaría.
        for (String text : new String[] {"ana", "55 1234 5678"}) {
            assertThatThrownBy(() -> service().requestLoginCode(new CodeRequest(text)))
                    .isInstanceOf(InvalidRequestException.class)
                    .hasMessage(AuthService.INVALID_EMAIL);
        }
    }

    @Test
    void pideEsperarAntesDeMandarOtroCodigo() {
        given(users.findByEmail(EMAIL)).willReturn(Optional.of(ana()));
        given(codes.findByEmail(EMAIL)).willReturn(Optional.of(pendingCode("123456", null, null)));

        assertThatThrownBy(() -> serviceAt(NOW.plusSeconds(10), false).requestLoginCode(new CodeRequest(EMAIL)))
                .isInstanceOf(TooManyRequestsException.class)
                .hasMessage("Espera 20 segundos para pedir otro código.");
    }

    @Test
    void cuentaLosIntentosFallidosYBorraElCodigoAlQuinto() {
        LoginCode pending = pendingCode("123456", null, null);
        given(codes.findByEmail(EMAIL)).willReturn(Optional.of(pending));

        for (int i = 1; i < AuthService.MAX_ATTEMPTS; i++) {
            assertThatThrownBy(() -> service().verify(new VerifyRequest(EMAIL, "000000")))
                    .hasMessage(AuthService.WRONG_CODE);
        }
        assertThat(pending.getAttempts()).isEqualTo(AuthService.MAX_ATTEMPTS - 1);
        verify(codes, never()).delete(any());

        assertThatThrownBy(() -> service().verify(new VerifyRequest(EMAIL, "000000")))
                .hasMessage(AuthService.TOO_MANY_ATTEMPTS);
        verify(codes).delete(pending);
    }

    @Test
    void rechazaUnCodigoVencidoAunqueSeaCorrecto() {
        LoginCode pending = pendingCode("123456", null, null);
        given(codes.findByEmail(EMAIL)).willReturn(Optional.of(pending));

        assertThatThrownBy(() -> serviceAt(NOW.plus(AuthService.CODE_TTL), false).verify(new VerifyRequest(EMAIL, "123456")))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessage(AuthService.EXPIRED);
        verify(codes).delete(pending);
    }

    @Test
    void conElCodigoCorrectoEntraYElCodigoYaNoSirve() {
        LoginCode pending = pendingCode("123456", null, null);
        User ana = ana();
        given(codes.findByEmail(EMAIL)).willReturn(Optional.of(pending));
        given(users.findByEmail(EMAIL)).willReturn(Optional.of(ana));
        given(tokens.issue(ana)).willReturn("token-de-prueba");

        // Se puede escribir con espacios, como "123 456".
        AuthResponse response = service().verify(new VerifyRequest(EMAIL, "123 456"));

        assertThat(response.token()).isEqualTo("token-de-prueba");
        assertThat(response.user().name()).isEqualTo("Ana");
        verify(codes).delete(pending);
    }

    @Test
    void alConfirmarUnRegistroCreaLaPasteleriaConUnLinkLibre() {
        given(codes.findByEmail(EMAIL)).willReturn(Optional.of(pendingCode("123456", "Ana", "Doña Lupe")));
        given(users.findByEmail(EMAIL)).willReturn(Optional.empty());
        given(shops.existsBySlug("dona-lupe")).willReturn(true);
        given(shops.existsBySlug("dona-lupe-2")).willReturn(false);
        given(shops.save(any(Shop.class))).willAnswer(call -> call.getArgument(0));
        given(users.save(any(User.class))).willAnswer(call -> call.getArgument(0));
        given(tokens.issue(any(User.class))).willReturn("token-de-prueba");

        service().verify(new VerifyRequest(EMAIL, "123456"));

        ArgumentCaptor<User> created = ArgumentCaptor.forClass(User.class);
        verify(users).save(created.capture());
        assertThat(created.getValue().getName()).isEqualTo("Ana");
        assertThat(created.getValue().getEmail()).isEqualTo(EMAIL);
        assertThat(created.getValue().getShop().getName()).isEqualTo("Doña Lupe");
        assertThat(created.getValue().getShop().getSlug()).isEqualTo("dona-lupe-2");
    }
}
