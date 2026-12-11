package com.pedidosautomaticos.api.mail;

import org.springframework.web.util.HtmlUtils;

/**
 * El correo con el código para entrar: asunto, texto simple y HTML. Está separado de quien lo
 * manda para poder probar el contenido sin un servidor de correo.
 *
 * Se arma en dos versiones porque algunos programas de correo no muestran HTML, y porque los
 * filtros de spam desconfían de un correo que solo trae HTML.
 */
public record CodeEmail(String subject, String text, String html) {

    /**
     * @param code el código de 6 números
     * @param shopName la pastelería a la que va a entrar la persona
     * @param minutes cuántos minutos sirve el código
     */
    public static CodeEmail of(String code, String shopName, long minutes) {
        // El código va en el asunto para que se vea en la notificación sin abrir el correo.
        String subject = code + " es tu código para entrar";
        String text = """
                Tu código para entrar a %s es:

                %s

                Vence en %d minutos. Si no lo pediste, ignora este correo: nadie puede entrar sin el código.
                """.formatted(shopName, code, minutes);
        // El nombre lo escribe la dueña, así que se escapa: un "<" en el nombre no debe volverse HTML.
        // Con "UTF-8" solo se escapan los caracteres peligrosos; los acentos se quedan como están.
        String html = """
                <div style="font-family: Arial, sans-serif; color: #1f2937; max-width: 420px">
                  <p>Tu código para entrar a <strong>%s</strong> es:</p>
                  <p style="font-size: 32px; font-weight: bold; letter-spacing: 6px; margin: 16px 0">%s</p>
                  <p style="color: #4b5563">Vence en %d minutos. Si no lo pediste, ignora este correo: nadie puede entrar sin el código.</p>
                </div>
                """.formatted(HtmlUtils.htmlEscape(shopName, "UTF-8"), code, minutes);
        return new CodeEmail(subject, text, html);
    }
}
