package com.pedidosautomaticos.api.security;

import com.pedidosautomaticos.api.exception.UnauthorizedException;
import com.pedidosautomaticos.api.model.User;
import com.pedidosautomaticos.api.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Mientras no hay inicio de sesión, todas las peticiones son de la persona de ejemplo
 * (pedidos.demo-user-email en application.properties).
 *
 * TODO backend (Fase 10): borrar esta clase y leer el usuario del JWT. Con ella cualquiera
 * que llegue a la API actúa como esa persona, así que no debe llegar a producción.
 */
@Component
public class DemoCurrentUserProvider implements CurrentUserProvider {

    private final UserRepository users;
    private final String demoEmail;

    // @Value inyecta un valor de la configuración, igual que Spring inyecta los beans.
    public DemoCurrentUserProvider(UserRepository users, @Value("${pedidos.demo-user-email}") String demoEmail) {
        this.users = users;
        this.demoEmail = demoEmail;
    }

    @Override
    public CurrentUser get() {
        User user = users.findByEmail(demoEmail)
                .orElseThrow(() -> new UnauthorizedException(
                        "No existe la persona de ejemplo. Arranca la API con el perfil dev para crearla."));
        // getShop() es un proxy LAZY, pero pedirle el id no consulta la base: ya lo tiene.
        return new CurrentUser(user.getId(), user.getShop().getId());
    }
}
