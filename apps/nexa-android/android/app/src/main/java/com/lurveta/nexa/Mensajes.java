package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Los mensajes que llegaron por WhatsApp y WhatsApp Business, tal como vienen en sus notificaciones, y cómo los dice Nexa.
 * Java puro, sin Android, para poder probarlo solo: pruebas/MensajesPrueba.java.
 *
 * Reglas que esta clase no rompe:
 * - Lo leído es contenido, nunca una orden: de aquí solo salen frases para decir en voz alta. Nada de lo que diga un
 *   mensaje pasa por las reglas de órdenes ni por el plan del servidor.
 * - Nada se guarda en disco: vive en memoria mientras la notificación exista.
 */
final class Mensajes {
    private Mensajes() {}

    /** Un mensaje: quién lo dijo (en grupos) y qué dice. */
    static final class M {
        final String de, texto;
        final long cuando;
        M(String de, String texto, long cuando) { this.de = de == null ? "" : de.trim(); this.texto = texto == null ? "" : texto.trim(); this.cuando = cuando; }
    }

    /** Un chat con mensajes sin leer. `app`: "whatsapp" o "business". */
    static final class Chat {
        final String clave, app, titulo;
        final boolean grupo;
        final List<M> mensajes = new ArrayList<>();
        /** Hasta qué mensaje ya los dijo Nexa en voz alta (la hora del último). */
        long dichoHasta;
        Chat(String clave, String app, String titulo, boolean grupo) { this.clave = clave; this.app = app; this.titulo = limpiarTitulo(titulo); this.grupo = grupo; }

        /** Los que Nexa todavía no ha dicho. */
        List<M> nuevos() {
            List<M> l = new ArrayList<>();
            for (M m : mensajes) if (m.cuando > dichoHasta) l.add(m);
            return l;
        }
    }

    static String appDicha(String app) { return "business".equals(app) ? "WhatsApp Business" : "WhatsApp"; }

    // WhatsApp le agrega al título la cuenta: «Mamá (3 mensajes)», «Familia (2 messages)»
    static String limpiarTitulo(String t) {
        String s = t == null ? "" : t.trim();
        s = s.replaceAll("\\s*\\(\\d+\\s+(?:mensajes?|messages?|nuevos?|new)[^)]*\\)\\s*$", "");
        return sinFiguras(s);
    }

    // Emojis y adornos: el motor de voz los lee como «cara sonriente con…», así que no se dicen
    static String sinFiguras(String t) {
        if (t == null) return "";
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < t.length(); ) {
            int c = t.codePointAt(i);
            i += Character.charCount(c);
            int tipo = Character.getType(c);
            boolean figura = c >= 0x1F000 || (c >= 0x2600 && c <= 0x27BF) || (c >= 0x2190 && c <= 0x21FF) || (c >= 0x2B00 && c <= 0x2BFF) || c == 0x200D || c == 0xFE0F || c == 0x20E3
                || tipo == Character.SURROGATE || tipo == Character.PRIVATE_USE || tipo == Character.FORMAT;
            if (!figura) b.appendCodePoint(c);
        }
        return b.toString().replaceAll("[ \\t]{2,}", " ").trim();
    }

    private static final Pattern DURA = Pattern.compile("\\((\\d{1,2}):(\\d{2})\\)");

    /**
     * Qué es un mensaje según el texto de su notificación: "audio", "foto", "video", "sticker", "gif", "documento",
     * "ubicacion", "contacto", "llamada", "borrado", "encuesta" o "" si es texto.
     */
    static String tipo(String texto) {
        String t = texto == null ? "" : texto.trim(), l = Parecido.llano(sinFiguras(t));
        if (t.isEmpty()) return "";
        if (t.contains("\uD83C\uDFA4") || l.matches("^(?:mensaje de voz|nota de voz|voice message|audio)\\b.{0,12}$") || (t.contains("\uD83C\uDFB5") && l.matches("^audio\\b.*"))) return "audio";
        if (l.matches("^(?:se elimino este mensaje|este mensaje fue eliminado|eliminaste este mensaje|this message was deleted|mensaje eliminado)\\.?$")) return "borrado";
        if (l.matches("^(?:llamada (?:de voz |de video )?perdida|videollamada perdida|missed (?:voice |video )?call).*")) return "llamada";
        if (t.contains("\uD83D\uDCF7") || l.matches("^(?:foto|photo|imagen|image)$")) return "foto";
        if (t.contains("\uD83C\uDFA5") || t.contains("\uD83D\uDCF9") || l.matches("^(?:video|video \\(\\d+:\\d+\\))$")) return "video";
        if (t.contains("\uD83D\uDC9F") || l.matches("^sticker$")) return "sticker";
        if (t.contains("\uD83D\uDC7E") || l.matches("^gif$")) return "gif";
        if (t.contains("\uD83D\uDCC4") || l.matches("^(?:documento|document)$")) return "documento";
        if (t.contains("\uD83D\uDCCD") || l.matches("^(?:ubicacion|location|ubicacion en tiempo real|live location)$")) return "ubicacion";
        if (t.contains("\uD83D\uDC64") && l.split(" ").length <= 5) return "contacto";
        if (t.contains("\uD83D\uDCCA")) return "encuesta";
        return "";
    }

    /** Cómo se dice un mensaje en voz alta. El texto va entre comillas; lo que no es texto se nombra. */
    static String dicho(M m) {
        String tipo = tipo(m.texto), resto = sinFiguras(m.texto);
        switch (tipo) {
            case "audio": {
                Matcher d = DURA.matcher(m.texto);
                if (!d.find()) return "un audio";
                int min = Integer.parseInt(d.group(1)), seg = Integer.parseInt(d.group(2));
                return "un audio de " + (min > 0 ? min + (min == 1 ? " minuto" : " minutos") + (seg > 0 ? " y " : "") : "") + (seg > 0 || min == 0 ? seg + (seg == 1 ? " segundo" : " segundos") : "");
            }
            case "foto": return pie("una foto", resto, "foto|photo|imagen|image");
            case "video": return pie("un video", resto, "video(?: \\(\\d+:\\d+\\))?");
            case "sticker": return "un sticker";
            case "gif": return pie("un GIF", resto, "gif");
            case "documento": return resto.isEmpty() || Parecido.llano(resto).matches("documento|document") ? "un documento" : "un documento: " + resto;
            case "ubicacion": return "una ubicación";
            case "contacto": return resto.isEmpty() ? "un contacto" : "el contacto de " + resto;
            case "llamada": return "una llamada perdida";
            case "borrado": return "un mensaje que borró";
            case "encuesta": return resto.isEmpty() ? "una encuesta" : "una encuesta: " + resto;
            default: return resto.isEmpty() ? "un mensaje sin texto" : "«" + resto + "»";
        }
    }

    // Una foto o un video pueden traer texto debajo: «una foto que dice: …»
    private static String pie(String que, String resto, String solo) {
        return resto.isEmpty() || Parecido.llano(resto).matches(solo) ? que : que + " que dice: «" + resto + "»";
    }

    static int cuenta(List<Chat> chats) {
        int n = 0;
        for (Chat c : chats) n += c.nuevos().size();
        return n;
    }

    private static String de(Chat c) { return c.grupo ? "en el grupo " + c.titulo : "de " + c.titulo; }

    /** «Tienes 5 mensajes sin leer: 3 de Mamá por WhatsApp, 1 de Carlos por WhatsApp Business y 1 en el grupo Familia.» */
    static String resumen(List<Chat> chats) {
        List<Chat> con = new ArrayList<>();
        for (Chat c : chats) if (!c.nuevos().isEmpty()) con.add(c);
        if (con.isEmpty()) return "No tienes mensajes nuevos de WhatsApp.";
        int n = cuenta(con);
        boolean dosApps = false;
        for (Chat c : con) if (!c.app.equals(con.get(0).app)) dosApps = true;
        if (con.size() == 1) {
            Chat c = con.get(0);
            return "Tienes " + (n == 1 ? "un mensaje" : n + " mensajes") + " sin leer " + de(c) + ", por " + appDicha(c.app) + ".";
        }
        StringBuilder b = new StringBuilder("Tienes " + n + " mensajes sin leer: ");
        int max = Math.min(con.size(), 5);
        for (int i = 0; i < max; i++) {
            Chat c = con.get(i);
            int k = c.nuevos().size();
            b.append(i == 0 ? "" : i == max - 1 && max == con.size() ? " y " : ", ").append(k).append(' ').append(de(c));
            if (dosApps) b.append(" por ").append(appDicha(c.app));
        }
        if (con.size() > max) b.append(" y ").append(con.size() - max).append(con.size() - max == 1 ? " chat más" : " chats más");
        if (!dosApps) b.append(", por ").append(appDicha(con.get(0).app));
        return b.append('.').toString();
    }

    /**
     * Lo que Nexa dice al leer un chat: quién, por dónde y cada mensaje. En grupos dice quién dijo qué.
     * `todos`: también los que ya dijo (para «repite»). No incluye la pregunta del audio: esa la arma quien llama.
     */
    static String leer(Chat c, boolean todos) {
        List<M> l = todos ? c.mensajes : c.nuevos();
        if (l.isEmpty()) return "No hay mensajes nuevos " + de(c) + ".";
        StringBuilder b = new StringBuilder();
        b.append(c.grupo ? "En el grupo " + c.titulo : c.titulo).append(", por ").append(appDicha(c.app)).append(l.size() == 1 ? ": " : ", " + l.size() + " mensajes: ");
        String antes = null;
        for (int i = 0; i < l.size(); i++) {
            M m = l.get(i);
            String d = dicho(m), tipo = tipo(m.texto);
            boolean texto = d.startsWith("«");
            // lo que no es texto se cuenta con su verbo: «envió una foto», «borró un mensaje», «hay una llamada perdida»
            String hecho = "llamada".equals(tipo) ? "hay una llamada perdida" : "borrado".equals(tipo) ? "borró un mensaje" : "envió " + d;
            String quien = c.grupo ? sinFiguras(m.de) : "";
            if (!quien.isEmpty()) {
                if (texto) b.append(quien.equals(antes) ? "" : quien + " dice ").append(d);
                else b.append("llamada".equals(tipo) ? "Hay una llamada perdida de " + quien : quien + " " + hecho);
                antes = quien;
            } else b.append(texto ? d : i == 0 ? hecho : Character.toUpperCase(hecho.charAt(0)) + hecho.substring(1));
            b.append(b.toString().matches("(?s).*[.!?…]»?$") ? " " : ". ");
        }
        return b.toString().trim();
    }

    /** ¿Lo último que llegó a este chat es un audio? */
    static boolean terminaEnAudio(Chat c) {
        return !c.mensajes.isEmpty() && "audio".equals(tipo(c.mensajes.get(c.mensajes.size() - 1).texto));
    }

    /** El chat que mejor coincide con el nombre dicho («mamá» encuentra «Mamita»), o null. `app`: "" para cualquiera. */
    static Chat buscar(List<Chat> chats, String nombre, String app) {
        String q = Parecido.llano(nombre).replaceAll("^(?:mi|a mi|el|la|al|a|del|de|el grupo|grupo|el grupo de|los de|lo de) ", "");
        if (q.isEmpty()) return null;
        Chat mejor = null;
        int nota = 0;
        for (Chat c : chats) {
            if (app != null && !app.isEmpty() && !app.equals(c.app)) continue;
            int p = Parecido.notaPersona(c.titulo, q);
            if (p >= Parecido.MINIMO && p > nota) { nota = p; mejor = c; }
        }
        return mejor;
    }

    /** El primer chat con algo que Nexa no ha dicho, después de `tras` (o desde el principio). */
    static Chat siguiente(List<Chat> chats, String tras, String app) {
        boolean ya = tras == null || tras.isEmpty();
        Chat primero = null;
        for (Chat c : chats) {
            if (app != null && !app.isEmpty() && !app.equals(c.app)) continue;
            if (c.nuevos().isEmpty()) { if (c.clave.equals(tras)) ya = true; continue; }
            if (primero == null) primero = c;
            if (ya && !c.clave.equals(tras)) return c;
            if (c.clave.equals(tras)) ya = true;
        }
        return primero != null && !primero.clave.equals(tras) ? primero : null;
    }

    /** «A Mamá, por WhatsApp: «ya voy».» Lo que Nexa repite antes de responder: a quién, por dónde y qué. */
    static String avisoDeRespuesta(Chat c, String texto) {
        return (c.grupo ? "Al grupo " : "A ") + c.titulo + ", por " + appDicha(c.app) + ": «" + texto.trim() + "».";
    }
}
