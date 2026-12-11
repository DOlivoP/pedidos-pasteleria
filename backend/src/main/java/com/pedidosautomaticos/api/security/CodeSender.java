package com.pedidosautomaticos.api.security;

import com.pedidosautomaticos.api.model.EmailAddress;
import java.time.Duration;

/**
 * Le hace llegar a la persona su código para entrar. AuthService solo conoce esta interfaz, y
 * Spring le da una de dos implementaciones según pedidos.mail.enabled: EmailCodeSender, que
 * manda el correo, o LogCodeSender, que lo escribe en el log.
 */
public interface CodeSender {

    /**
     * @param to a quién se manda
     * @param code el código de 6 números
     * @param shopName la pastelería a la que va a entrar, para que el correo diga cuál
     * @param validFor cuánto tiempo sirve el código
     */
    void send(EmailAddress to, String code, String shopName, Duration validFor);
}
