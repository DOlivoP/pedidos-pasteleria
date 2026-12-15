package com.pedidosautomaticos.api.service;

import com.pedidosautomaticos.api.dto.auth.AuthResponse;
import com.pedidosautomaticos.api.dto.auth.CodeChallengeResponse;
import com.pedidosautomaticos.api.dto.auth.CodeRequest;
import com.pedidosautomaticos.api.dto.auth.SessionUser;
import com.pedidosautomaticos.api.dto.auth.SignupRequest;
import com.pedidosautomaticos.api.dto.auth.VerifyRequest;
import com.pedidosautomaticos.api.exception.ConflictException;
import com.pedidosautomaticos.api.exception.InvalidRequestException;
import com.pedidosautomaticos.api.exception.NotFoundException;
import com.pedidosautomaticos.api.exception.TooManyRequestsException;
import com.pedidosautomaticos.api.exception.UnauthorizedException;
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
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Entrar sin contraseña: la persona pide un código, le llega y lo escribe en la app. Si es
 * correcto, recibe un JWT. Crear una cuenta es igual, y la cuenta (con su pastelería) se crea
 * hasta que confirma el código, así nadie registra un correo que no es suyo.
 */
@Service
@Transactional
public class AuthService {

    static final int CODE_LENGTH = 6;
    static final Duration CODE_TTL = Duration.ofMinutes(10);
    static final Duration RESEND_AFTER = Duration.ofSeconds(30);
    static final int MAX_ATTEMPTS = 5;
    static final ZoneId DEFAULT_ZONE = ZoneId.of("America/Mexico_City");

    static final String EXPIRED = "El código ya venció. Pide uno nuevo.";
    static final String WRONG_CODE = "Ese código no es. Revisa los 6 números.";
    static final String TOO_MANY_ATTEMPTS = "Fallaron demasiados intentos. Pide un código nuevo.";
    static final String REMOVED = "Ya no formas parte del equipo de esta pastelería. Pídele a un admin que te agregue otra vez.";
    static final String INVALID_EMAIL = "Escribe un correo válido, como ana@ejemplo.com.";

    // SecureRandom usa la fuente de azar del sistema operativo. Random sería predecible.
    private final SecureRandom random = new SecureRandom();

    private final UserRepository users;
    private final ShopRepository shops;
    private final ProductService products;
    private final LoginCodeRepository codes;
    private final PasswordEncoder passwordEncoder;
    private final CodeSender codeSender;
    private final TokenService tokens;
    private final CurrentUserProvider currentUser;
    private final AuthProperties properties;
    private final Clock clock;

    public AuthService(
            UserRepository users,
            ShopRepository shops,
            ProductService products,
            LoginCodeRepository codes,
            PasswordEncoder passwordEncoder,
            CodeSender codeSender,
            TokenService tokens,
            CurrentUserProvider currentUser,
            AuthProperties properties,
            Clock clock) {
        this.users = users;
        this.shops = shops;
        this.products = products;
        this.codes = codes;
        this.passwordEncoder = passwordEncoder;
        this.codeSender = codeSender;
        this.tokens = tokens;
        this.currentUser = currentUser;
        this.properties = properties;
        this.clock = clock;
    }

    /** Manda un código para crear una cuenta. La cuenta todavía no existe. */
    public CodeChallengeResponse requestSignupCode(SignupRequest request) {
        EmailAddress email = parseEmail(request.email());
        if (users.findByEmail(email.value()).isPresent()) {
            throw new ConflictException("Ya hay una cuenta con ese correo. Entra con él.");
        }
        String shopName = request.shopName().trim();
        return sendCode(email, shopName, request.name().trim(), shopName);
    }

    /** Manda un código para entrar con una cuenta que ya existe. */
    public CodeChallengeResponse requestLoginCode(CodeRequest request) {
        EmailAddress email = parseEmail(request.email());
        User user = users.findByEmail(email.value())
                .filter(found -> !found.isRemoved())
                .orElseThrow(() -> new NotFoundException("No hay una cuenta con ese correo. Revisa cómo lo escribiste o crea una cuenta."));
        return sendCode(email, user.getShop().getName(), null, null);
    }

    /**
     * Revisa el código y, si es correcto, abre la sesión.
     *
     * Ojo con noRollbackFor: cuando un método @Transactional lanza una RuntimeException, Spring
     * deshace todo lo que hizo. Aquí eso borraría el intento fallido que se acaba de sumar, y
     * cualquiera podría probar códigos sin límite. Con noRollbackFor, los cambios se guardan
     * aunque la respuesta sea un error.
     */
    @Transactional(noRollbackFor = InvalidRequestException.class)
    public AuthResponse verify(VerifyRequest request) {
        EmailAddress email = parseEmail(request.email());
        Instant now = clock.instant();
        LoginCode pending = codes.findByEmail(email.value()).orElse(null);

        if (pending == null || pending.isExpired(now)) {
            if (pending != null) {
                codes.delete(pending);
            }
            throw new InvalidRequestException(EXPIRED);
        }

        String typed = request.code().replaceAll("\\D", "");
        if (!passwordEncoder.matches(typed, pending.getCodeHash())) {
            if (pending.failAttempt() >= MAX_ATTEMPTS) {
                codes.delete(pending);
                throw new InvalidRequestException(TOO_MANY_ATTEMPTS);
            }
            throw new InvalidRequestException(WRONG_CODE);
        }

        // Un código sirve una sola vez.
        codes.delete(pending);

        User user = users.findByEmail(email.value()).orElseGet(() -> createAccount(email, pending));
        // El código se pudo pedir antes de que la dueña la quitara del equipo.
        if (user.isRemoved()) {
            throw new NotFoundException(REMOVED);
        }
        return new AuthResponse(tokens.issue(user), SessionUser.of(user));
    }

    /** Quién es la persona del token. La app lo usa al abrir, para saber si su sesión sigue viva. */
    @Transactional(readOnly = true)
    public SessionUser me() {
        User user = users.findById(currentUser.get().userId())
                .orElseThrow(() -> new UnauthorizedException("Ya no existe esta cuenta. Entra de nuevo."));
        return SessionUser.of(user);
    }

    private CodeChallengeResponse sendCode(EmailAddress email, String shopName, String signupName, String signupShopName) {
        Instant now = clock.instant();
        LoginCode pending = codes.findByEmail(email.value()).orElse(null);
        if (pending != null && !pending.isExpired(now) && !pending.canResend(now)) {
            long seconds = (Duration.between(now, pending.getResendAt()).toMillis() + 999) / 1000;
            throw new TooManyRequestsException("Espera " + seconds + " segundos para pedir otro código.");
        }
        if (pending == null) {
            pending = new LoginCode(email.value(), now);
        }

        String code = randomCode();
        Instant expiresAt = now.plus(CODE_TTL);
        Instant resendAt = now.plus(RESEND_AFTER);
        pending.renew(passwordEncoder.encode(code), expiresAt, resendAt, signupName, signupShopName);
        codes.save(pending);

        // Se manda dentro de la transacción y al final, a propósito: si el correo falla, la
        // excepción deshace el guardado y no queda un código que nadie recibió. La persona ve
        // "No pudimos mandar el correo" y puede pedirlo otra vez sin esperar los 30 segundos.
        codeSender.send(email, code, shopName, CODE_TTL);

        return new CodeChallengeResponse(
                email.value(),
                expiresAt,
                resendAt,
                properties.exposeCode() ? code : null);
    }

    private User createAccount(EmailAddress email, LoginCode pending) {
        if (!pending.isSignup()) {
            throw new NotFoundException("Ya no existe esta cuenta.");
        }
        Shop shop = shops.save(new Shop(pending.getSignupShopName(), uniqueSlug(pending.getSignupShopName()), DEFAULT_ZONE));
        // Con productos de ejemplo puede tomar su primer pedido hoy mismo, y cambiarlos después.
        products.createDefaults(shop.getId());
        // Quien registra la pastelería es su dueña.
        return users.save(new User(shop, pending.getSignupName(), email.value(), Role.OWNER));
    }

    /** "dona-lupe", y si ya existe, "dona-lupe-2", "dona-lupe-3"... */
    private String uniqueSlug(String shopName) {
        String base = Slugs.from(shopName);
        String slug = base;
        for (int n = 2; shops.existsBySlug(slug); n++) {
            slug = base + "-" + n;
        }
        return slug;
    }

    private String randomCode() {
        int max = (int) Math.pow(10, CODE_LENGTH);
        return String.format("%0" + CODE_LENGTH + "d", random.nextInt(max));
    }

    private static EmailAddress parseEmail(String text) {
        return EmailAddress.parse(text).orElseThrow(() -> new InvalidRequestException(INVALID_EMAIL));
    }
}
