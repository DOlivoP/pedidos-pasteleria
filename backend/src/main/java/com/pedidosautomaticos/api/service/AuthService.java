package com.pedidosautomaticos.api.service;

import com.pedidosautomaticos.api.dto.auth.AuthResponse;
import com.pedidosautomaticos.api.dto.auth.CodeChallengeResponse;
import com.pedidosautomaticos.api.dto.auth.CodeRequest;
import com.pedidosautomaticos.api.dto.auth.PasswordLoginRequest;
import com.pedidosautomaticos.api.dto.auth.SessionUser;
import com.pedidosautomaticos.api.dto.auth.SetPasswordRequest;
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
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.HexFormat;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Dos formas de entrar. Con código: la persona pide un código, le llega al correo y lo escribe
 * en la app. Con contraseña, si ya creó una (con un código, en setPassword). Las dos regresan un
 * JWT. Crear una cuenta siempre es con código, y la cuenta (con su pastelería) se crea hasta que
 * lo confirma, así nadie registra un correo que no es suyo.
 */
@Service
@Transactional
public class AuthService {

    static final int CODE_LENGTH = 6;
    static final Duration CODE_TTL = Duration.ofMinutes(10);
    static final Duration RESEND_AFTER = Duration.ofSeconds(30);
    static final int MAX_ATTEMPTS = 5;
    static final ZoneId DEFAULT_ZONE = ZoneId.of("America/Mexico_City");
    static final int MIN_PASSWORD_LENGTH = 8;
    static final int MAX_PASSWORD_BYTES = 72;

    static final String EXPIRED = "El código ya venció. Pide uno nuevo.";
    static final String WRONG_CODE = "Ese código no es. Revisa los 6 números.";
    static final String TOO_MANY_ATTEMPTS = "Fallaron demasiados intentos. Pide un código nuevo.";
    static final String REMOVED = "Ya no formas parte del equipo de esta pastelería. Pídele a un admin que te agregue otra vez.";
    static final String INVALID_EMAIL = "Escribe un correo válido, como ana@ejemplo.com.";
    static final String WRONG_PASSWORD = "Correo o contraseña incorrectos.";
    static final String SHORT_PASSWORD = "Usa al menos 8 caracteres.";
    static final String LONG_PASSWORD = "Esa contraseña es demasiado larga. Usa una más corta.";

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
    // El hash de una contraseña que nadie tiene, para comparar cuando el correo no tiene cuenta.
    private final String dummyHash;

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
        byte[] noise = new byte[32];
        random.nextBytes(noise);
        this.dummyHash = passwordEncoder.encode(HexFormat.of().formatHex(noise));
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

    /** Manda un código para entrar con una cuenta que ya existe, o para crear o cambiar su contraseña. */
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
        LoginCode pending = consumeCode(email, request.code());
        return openSession(findOrCreate(email, pending));
    }

    /**
     * Entrar con correo y contraseña. Cualquier falla da el mismo mensaje, para no decir si el
     * correo tiene cuenta o contraseña. Y si no la tiene, igual se compara contra un hash falso:
     * BCrypt tarda a propósito, y sin esa comparación un correo sin cuenta respondería mucho más
     * rápido que uno con cuenta.
     */
    @Transactional(readOnly = true)
    public AuthResponse loginWithPassword(PasswordLoginRequest request) {
        EmailAddress email = parseEmail(request.email());
        User user = users.findByEmail(email.value()).orElse(null);
        String hash = user != null && user.hasPassword() ? user.getPasswordHash() : dummyHash;
        boolean matches = passwordEncoder.matches(request.password(), hash);
        if (user == null || !user.hasPassword() || !matches) {
            throw new UnauthorizedException(WRONG_PASSWORD);
        }
        return openSession(user);
    }

    /**
     * Crea o cambia la contraseña con un código del correo, y abre la sesión. Es también el
     * "Olvidé mi contraseña": no pide la anterior porque el código ya demuestra que el correo es
     * de quien lo escribe.
     */
    @Transactional(noRollbackFor = InvalidRequestException.class)
    public AuthResponse setPassword(SetPasswordRequest request) {
        EmailAddress email = parseEmail(request.email());
        // Antes que el código: si la contraseña no sirve, el código sigue vivo para probar con otra.
        checkPasswordRules(request.password());
        LoginCode pending = consumeCode(email, request.code());
        User user = findOrCreate(email, pending);
        if (user.isRemoved()) {
            throw new NotFoundException(REMOVED);
        }
        user.changePassword(passwordEncoder.encode(request.password()));
        return openSession(user);
    }

    /** Quién es la persona del token. La app lo usa al abrir, para saber si su sesión sigue viva. */
    @Transactional(readOnly = true)
    public SessionUser me() {
        User user = users.findById(currentUser.get().userId())
                .orElseThrow(() -> new UnauthorizedException("Ya no existe esta cuenta. Entra de nuevo."));
        return SessionUser.of(user);
    }

    /** Revisa el código y lo borra: un código sirve una sola vez. */
    private LoginCode consumeCode(EmailAddress email, String code) {
        Instant now = clock.instant();
        LoginCode pending = codes.findByEmail(email.value()).orElse(null);

        if (pending == null || pending.isExpired(now)) {
            if (pending != null) {
                codes.delete(pending);
            }
            throw new InvalidRequestException(EXPIRED);
        }

        String typed = code.replaceAll("\\D", "");
        if (!passwordEncoder.matches(typed, pending.getCodeHash())) {
            if (pending.failAttempt() >= MAX_ATTEMPTS) {
                codes.delete(pending);
                throw new InvalidRequestException(TOO_MANY_ATTEMPTS);
            }
            throw new InvalidRequestException(WRONG_CODE);
        }

        codes.delete(pending);
        return pending;
    }

    /** La cuenta del correo, o una nueva si el código era para crearla. */
    private User findOrCreate(EmailAddress email, LoginCode pending) {
        return users.findByEmail(email.value()).orElseGet(() -> createAccount(email, pending));
    }

    private AuthResponse openSession(User user) {
        // El código o la contraseña pudieron servir antes de que la dueña la quitara del equipo.
        if (user.isRemoved()) {
            throw new NotFoundException(REMOVED);
        }
        return new AuthResponse(tokens.issue(user), SessionUser.of(user));
    }

    /**
     * De 8 caracteres a 72 bytes. BCrypt solo usa los primeros 72 bytes: lo que sigue no cuenta,
     * y dos contraseñas largas que empiezan igual serían la misma. Se cuentan bytes y no letras
     * porque en UTF-8 una "ñ" ocupa dos bytes y un emoji, cuatro.
     */
    private static void checkPasswordRules(String password) {
        if (password.codePointCount(0, password.length()) < MIN_PASSWORD_LENGTH) {
            throw new InvalidRequestException(SHORT_PASSWORD);
        }
        if (password.getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES) {
            throw new InvalidRequestException(LONG_PASSWORD);
        }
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
