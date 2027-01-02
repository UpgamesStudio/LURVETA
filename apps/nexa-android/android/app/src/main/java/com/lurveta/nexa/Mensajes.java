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
        b.append(c.grupo ? "En el grupo " + c.titulo : quienEs(c.titulo)).append(", por ").append(appDicha(c.app)).append(l.size() == 1 ? ": " : ", " + l.size() + " mensajes: ");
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

    /** WhatsApp pone «~» delante del nombre que eligió alguien que no está en los contactos. Dicho en voz, eso no se oye: se dice. */
    static String quienEs(String titulo) { return titulo != null && titulo.trim().startsWith("~") ? "Un número que no tienes guardado, que se hace llamar " + nombreLimpio(titulo) : titulo; }
    static String nombreLimpio(String titulo) { return titulo == null ? "" : titulo.trim().replaceFirst("^~\\s*", ""); }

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
            if (p >= Parecido.MINIMO && c.titulo.trim().startsWith("~")) p = 1;          // solo si no hay otro
            else if (p < Parecido.MINIMO) continue;
            if (p > nota) { nota = p; mejor = c; }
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

    // ── 0.6.4: el chat abierto, leído de la pantalla ─────────────────────────────────────────────────────────────────
    // Su regla del 24 de diciembre: «no importa si está abierta, cerrada, si está en notificaciones o no, si ya fue abierto,
    // si es el último o no: tiene que cumplir la orden». La notificación queda solo como atajo; el camino de siempre es abrir
    // el chat, leer lo que se ve y subir hasta lo pedido. Lo que se lee aquí es contenido: solo sale como frase para decir.

    /** Un pedazo de la pantalla tal como lo da la accesibilidad (id, texto, descripción, si se toca y dónde está). */
    static final class Pieza {
        final String id, texto, desc; final boolean clic; final int izq, arriba, der, abajo;
        Pieza(String id, String texto, String desc, boolean clic, int izq, int arriba, int der, int abajo) {
            this.id = id == null ? "" : id; this.texto = texto == null ? "" : texto.trim(); this.desc = desc == null ? "" : desc.trim(); this.clic = clic;
            this.izq = izq; this.arriba = arriba; this.der = der; this.abajo = abajo;
        }
        int cx() { return (izq + der) / 2; }
        int cy() { return (arriba + abajo) / 2; }
    }

    /** Un mensaje del chat a la vista: texto, audio, borrado, foto, video o documento; suyo o de la otra persona. */
    static final class Burbuja {
        String tipo = "texto", texto = "", autor = "", dia = "", duracion = "";
        boolean mia, descargar;
        int y, botonX, botonY;                // dónde está su botón (audio), para tocarlo
        String clave() { return tipo + "|" + mia + "|" + texto + "|" + duracion + "|" + autor; }
        @Override public String toString() { return (mia ? "yo" : "otro") + ":" + tipo + (texto.isEmpty() ? "" : ":" + texto) + (duracion.isEmpty() ? "" : ":" + duracion) + (dia.isEmpty() ? "" : "@" + dia) + (descargar ? ":sin-bajar" : ""); }
    }

    static final String PLAY = "^(?:reproducir|play|reproduce|escuchar|oir)\\b.*";
    static final String PAUSA = "^(?:pausar|pausa|pause|detener)\\b.*";
    static final String BAJAR = "^(?:descargar|download|bajar|toca para descargar|tap to download)\\b.*";
    private static final String HORA = "^\\d{1,2}:\\d{2}(?:\\s?(?:a|p)\\.?\\s?m\\.?)?$";
    private static final String BORRADO = "^(?:se elimino este mensaje|eliminaste este mensaje|este mensaje fue eliminado|mensaje eliminado|this message was deleted|you deleted this message)\\.?$";
    private static final String DIA_LETRERO = "^(?:hoy|ayer|today|yesterday|lunes|martes|miercoles|jueves|viernes|sabado|domingo|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\\d{1,2}/\\d{1,2}/\\d{2,4}|\\d{1,2} de [a-z]+(?: de \\d{4})?|[a-z]+ \\d{1,2}, \\d{4})$";

    static boolean esBotonDeAudio(Pieza p) {
        String e = Parecido.llano(p.desc.isEmpty() ? p.texto : p.desc), id = p.id.toLowerCase();
        if (e.length() > 48) return false;
        boolean porId = id.matches(".*:id/(?:control_btn|voice_note_\\w*|audio_play\\w*|play_button|ptt_\\w*|.*_play_\\w*|audio_control\\w*)$");
        boolean porNombre = e.matches(PLAY) || e.matches(PAUSA) || (e.matches(BAJAR) && (id.contains("control") || id.contains("audio") || id.contains("voice") || id.contains("ptt") || id.contains("download")));
        return (p.clic || porId) && (porId || porNombre);
    }

    /**
     * Las burbujas que se ven, de arriba abajo. `ancho`: el ancho de la pantalla; `desde`/`hasta`: la franja de los
     * mensajes (debajo del título y encima del campo de escribir).
     */
    static List<Burbuja> burbujas(List<Pieza> piezas, int ancho, int desde, int hasta) {
        List<Pieza> en = new ArrayList<>();
        for (Pieza p : piezas) if (p.cy() > desde && p.cy() < hasta && p.der > p.izq) en.add(p);
        en.sort((a, b) -> a.arriba != b.arriba ? Integer.compare(a.arriba, b.arriba) : Integer.compare(a.izq, b.izq));
        boolean conIds = false;
        for (Pieza p : en) if (p.id.endsWith(":id/message_text")) { conIds = true; break; }
        List<Burbuja> l = new ArrayList<>();
        List<Pieza> autores = new ArrayList<>(), duraciones = new ArrayList<>(), marcas = new ArrayList<>();
        for (Pieza p : en) {
            if (p.id.endsWith(":id/status") || p.id.endsWith(":id/message_status")) marcas.add(p);      // los chulos: solo en lo suyo
            if (p.id.contains("name_in_group") || p.id.endsWith(":id/author") || p.id.endsWith(":id/sender_name")) autores.add(p);
            if (p.id.contains("duration") && p.texto.matches("\\d{1,2}:\\d{2}")) duraciones.add(p);
        }
        String dia = "";
        for (Pieza p : en) {
            String t = Parecido.llano(p.texto), d = Parecido.llano(p.desc);
            // El letrero del día, en el centro: «HOY», «AYER», «LUNES», «12/12/2026»
            if (!t.isEmpty() && (p.id.contains("date_divider") || p.id.contains("day_divider") || (t.matches(DIA_LETRERO) && Math.abs(p.cx() - ancho / 2) < ancho * 0.18))) { dia = t; continue; }
            if (esBotonDeAudio(p)) {
                Burbuja b = new Burbuja();
                b.tipo = "audio"; b.dia = dia; b.y = p.cy(); b.botonX = p.cx(); b.botonY = p.cy();
                b.descargar = (d.isEmpty() ? t : d).matches(BAJAR);
                b.mia = p.izq > ancho * 0.30 || conChulo(marcas, p);
                for (Pieza q : duraciones) if (Math.abs(q.cy() - p.cy()) < Math.max(80, (p.abajo - p.arriba) * 2)) b.duracion = q.texto;
                autor(b, autores, p);
                // Dos piezas del mismo audio (el botón y su ícono) no son dos audios
                if (!l.isEmpty() && "audio".equals(l.get(l.size() - 1).tipo) && Math.abs(l.get(l.size() - 1).y - b.y) < 40) continue;
                l.add(b);
                continue;
            }
            if (t.isEmpty() || p.clic && !p.id.endsWith(":id/message_text")) continue;
            boolean esTexto = conIds ? p.id.endsWith(":id/message_text") : !p.texto.toLowerCase().replace('\u00a0', ' ').replace('\u202f', ' ').matches(HORA) && !p.id.contains("duration") && !p.id.contains("date") && !p.id.contains("status") && !autores.contains(p) && t.length() > 0;
            boolean borrado = t.matches(BORRADO);
            if (!esTexto && !borrado) continue;
            Burbuja b = new Burbuja();
            b.tipo = borrado ? "borrado" : "texto"; b.texto = p.texto; b.dia = dia; b.y = p.cy();
            b.mia = p.izq > ancho * 0.30 || conChulo(marcas, p);
            autor(b, autores, p);
            l.add(b);
        }
        return l;
    }

    // Un mensaje largo suyo empieza casi a la izquierda: lo dice el chulo de enviado que tiene en su esquina
    private static boolean conChulo(List<Pieza> marcas, Pieza p) {
        for (Pieza m : marcas) if (m.cy() >= p.arriba - 10 && m.cy() <= p.abajo + 80 && m.izq >= p.izq) return true;
        return false;
    }

    private static void autor(Burbuja b, List<Pieza> autores, Pieza p) {
        Pieza mejor = null;
        for (Pieza a : autores) if (a.abajo <= p.arriba + 6 && p.arriba - a.abajo < 140 && Math.abs(a.izq - p.izq) < 200 && (mejor == null || a.abajo > mejor.abajo)) mejor = a;
        if (mejor != null) b.autor = mejor.texto.replaceAll("^~\\s*", "");
    }

    /**
     * Junta lo que se vio al subir (`viejas`, más arriba en el chat) con lo que ya se tenía (`nuevas`): se quita lo que
     * aparece en las dos. Devuelve la lista completa, de lo más viejo a lo más nuevo.
     */
    static List<Burbuja> juntar(List<Burbuja> viejas, List<Burbuja> nuevas) {
        int max = Math.min(viejas.size(), nuevas.size()), k = 0;
        for (int n = max; n > 0; n--) {
            boolean igual = true;
            for (int i = 0; i < n && igual; i++) igual = viejas.get(viejas.size() - n + i).clave().equals(nuevas.get(i).clave());
            if (igual) { k = n; break; }
        }
        // Lo que se vio otra vez, arriba ya con su letrero de día: se queda con ese día
        for (int i = 0; i < k; i++) if (nuevas.get(i).dia.isEmpty()) nuevas.get(i).dia = viejas.get(viejas.size() - k + i).dia;
        List<Burbuja> r = new ArrayList<>(viejas.subList(0, viejas.size() - k));
        r.addAll(nuevas);
        // Los de arriba de la pantalla, sin letrero a la vista, son del mismo día que lo anterior
        String dia = "";
        for (Burbuja b : r) { if (b.dia.isEmpty()) b.dia = dia; else dia = b.dia; }
        return r;
    }

    /** Lo que se pidió del chat: «el penúltimo audio», «el mensaje de ayer», «el que habla del almuerzo», «mi audio», «los audios». */
    static final class Pedido {
        String tipo = "cualquiera", dia, sobre;      // tipo: audio | texto | cualquiera
        boolean mio, todos;
        int cual = 1, orden;                           // cual: desde el final (1 = el último); orden: dentro de lo último que mandó
    }

    /** Lo elegido: los mensajes, en orden; `falta`: hay que subir más en el chat para encontrarlo. */
    static final class Eleccion {
        final List<Burbuja> burbujas = new ArrayList<>();
        boolean falta;
        String porQue = "";                           // si no hay nada: qué buscó
    }

    /**
     * Elige en las burbujas (de lo más viejo a lo más nuevo). `diaDeHoy`: 1 = domingo … 7 = sábado; sirve para «antier» y
     * «el lunes», que WhatsApp escribe como el nombre del día. `masArriba`: todavía se puede subir en el chat.
     */
    static Eleccion elegir(List<Burbuja> bs, Pedido p, int diaDeHoy, boolean masArriba) {
        Eleccion e = new Eleccion();
        boolean audio = "audio".equals(p.tipo), texto = "texto".equals(p.tipo);
        List<Burbuja> c = new ArrayList<>();
        for (Burbuja b : bs) {
            if (b.mia != p.mio) continue;
            if (audio && !"audio".equals(b.tipo)) continue;
            if (texto && "audio".equals(b.tipo)) continue;
            if (p.dia != null && !esDia(b.dia, p.dia, diaDeHoy)) continue;
            if (p.sobre != null && !habla(b, p.sobre)) continue;
            c.add(b);
        }
        // ¿Ya se ve un día más viejo que el pedido? Entonces no hace falta subir más
        boolean pasoDelDia = false;
        if (p.dia != null) { int k = primero(bs, p.dia, diaDeHoy); for (int i = 0; i < k && k < bs.size(); i++) if (!bs.get(i).dia.isEmpty() && !esDia(bs.get(i).dia, p.dia, diaDeHoy)) pasoDelDia = true; }
        if (p.todos && audio) {
            // Los audios seguidos de lo último que mandó (o de ese día), en orden
            List<Burbuja> bloque = p.dia != null ? c : ultimoBloque(bs, p.mio, "audio");
            e.burbujas.addAll(bloque);
            if (bloque.isEmpty()) { e.falta = masArriba && !pasoDelDia; e.porQue = "ningún audio"; }
            return e;
        }
        if (p.orden > 0) {
            List<Burbuja> bloque = ultimoBloque(bs, p.mio, audio ? "audio" : texto ? "texto" : null);
            if (bloque.size() >= p.orden) { e.burbujas.add(bloque.get(p.orden - 1)); return e; }
            e.porQue = "solo " + bloque.size(); return e;
        }
        // Leer sin más detalles: lo último que escribió la otra persona, todo seguido (hasta seis mensajes)
        if (!audio && !p.mio && p.dia == null && p.sobre == null && p.cual == 1) {
            List<Burbuja> bloque = ultimoBloque(bs, false, null);
            int desde = Math.max(0, bloque.size() - 6);
            e.burbujas.addAll(bloque.subList(desde, bloque.size()));
            if (bloque.isEmpty()) { e.falta = masArriba; e.porQue = "ningún mensaje de la otra persona"; }
            return e;
        }
        if (c.size() >= p.cual) {
            Burbuja b = c.get(c.size() - p.cual);
            e.burbujas.add(b);
            return e;
        }
        e.falta = masArriba && !pasoDelDia;
        e.porQue = c.isEmpty() ? "nada" : "solo " + c.size();
        return e;
    }

    private static int primero(List<Burbuja> bs, String dia, int hoy) {
        for (int i = 0; i < bs.size(); i++) if (esDia(bs.get(i).dia, dia, hoy)) return i;
        return bs.size();
    }

    /** Los últimos mensajes seguidos de un lado (de la otra persona, o suyos), sin cortar por fotos o textos entre medio. */
    private static List<Burbuja> ultimoBloque(List<Burbuja> bs, boolean mio, String tipo) {
        List<Burbuja> l = new ArrayList<>();
        int i = bs.size() - 1;
        while (i >= 0 && bs.get(i).mia != mio) i--;                 // lo último del otro lado no cuenta
        for (; i >= 0 && bs.get(i).mia == mio; i--) if (tipo == null || tipo.equals(bs.get(i).tipo) || ("texto".equals(tipo) && "borrado".equals(bs.get(i).tipo))) l.add(0, bs.get(i));
        return l;
    }

    private static final String[] SEMANA = { "domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado" };
    private static final String[] WEEK = { "sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday" };

    /** ¿El letrero del día (`letrero`, como lo escribe WhatsApp) es el día pedido? */
    static boolean esDia(String letrero, String pedido, int diaDeHoy) {
        String l = Parecido.llano(letrero), p = Parecido.llano(pedido);
        if (l.isEmpty()) return false;
        if (p.equals("hoy") || p.startsWith("esta ")) return l.equals("hoy") || l.equals("today");
        if (p.equals("ayer") || p.equals("anoche")) return l.equals("ayer") || l.equals("yesterday");
        if (p.equals("antier")) { int k = ((diaDeHoy - 1 + 5) % 7); return l.equals(SEMANA[k]) || l.equals(WEEK[k]); }
        for (int k = 0; k < 7; k++) if (p.equals(SEMANA[k])) {
            if (l.equals(SEMANA[k]) || l.equals(WEEK[k])) return true;
            int hace = ((diaDeHoy - 1) - k + 7) % 7;
            return (hace == 0 && (l.equals("hoy") || l.equals("today"))) || (hace == 1 && (l.equals("ayer") || l.equals("yesterday")));
        }
        return l.equals(p);
    }

    private static boolean habla(Burbuja b, String sobre) {
        if (!"texto".equals(b.tipo)) return false;
        String t = Parecido.llano(b.texto);
        int pesadas = 0, estan = 0;
        for (String w : Parecido.llano(sobre).split(" ")) {
            if (w.length() < 4 && !w.matches("\\d+")) continue;
            pesadas++;
            String raiz = w.length() > 5 ? w.substring(0, w.length() - 1) : w;      // «almuerzo» también encuentra «almuerzos»
            if (t.contains(raiz)) estan++;
        }
        return pesadas > 0 ? estan == pesadas : t.contains(Parecido.llano(sobre));
    }

    /** Lo elegido, dicho en voz alta: «Mamita te escribió: «…». «…».» */
    static String leerBurbujas(List<Burbuja> bs, String quien, boolean grupo) {
        StringBuilder b = new StringBuilder();
        String antes = null;
        for (Burbuja x : bs) {
            String autor = x.mia ? "Tú" : grupo && !x.autor.isEmpty() ? x.autor : quien;
            String dice = "audio".equals(x.tipo) ? "un audio" + (x.duracion.isEmpty() ? "" : " de " + duracionDicha(x.duracion))
                : "borrado".equals(x.tipo) ? (x.mia ? "un mensaje que borraste" : "un mensaje que se borró; ya no se puede leer")
                : "«" + x.texto + "»";
            if (!autor.equals(antes)) {
                if (b.length() > 0) b.append(' ');
                b.append(autor).append(x.mia ? " escribiste: " : " escribió: ").append(dice).append('.');
                antes = autor;
            } else b.append(' ').append(Character.toUpperCase(dice.charAt(0))).append(dice.substring(1)).append('.');
        }
        return b.toString().replace("«».", "un mensaje sin texto.").replace("..", ".").replace("».", "».").trim();
    }

    /** «0:07» → «7 segundos»; «1:20» → «1 minuto y 20 segundos». */
    static String duracionDicha(String d) {
        Matcher x = Pattern.compile("^(\\d{1,2}):(\\d{2})$").matcher(d == null ? "" : d.trim());
        if (!x.matches()) return d;
        int m = Integer.parseInt(x.group(1)), s = Integer.parseInt(x.group(2));
        String seg = s == 1 ? "1 segundo" : s + " segundos";
        return m == 0 ? seg : (m == 1 ? "1 minuto" : m + " minutos") + (s == 0 ? "" : " y " + seg);
    }

    /** Segundos de «1:20», o -1. */
    static int segundos(String d) {
        Matcher x = Pattern.compile("^(\\d{1,2}):(\\d{2})$").matcher(d == null ? "" : d.trim());
        return x.matches() ? Integer.parseInt(x.group(1)) * 60 + Integer.parseInt(x.group(2)) : -1;
    }
}
