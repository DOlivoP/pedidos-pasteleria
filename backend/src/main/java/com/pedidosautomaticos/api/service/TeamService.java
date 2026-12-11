package com.pedidosautomaticos.api.service;

import com.pedidosautomaticos.api.dto.team.AddMemberInput;
import com.pedidosautomaticos.api.dto.team.TeamMemberResponse;
import com.pedidosautomaticos.api.exception.ConflictException;
import com.pedidosautomaticos.api.exception.InvalidRequestException;
import com.pedidosautomaticos.api.exception.NotFoundException;
import com.pedidosautomaticos.api.model.Contact;
import com.pedidosautomaticos.api.model.Role;
import com.pedidosautomaticos.api.model.Shop;
import com.pedidosautomaticos.api.model.User;
import com.pedidosautomaticos.api.repository.ShopRepository;
import com.pedidosautomaticos.api.repository.UserRepository;
import com.pedidosautomaticos.api.security.CurrentUser;
import com.pedidosautomaticos.api.security.CurrentUserProvider;
import java.time.Clock;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * El equipo de la pastelería: quién está y con qué rol.
 *
 * Los cambios (agregar, cambiar rol, quitar) los protege @PreAuthorize en el controlador: solo
 * la dueña. Aquí viven las reglas que dependen de los datos, como que nunca falte una dueña.
 */
@Service
@Transactional
public class TeamService {

    static final String LAST_OWNER = "La pastelería necesita al menos una dueña. Antes nombra dueña a otra persona.";
    private static final String NOT_FOUND = "No encontramos a esa persona en tu equipo.";

    private final UserRepository users;
    private final ShopRepository shops;
    private final CurrentUserProvider currentUser;
    private final Clock clock;

    public TeamService(UserRepository users, ShopRepository shops, CurrentUserProvider currentUser, Clock clock) {
        this.users = users;
        this.shops = shops;
        this.currentUser = currentUser;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<TeamMemberResponse> list() {
        CurrentUser me = currentUser.get();
        return users.findByShopIdAndRemovedAtIsNullOrderByCreatedAt(me.shopId()).stream()
                .map(user -> toResponse(user, me))
                .toList();
    }

    /**
     * Agrega a alguien. Si esa persona estuvo antes en el equipo y la quitaron, regresa con el
     * nombre y rol nuevos. Si su contacto es de otra pastelería, 409: una persona pertenece a una
     * sola.
     */
    public TeamMemberResponse add(AddMemberInput input) {
        CurrentUser me = currentUser.get();
        Shop shop = lockShop(me);
        Contact contact = Contact.parse(input.contact())
                .orElseThrow(() -> new InvalidRequestException("Escribe un correo o un teléfono de 10 dígitos."));
        String name = input.name().trim();
        Role role = parseRole(input.role());

        Optional<User> existing = contact.isEmail() ? users.findByEmail(contact.value()) : users.findByPhone(contact.value());
        if (existing.isPresent()) {
            User user = existing.get();
            if (!user.getShop().getId().equals(shop.getId())) {
                throw new ConflictException("Ya hay una cuenta con " + contact.describe() + " en otra pastelería.");
            }
            if (!user.isRemoved()) {
                throw new ConflictException("Esa persona ya está en tu equipo.");
            }
            user.rejoin(name, role);
            return toResponse(user, me);
        }
        String email = contact.isEmail() ? contact.value() : null;
        String phone = contact.isEmail() ? null : contact.value();
        return toResponse(users.save(new User(shop, name, email, phone, role)), me);
    }

    public TeamMemberResponse changeRole(UUID id, String roleName) {
        CurrentUser me = currentUser.get();
        lockShop(me);
        User user = load(id, me);
        Role role = parseRole(roleName);
        if (user.isOwner() && role != Role.OWNER) {
            requireAnotherOwner(me);
        }
        user.changeRole(role);
        return toResponse(user, me);
    }

    /** La saca del equipo. Su fila se queda porque sus pedidos y pagos la siguen nombrando. */
    public void remove(UUID id) {
        CurrentUser me = currentUser.get();
        lockShop(me);
        if (id.equals(me.userId())) {
            throw new ConflictException("No puedes quitarte del equipo. Pídele a otra dueña que lo haga.");
        }
        User user = load(id, me);
        if (user.isOwner()) {
            requireAnotherOwner(me);
        }
        user.remove(clock.instant());
    }

    /**
     * Bloquea la fila de la pastelería hasta el final de la transacción. Sin esto, dos dueñas que
     * se quitan el rol una a la otra al mismo tiempo contarían "hay dos dueñas" cada una, y la
     * pastelería se quedaría sin ninguna.
     */
    private Shop lockShop(CurrentUser me) {
        return shops.findByIdForUpdate(me.shopId()).orElseThrow(() -> new NotFoundException("No encontramos tu pastelería."));
    }

    private void requireAnotherOwner(CurrentUser me) {
        if (users.countByShopIdAndRoleAndRemovedAtIsNull(me.shopId(), Role.OWNER) <= 1) {
            throw new ConflictException(LAST_OWNER);
        }
    }

    private User load(UUID id, CurrentUser me) {
        return users.findByIdAndShopIdAndRemovedAtIsNull(id, me.shopId()).orElseThrow(() -> new NotFoundException(NOT_FOUND));
    }

    /** "owner" queda Role.OWNER. Bean Validation ya revisó que sea "owner" o "staff". */
    private static Role parseRole(String role) {
        return Role.valueOf(role.toUpperCase(Locale.ROOT));
    }

    private static TeamMemberResponse toResponse(User user, CurrentUser me) {
        String contact = me.role() == Role.OWNER ? displayContact(user) : null;
        return new TeamMemberResponse(
                user.getId(), user.getName(), contact, user.getRole().name().toLowerCase(Locale.ROOT), user.getId().equals(me.userId()));
    }

    private static String displayContact(User user) {
        return Contact.parse(user.getEmail() != null ? user.getEmail() : user.getPhone()).map(Contact::display).orElse(null);
    }
}
