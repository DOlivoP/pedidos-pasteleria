package com.pedidosautomaticos.api.service;

import com.pedidosautomaticos.api.dto.connection.ConnectionKeyResponse;
import com.pedidosautomaticos.api.model.ConnectionKey;
import com.pedidosautomaticos.api.repository.ConnectionKeyRepository;
import com.pedidosautomaticos.api.repository.UserRepository;
import com.pedidosautomaticos.api.security.CurrentUser;
import com.pedidosautomaticos.api.security.CurrentUserProvider;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Las llaves de conexión para el servidor MCP: crearlas, verlas, borrarlas y revisar la que
 * llega en una petición.
 *
 * La llave son 32 bytes al azar. Se guarda su SHA-256 y no un hash lento como BCrypt: BCrypt
 * existe para secretos cortos que se pueden adivinar, como los códigos de 6 dígitos. Nadie adivina
 * 32 bytes al azar, y un hash sin sal permite buscar la llave en la base con un índice.
 */
@Service
@Transactional
public class ConnectionKeyService {

    /** Así empiezan todas las llaves, para reconocerlas si alguien la pega donde no debe. */
    static final String KEY_START = "pa_";
    private static final int KEY_BYTES = 32;
    private static final int PREFIX_LENGTH = 10;

    private final ConnectionKeyRepository keys;
    private final UserRepository users;
    private final CurrentUserProvider currentUser;
    private final Clock clock;
    private final SecureRandom random = new SecureRandom();

    public ConnectionKeyService(ConnectionKeyRepository keys, UserRepository users, CurrentUserProvider currentUser, Clock clock) {
        this.keys = keys;
        this.users = users;
        this.currentUser = currentUser;
        this.clock = clock;
    }

    /** La llave de quien pregunta, sin la llave en sí. Vacío si no tiene. */
    @Transactional(readOnly = true)
    public Optional<ConnectionKeyResponse> mine() {
        return keys.findByUserId(currentUser.get().userId()).map(key -> toResponse(key, null));
    }

    /** Crea una llave nueva. Si ya había una, la reemplaza y la anterior deja de servir. */
    public ConnectionKeyResponse create() {
        CurrentUser me = currentUser.get();
        byte[] bytes = new byte[KEY_BYTES];
        random.nextBytes(bytes);
        String key = KEY_START + Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        String prefix = key.substring(0, PREFIX_LENGTH);

        ConnectionKey saved = keys.findByUserId(me.userId())
                .map(existing -> {
                    existing.replace(hash(key), prefix, clock.instant());
                    return existing;
                })
                .orElseGet(() -> keys.save(new ConnectionKey(users.getReferenceById(me.userId()), hash(key), prefix, clock.instant())));
        return toResponse(saved, key);
    }

    /** Borra la llave de quien pregunta. Si no tenía, no pasa nada. */
    public void revoke() {
        keys.findByUserId(currentUser.get().userId()).ifPresent(keys::delete);
    }

    /**
     * Quién es el dueño de esta llave, con su rol de hoy. Vacío si la llave no existe o si la
     * persona ya no está en el equipo.
     */
    public Optional<CurrentUser> authenticate(String key) {
        if (key == null || !key.startsWith(KEY_START)) {
            return Optional.empty();
        }
        return keys.findByKeyHash(hash(key))
                .filter(found -> !found.getUser().isRemoved())
                .map(found -> {
                    // Dentro de la transacción: Hibernate guarda el cambio al terminar (dirty checking).
                    found.markUsed(clock.instant());
                    var user = found.getUser();
                    return new CurrentUser(user.getId(), user.getShop().getId(), user.getRole());
                });
    }

    private static ConnectionKeyResponse toResponse(ConnectionKey key, String fullKey) {
        return new ConnectionKeyResponse(fullKey, key.getKeyPrefix(), key.getCreatedAt(), key.getLastUsedAt());
    }

    static String hash(String key) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(key.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            // Toda JVM trae SHA-256: la especificación de Java lo exige.
            throw new IllegalStateException(e);
        }
    }
}
