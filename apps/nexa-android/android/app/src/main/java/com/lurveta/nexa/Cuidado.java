package com.lurveta.nexa;

import java.util.regex.Pattern;

/**
 * Que Nexa no haga algo distinto de lo pedido. Sin Android, para probarse sola (pruebas/CuidadoPrueba.java).
 *
 * No es un límite a lo que la persona sí pide: «mándale un sticker a mamá» sigue pudiendo enviarlo. Es para cuando
 * Nexa piensa los pasos y la orden era solo abrir, entrar, buscar o mirar: ahí ningún paso puede terminar en un envío,
 * una llamada, una publicación, un pago o un borrado. El caso que lo motivó: «entra al chat de mamá» acabó tocando el
 * estado de «Mamita» en la pestaña Novedades de WhatsApp y respondiéndolo con un sticker.
 */
final class Cuidado {
    private Cuidado() {}

    // La orden pide algo que sale del teléfono o cambia algo
    private static final Pattern PIDE = Pattern.compile(".*\\b(?:"
        + "envi[aeo]\\w*|mand[aeo]\\w*|escrib[aeio]\\w*|respond[aeio]\\w*|contest[aeo]\\w*|dile|diles|dig[ao]\\w*|preguntale|preguntele|preguntales|preguntarles?|(?:le|les) pregunt[aeo]\\w*|averigu[aeo]\\w* con|averiguame con|saludame|saludeme|saludal[aeo]s?|salud[ae]\\w* (?:a|al)|cuentale|cuentele|recuerdale|recuerdele|avis[aeo]\\w*|reenvi[aeo]\\w*|compart[aeio]\\w*"
        + "|publi(?:ca|que|co)\\w*|sub[aeio](?:r|s|n|le|lo|la|me)?|postea\\w*|coment[aeo]\\w*|reaccion[aeo]\\w*|llam[aeo]\\w*|marc[aeo]\\w*|telefone[aeo]\\w*"
        + "|pag[aou]\\w*|compr[aeo]\\w*|pid[aeo]\\w*|orden[aeo]\\w*|reserv[aeo]\\w*|transf[ie]+r\\w*|borr[aeo]\\w*|elimin[aeo]\\w*|quit[aeo]\\w*"
        + "|sig[aou]e?\\w*|suscrib\\w*|acept[aeo]\\w*|rechaz[aeo]\\w*|confirm[aeo]\\w*|cancel[aeo]\\w*|bloque[aeo]\\w*|report[aeo]\\w*|instal[aeo]\\w*|desinstal[aeo]\\w*"
        + "|descarg[aeo]\\w*|guard[aeo]\\w*|agreg[aeou]\\w*|anad[aeio]\\w*|cre[aeo]\\w*|cambi[aeo]\\w*|activ[aeo]\\w*|desactiv[aeo]\\w*|sticker\\w*|like|me gusta"
        + ")\\b.*");

    /** ¿La orden pide enviar, llamar, publicar, pagar, borrar o cambiar algo? Si no, Nexa solo puede moverse y mirar. */
    static boolean pideActuar(String orden) {
        return PIDE.matcher(Parecido.llano(orden)).matches();
    }

    // Botones que envían, llaman, publican, pagan o borran, por su nombre (al principio de la etiqueta)…
    private static final Pattern BOTON = Pattern.compile("^(?:"
        + "enviar|send|responder|reply|respuesta rapida|reaccionar|react|reaccion\\w*|sticker\\w*|gifs?|emojis?|emoticon\\w*"
        + "|llamar|llamada de (?:voz|video)|videollamada|voice call|video call|call|marcar"
        + "|publicar|post|compartir|share|reenviar|forward|comentar|comment"
        + "|eliminar|borrar|delete|remove|vaciar"
        + "|pagar|pay|comprar|buy|pedir|ordenar|transferir|confirmar (?:pago|compra|pedido)"
        + "|me gusta|like|seguir|follow|suscribir\\w*|subscribe|unirme|unirse|join"
        + "|bloquear|block|reportar|report|instalar|install|desinstalar|uninstall|anadir estado|mi estado|nuevo estado"
        + ")(?![a-z0-9]).*");
    // …y por el id de la vista, cuando el botón es solo un ícono
    private static final Pattern ID = Pattern.compile(".*(?:send|sticker|emoji|gif|reaction|reply|voip|voice_call|video_call|call_btn|call_button|pay_|payment|like_btn|delete).*");
    private static final Pattern PANEL = Pattern.compile(".*(?:sticker|emoji|gif|reaction|picker).*");

    /**
     * Por qué tocar este elemento podría enviar o cambiar algo, o null si es solo moverse.
     * @param texto      lo que dice el elemento
     * @param desc       su descripción para lectores de pantalla
     * @param id         id de la vista (com.app:id/nombre) o ""
     * @param ancestros  ids de las vistas que lo contienen, separados por espacio, o ""
     */
    // 0.6.11: lo que apaga, enciende o cambia un aparato o un ajuste: el botón de encendido de un control de tele, un interruptor
    private static final Pattern INTERRUPTOR = Pattern.compile("^(?:.*\\b)?(?:apagar|apagado|apaga|encender|encendido|enciende|prender|prendido|power|on|off|on off|"
        + "wi fi|wifi|bluetooth|datos( moviles)?|modo avion|airplane mode|desactivar|activar|silenciar|mute|silencio|reiniciar|restart|restablecer|reset)(?:\\b.*)?$");

    /** ¿Ese botón apaga, enciende o cambia algo de un aparato o un ajuste? Solo se toca si la frase lo nombra. */
    static boolean esInterruptor(String texto) {
        String t = Parecido.llano(texto);
        return !t.isEmpty() && t.length() <= 40 && INTERRUPTOR.matcher(t).matches();
    }

    static String riesgoDeTocar(String texto, String desc, String id, String ancestros) {
        String t = Parecido.llano(texto), d = Parecido.llano(desc);
        for (String e : new String[] { t, d }) {
            if (e.isEmpty() || e.length() > 40) continue;
            if (BOTON.matcher(e).matches()) return e;
        }
        String corto = idCorto(id);
        if (ID.matcher(corto).matches()) return "ese botón";
        // Sin nombre, sin descripción y sin id: no hay forma de saber qué hace (así se fue el sticker)
        if (t.isEmpty() && d.isEmpty() && corto.isEmpty()) return "un botón sin nombre";
        for (String a : (ancestros == null ? "" : ancestros).split("\\s+")) if (!a.isEmpty() && PANEL.matcher(idCorto(a)).matches()) return "algo del panel de stickers o emojis";
        // Un emoji suelto es una reacción rápida: tocarlo la envía
        String crudo = !s(texto).isEmpty() ? s(texto) : s(desc);
        if (!crudo.isEmpty() && crudo.length() <= 8 && soloSimbolos(crudo)) return "una reacción";
        return null;
    }

    /** ¿Es un cuadro de búsqueda? Solo ahí «escribir y enviar» es buscar; en cualquier otro campo es mandar un mensaje. */
    static boolean campoDeBusqueda(String texto, String desc, String id) {
        String todo = Parecido.llano(texto) + " " + Parecido.llano(desc) + " " + idCorto(id);
        return todo.matches(".*(?:busca|search|query|url|direccion|address|find|filtr).*");
    }

    private static String idCorto(String id) {
        String v = s(id).toLowerCase();
        int p = v.lastIndexOf('/');
        return p >= 0 ? v.substring(p + 1) : v;
    }

    private static String s(String v) { return v == null ? "" : v.trim(); }

    private static boolean soloSimbolos(String v) {
        boolean alguno = false;
        for (int i = 0; i < v.length(); ) {
            int c = v.codePointAt(i);
            i += Character.charCount(c);
            if (Character.isLetterOrDigit(c)) return false;
            if (c >= 0x203C) alguno = true;       // de aquí en adelante están los emojis y pictogramas
        }
        return alguno;
    }

    /**
     * Con la conversación abierta (nadie dijo «nexa») pudo hablar otra persona o la tele: un paso que envía algo se
     * convierte en una pregunta que repite a quién, por dónde y qué. Devuelve null si el paso no envía nada.
     */
    static String preguntaDeEnvio(String tipo, String contacto, String app, String texto, boolean enviar) {
        String t = texto == null ? "" : texto.trim(), c = contacto == null ? "" : contacto.trim();
        if ("whatsapp".equals(tipo) && !t.isEmpty()) {
            boolean negocio = app != null && Parecido.llano(app).contains("business");
            return "¿Le envío a " + (c.isEmpty() ? "ese contacto" : c) + " por WhatsApp" + (negocio ? " Business" : "") + ": «" + t + "»? Dime sí o no.";
        }
        if ("responder".equals(tipo) && !t.isEmpty()) {
            boolean negocio = app != null && Parecido.llano(app).contains("business");
            return "¿Le respondo " + (c.isEmpty() ? "a ese chat" : c.startsWith("el ") ? "al " + c.substring(3) : "a " + c) + " por WhatsApp" + (negocio ? " Business" : "") + ": «" + t + "»? Dime sí o no.";
        }
        if ("enviar".equals(tipo) || ("escribir".equals(tipo) && enviar)) return t.isEmpty() ? "¿Lo envío? Dime sí o no." : "¿Envío «" + t + "»? Dime sí o no.";
        if ("publicar_subir".equals(tipo)) return "¿Lo publico? Dime sí o no.";
        return null;
    }

    /** Varios envíos en una sola pregunta, con cada uno dicho entero: «¿Le envío a Nati por WhatsApp: «ya voy», y a mamita por WhatsApp: «espérame»? Dime sí o no.» null si no hay nada que preguntar. */
    static String preguntaPorTodas(java.util.List<String> todas) {
        java.util.List<String> l = new java.util.ArrayList<>(new java.util.LinkedHashSet<>(todas)); if (l.isEmpty()) return null; if (l.size() == 1) return l.get(0);
        String fin = "? Dime sí o no.", antes = "", verbo = ""; boolean demas = false; StringBuilder b = new StringBuilder(); int n = 0;
        java.util.List<String> cosas = new java.util.ArrayList<>(); for (String q : l) if (q.startsWith("¿") && q.endsWith(fin)) cosas.add(q.substring(1, q.length() - fin.length())); else { antes = q.substring(0, Math.max(0, q.indexOf('¿'))); demas = true; }
        if (cosas.isEmpty()) return l.get(0);
        for (String c : cosas) { boolean ultima = n == cosas.size() - 1 && !demas; String v = c.startsWith("Le envío ") ? "Le envío " : c.startsWith("Le respondo ") ? "Le respondo " : c.startsWith("Llamo ") ? "Llamo " : "";
            String x = n == 0 ? c : !v.isEmpty() && v.equals(verbo) ? c.substring(v.length()) : Character.toLowerCase(c.charAt(0)) + c.substring(1); verbo = v; b.append(n == 0 ? "" : ultima ? ", y " : ", ").append(x); n++; }
        return antes + "¿" + b + (demas ? ", y hago lo demás" : "") + fin;
    }

    // Nexa nunca le pide a la persona que le explique cómo se hace algo en el teléfono: eso es quedarse sin camino
    private static final Pattern RUTA = Pattern.compile(".*(?:no se como|no encuentro|no veo como|no logro encontrar|no pude encontrar|no se donde"
        + "|donde (?:esta|estan|puedo|encuentro|queda|quedan|se encuentra|lo encuentro|la encuentro|se (?:activa|enciende|prende|cambia|hace))"
        + "|que toco|como sigo|como llego|como (?:se hace|lo hago|accedo|entro|la activo|lo activo|se activa)|por donde (?:entro|se|es|voy|sigo)"
        + "|(?:necesito|dame|dime|indicame|indiqueme|me (?:das|dices|indicas|puedes (?:dar|decir|indicar))|puedes (?:darme|decirme|indicarme)) (?:la |una |el |cual es la |cual es el )?(?:ruta|camino|ubicacion|menu|opcion|ajuste|seccion|pasos)"
        + "|cual es la ruta|en que (?:menu|parte|seccion|ajuste|pantalla)(?: de \\w+(?: \\w+)?)? (?:esta|queda|se encuentra)|sabes donde|me (?:guias|orientas|ayudas a encontrar)).*");

    /** ¿El «mensaje» de Nexa le está pidiendo a la persona la ruta de un menú o cómo se hace algo? */
    static boolean pideRuta(String mensaje) {
        return RUTA.matcher(Parecido.llano(mensaje)).matches();
    }
}
