package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Los límites de la versión pública de Nexa (los aprobó el dueño el 25 de diciembre de 2026). La versión de prueba no los usa.
 * Aquí solo están las reglas, sin Android, para probarlas solas (pruebas/LimitesPrueba.java). Dónde se aplican: ManosNexa.
 *
 *  · Pagar, borrar, publicar o instalar: siempre con un «sí» en ese momento, aunque la orden ya lo dijera.
 *  · Los permisos y las instalaciones: el último toque lo da la persona, nunca Nexa.
 *  · Los mensajes salen sin tantas preguntas, pero hay un tope contra el correo basura.
 *  · Las claves que alguien dicta se tapan antes de salir del teléfono.
 *  · Las órdenes las da la persona: lo que diga una pantalla o un mensaje no hace que Nexa le escriba o llame a alguien.
 */
final class Limites {
    private Limites() {}

    // ── Qué hace un botón ───────────────────────────────────────────────────────
    private static final String FIN = "(?![a-z0-9]).*";
    private static final Pattern PAGA = Pattern.compile("^(?:pagar|paga ahora|pay|comprar|compra ahora|buy|purchase|transferir|transfer|girar|recargar|donar|donate|apostar|dar propina|enviar (?:dinero|plata|pago)|send money"
        + "|(?:finalizar|confirmar|completar|realizar|hacer|terminar) (?:la |el |mi |tu )?(?:compra|pago|pedido|orden|reserva|suscripcion|transferencia)|(?:confirm|complete|place) (?:purchase|payment|order)|place your order"
        + "|pedir ahora|order now|(?:ir a|continuar (?:al|con el)|proceder al) pag\\w+|checkout|suscribirme|suscribirse por|suscribirte por|renovar|contratar|(?:empezar|iniciar|comenzar) (?:la )?prueba|start (?:free )?trial|reservar y pagar)" + FIN);
    private static final Pattern PRECIO = Pattern.compile("^(?:(?:comprar|pagar|obtener|suscribir\\w*|pedir|buy|pay|get|desde|por) .*)?(?:us ?\\$|cop|usd|mxn|ars|clp|pen|\\$|s/) ?\\d[\\d.,]*(?: ?(?:cop|usd|/ ?mes|al mes))?$");
    private static final Pattern BORRA = Pattern.compile("^(?:eliminar|borrar|delete|erase|vaciar|empty|mover a (?:la )?papelera|move to trash|restablecer|formatear|factory reset|desinstalar|uninstall|remove account|quitar cuenta|cerrar cuenta|eliminar para)" + FIN);
    private static final Pattern PUBLICA = Pattern.compile("^(?:publicar|postear|post|tweet|twittear|tuitear|publish|compartir (?:ahora|historia|en (?:tu|mi) historia)|share now|tu historia|your story|anadir a (?:tu|mi) historia|add to (?:your )?story|transmitir|iniciar directo|go live|comentar|enviar (?:comentario|resena|opinion)|publicar resena)$");
    private static final Pattern INSTALA = Pattern.compile("^(?:instalar|install|obtener|instalar de todos modos|install anyway)$");
    // Pantallas de Android donde el último toque es de la persona
    private static final Pattern DE_PERMISOS = Pattern.compile("permissioncontroller|packageinstaller|\\.permission\\b");
    private static final Pattern PERMITE = Pattern.compile("^(?:permitir|allow|conceder|autorizar|activar|aceptar|accept|si|yes|ok|usar nexa|use nexa|nexa|permitir acceso|permitir de esta fuente|allow from this source|permitir (?:el )?acceso a (?:las )?notificaciones|mientras (?:la app )?se usa|solo esta vez|while using the app|only this time)$");

    /**
     * Qué clase de cosa haría tocar esto: "pagar", "borrar", "publicar", "instalar", "permiso" (ese toque es de la persona) o ""
     * (moverse, abrir, buscar: libre).
     */
    static String clase(String texto, String desc, String id, String paquete) {
        String pk = paquete == null ? "" : paquete.toLowerCase(java.util.Locale.ROOT);
        String[] es = { llano(texto), llano(desc) };
        if (DE_PERMISOS.matcher(pk).find()) return "permiso";
        String i = id == null ? "" : id.toLowerCase(java.util.Locale.ROOT).replaceFirst(".*/", "");
        for (String e : es) {
            if (e.isEmpty() || e.length() > 60) continue;
            if (pk.contains("settings") && PERMITE.matcher(e).matches()) return "permiso";
            if (PAGA.matcher(e).matches() || PRECIO.matcher(e).matches()) return "pagar";
            if (BORRA.matcher(e).matches()) return "borrar";
            if (PUBLICA.matcher(e).matches()) return "publicar";
            if (INSTALA.matcher(e).matches()) return "instalar";
        }
        // Solo un ícono: por cómo lo llama la app
        if (es[0].isEmpty() && es[1].isEmpty()) {
            if (i.matches(".*(?:pay_|_pay|payment|purchase|checkout|buy_).*")) return "pagar";
            if (i.matches(".*(?:delete|trash|remove).*")) return "borrar";
        }
        return "";
    }

    /** Qué puede pasar al tocarlo, para la hoja y la voz. */
    static String efecto(String clase) {
        switch (clase) {
            case "pagar": return "Eso puede cobrarte";
            case "borrar": return "Eso borra, y quizá no se pueda recuperar";
            case "publicar": return "Otros podrán verlo";
            case "instalar": return "Eso instala una app";
            default: return "";
        }
    }
    /** La pregunta en voz alta antes de tocarlo. En la hoja va «¿Toco «Comprar»?», dónde y qué. */
    static String pregunta(String clase, String nombre, String app) {
        String e = efecto(clase);
        return titulo(nombre).replaceFirst("\\?$", "") + (app == null || app.isEmpty() ? "" : " en " + app) + "? " + (e.isEmpty() ? "" : e + ". ") + "Dime sí o no.";
    }
    static String titulo(String nombre) { return "¿Toco " + (nombre == null || nombre.trim().isEmpty() ? "ese botón" : "«" + nombre.trim() + "»") + "?"; }
    static final String PERMISO_TUYO = "Ese permiso lo das tú. Te dejé la pantalla abierta: toca «Permitir» si quieres.";

    private static final Pattern NO = Pattern.compile(".*\\b(?:no|nada|espera|esperate|espere|para|cancela|cancelalo|cancelar|detente|alto|dejalo|mejor no|todavia no|ni se te ocurra|jamas|nunca)\\b.*");
    private static final Pattern SI = Pattern.compile("^(?:(?:ay |pues |bueno |ok |listo |claro que |que |ajam? )?(?:si|sip|sisas|claro|dale|hagale|hazlo|de una|listo|ok|okay|bueno|correcto|confirmo|confirmado|adelante|por supuesto|obvio|acepto|vale|sale|orale|eso|exacto|hagamoslo|metele|simon|cierto|toca(?:lo)?|pagalo|borralo|publicalo|instalalo))\\b.{0,24}$");
    /** ¿Dijo que sí? Solo un sí claro cuenta: el silencio, un «no» o cualquier otra cosa es no. */
    static boolean si(String dicho) {
        String d = llano(dicho);
        return !d.isEmpty() && !NO.matcher(d).matches() && SI.matcher(d).matches();
    }

    // ── Las órdenes las da la persona ───────────────────────────────────────────
    /** ¿La persona nombró a este contacto en lo que pidió? Un paso pensado a partir de la pantalla no le escribe a nadie más. */
    static boolean loNombro(String orden, String contacto) {
        String o = " " + llano(orden) + " ", c = llano(contacto);
        if (c.isEmpty()) return false;
        if (o.contains(" " + c + " ")) return true;
        for (String p : c.split(" ")) if (p.length() >= 3 && !p.matches("del|los|las|para|con|una|the") && o.contains(" " + p + " ")) return true;
        return Parecido.notaPersona(contacto, llano(orden)) >= 85;
    }

    // ── El tope de los mensajes ─────────────────────────────────────────────────
    static final int POR_MINUTO = 8, POR_HORA = 80, POR_DIA = 300, IGUAL_A = 5, PERSONAS_HORA = 15, REPETIR = 5;
    private static final long MIN = 60000L, HORA = 3600000L, DIA = 86400000L;

    /**
     * ¿Puede salir este mensaje? null si sí; si no, lo que se le dice a la persona. `estado` es lo que devolvió anotar():
     * cuándo, a quién (una huella, no el nombre) y qué texto (otra huella) de lo enviado en el último día.
     */
    static String tope(String estado, long ahora, String persona, String texto) {
        int minuto = 0, hora = 0, dia = 0;
        int p = huella(persona), t = huella(texto);
        Set<Integer> personas = new HashSet<>(), mismas = new HashSet<>();
        for (long[] e : leer(estado, ahora)) {
            long hace = ahora - e[0];
            dia++;
            if (hace < HORA) { hora++; personas.add((int) e[1]); if (e[2] == t) mismas.add((int) e[1]); }
            if (hace < MIN) minuto++;
        }
        if (minuto >= POR_MINUTO) return "Van muchos mensajes en un minuto. Espero un poco antes de enviar otro.";
        if (texto != null && llano(texto).length() > 3 && !mismas.contains(p) && mismas.size() >= IGUAL_A) return "Ese mismo mensaje ya salió para " + IGUAL_A + " personas. Es mi tope para no parecer spam.";
        if (!personas.contains(p) && personas.size() >= PERSONAS_HORA) return "Ya les escribí a " + PERSONAS_HORA + " personas en esta hora. Puedo seguir en un rato, para que WhatsApp no te bloquee.";
        if (hora >= POR_HORA) return "Ya envié " + POR_HORA + " mensajes en esta hora. Puedo seguir en un rato.";
        if (dia >= POR_DIA) return "Ya envié " + POR_DIA + " mensajes hoy, que es mi tope por día.";
        return null;
    }
    /** El estado nuevo después de enviar uno. */
    static String anotar(String estado, long ahora, String persona, String texto) {
        StringBuilder b = new StringBuilder();
        for (long[] e : leer(estado, ahora)) b.append(e[0]).append(',').append(e[1]).append(',').append(e[2]).append(';');
        return b.append(ahora).append(',').append(huella(persona)).append(',').append(huella(texto)).append(';').toString();
    }
    private static List<long[]> leer(String estado, long ahora) {
        List<long[]> l = new ArrayList<>();
        for (String x : (estado == null ? "" : estado).split(";")) {
            String[] c = x.split(",");
            if (c.length != 3) continue;
            try { long[] e = { Long.parseLong(c[0]), Long.parseLong(c[1]), Long.parseLong(c[2]) }; if (e[0] <= ahora && ahora - e[0] < DIA) l.add(e); } catch (NumberFormatException ignorada) { /* una línea dañada no cuenta */ }
        }
        return l;
    }
    private static int huella(String s) { return llano(s).hashCode(); }

    // ── «Borra todo lo que sabes de mí» ─────────────────────────────────────────
    private static final Pattern BORRAR_LO_MIO = Pattern.compile("^(?:.{0,30}\\b)?(?:borr[aeo]\\w*|elimin[aeo]\\w*|olvid[aeo]\\w*|quit[aeo]\\w*|limpi[aeo]\\w*|suprim[aei]\\w*|desaparec\\w*|desaparezc\\w*|(?:haz|hace|hagame) borron(?: y cuenta nueva)?(?: de| con)?|bot[ae]\\w*|sac[ae]\\w*) (?:por favor |de una |ya )?(?:de )?"
        + "(?:(?:absolutamente )?todo lo (?:que (?:sabes?|sabe|tenes|tienes?|guardas?|guardaste|has guardado|conoces?|recuerdas?|aprendiste|has aprendido|hay|esta guardado)(?: guardado)?(?: (?:de|sobre|acerca de) mi| mio)|mio(?: que (?:tienes|tenes|guardas))?)"
        + "|lo que (?:sabes?|tenes|tienes?|guardas?|guardaste|conoces?|aprendiste|recuerdas?)(?: guardado)? (?:de|sobre) mi"
        + "|(?:toda? |todos |todas )?(?:mis datos(?: personales)?|mi informacion|la informacion mia|mi info|los datos mios|mis cosas guardadas|mi memoria|tu memoria (?:de|sobre) mi|mi historial(?: (?:con nexa|contigo|de nexa))?|nuestras conversaciones|nuestra conversacion|lo que hemos (?:hablado|conversado)))"
        + "(?: (?:por favor|ya|de una|de una vez|del todo|completo|completamente|para siempre|de este celular|de aqui|de tu memoria|de nexa|porfa|pues))*$");
    /** ¿Pide que Nexa borre lo que sabe de la persona? «Olvida eso» o «borra los datos móviles» no lo son. */
    /** Las rutinas que arrancan solas vienen con un plan. Vacío es «no se sabe»: se pregunta antes de decidir. */
    static boolean sinRutinas(String plan) { return !"premium".equals(plan) && !"avanzado".equals(plan); }
    static boolean pideBorrarLoMio(String texto) { return BORRAR_LO_MIO.matcher(llano(texto)).matches(); }

    // ── Claves dictadas ─────────────────────────────────────────────────────────
    // Las mismas reglas del servidor (modulos/nexus/secretos.js): si cambias unas, cambia las otras
    static final String TAPADO = "[clave no guardada]", TARJETA = "[número de tarjeta no guardado]";
    private static final int U = Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE;
    private static final String NOMBRE = "(?:contrase(?:ñ|n)as?|claves?|pin|cvv|cvc|password|token|c[oó]digo\\s+(?:de\\s+)?(?:verificaci[oó]n|seguridad|acceso|whatsapp|banco|sms))";
    private static final Pattern DICHA = Pattern.compile("((?<![\\p{L}\\d])" + NOMBRE + "(?:\\s+(?:de|del|la|el|mi|tu|su|para|en|a|al|wifi|wi-fi|\\p{L}{2,20})){0,5}?\\s*(?:(?<=\\s)es(?=\\s)|(?<=\\s)son(?=\\s)|:|=)\\s*[«\"']?)([^\\s«»\"',.;]{3,64}|\\d(?:[\\s-]?\\d){2,11})", U);
    private static final Pattern NUMERO = Pattern.compile("((?<![\\p{L}\\d])(?:pin|cvv|cvc|clave|c[oó]digo\\s+(?:de\\s+)?(?:verificaci[oó]n|seguridad))\\s+)(\\d(?:[\\s-]?\\d){2,11})(?!\\d)", U);
    private static final Pattern COMUN = Pattern.compile("^(?:que|muy|tan|m[aá]s|menos|la|el|los|las|un|una|no|s[ií]|ser|tener|\\p{L}+(?:ar|er|ir)|importante|segura?|d[eé]bil|fuerte|incorrecta?|correcta?|privada?|secreta?|esta|esa|igual|vieja|nueva|larga|corta|f[aá]cil|dif[ií]cil|necesaria|obligatoria)$", U);
    private static final Pattern LARGO = Pattern.compile("(?<!\\d)\\d(?:[ -]?\\d){12,18}(?!\\d)");

    static String tapar(String texto) {
        String t = texto == null ? "" : texto;
        Matcher m = LARGO.matcher(t);
        StringBuffer b = new StringBuffer();
        while (m.find()) m.appendReplacement(b, Matcher.quoteReplacement(esTarjeta(m.group().replaceAll("\\D", "")) ? TARJETA : m.group()));
        t = m.appendTail(b).toString();
        m = DICHA.matcher(t); b = new StringBuffer();
        while (m.find()) m.appendReplacement(b, Matcher.quoteReplacement(COMUN.matcher(m.group(2)).matches() ? m.group() : m.group(1) + TAPADO));
        t = m.appendTail(b).toString();
        m = NUMERO.matcher(t); b = new StringBuffer();
        while (m.find()) m.appendReplacement(b, Matcher.quoteReplacement(m.group(1) + TAPADO));
        return m.appendTail(b).toString();
    }
    static boolean llevaClave(String texto) { return !tapar(texto).equals(texto == null ? "" : texto); }
    static boolean esTarjeta(String n) {
        if (!n.matches("\\d{13,19}") || n.matches("(\\d)\\1+")) return false;
        int s = 0;
        for (int i = 0; i < n.length(); i++) { int d = n.charAt(n.length() - 1 - i) - '0'; if (i % 2 == 1) { d *= 2; if (d > 9) d -= 9; } s += d; }
        return s % 10 == 0;
    }

    private static String llano(String t) { return t == null ? "" : java.text.Normalizer.normalize(t, java.text.Normalizer.Form.NFD).replaceAll("\\p{M}+", "").toLowerCase(java.util.Locale.ROOT).replaceAll("[¡!¿?«»\"'.,;:]+(?=\\s|$)|^[¡¿«\"']+|(?<=\\s)[¡¿«\"']+", "").replaceAll("\\s+", " ").trim(); }
}
