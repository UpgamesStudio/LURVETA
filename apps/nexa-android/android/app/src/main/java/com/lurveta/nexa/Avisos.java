package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// «Avísame si llega alguna notificación» (0.6, punto 2). Reglas puras, sin Android, para probarlas una por una:
// qué pidió la persona, qué notificaciones cuentan para ese pedido, cuáles nunca se dicen en voz alta y cómo se
// anuncian. Lo que llega nunca es una orden para Nexa: de una notificación solo se dice de quién es y de qué app.
final class Avisos {
    private Avisos() {}

    private static final String AVISA = "(?:avisa|avisame|avisarme|me avisas|dime|cuentame|anuncia|anunciame)";
    private static final String LLEGA = "(?:llega|llegue|llegan|lleguen|entra|entre|cae|caiga|aparece|aparezca|sale|salga)";
    private static final String ALGO = "(?:(?:alguna|una|otra|cualquier|alguna otra) )?(?:notificacion|notificaciones|algo|cualquier cosa|algun mensaje|un mensaje|mensajes|algo nuevo|una cosa)";
    private static final String CUANDO = "(?:si|cuando|apenas|en cuanto|tan pronto)";
    private static final String ESCRIBE = "(?:escribe|escriba|escriben|escriban|habla|hable|responde|responda|contesta|conteste|manda algo|mande algo|manda mensaje|mande mensaje|manda un mensaje|mande un mensaje|texta|textea)";
    private static final String RATO = "(?: (?:por|durante|en) (?:los proximos |las proximas |la proxima )?(media hora|un cuarto de hora|(?:una|un|dos|tres|cuatro|cinco|seis|ocho|diez|quince|veinte|treinta|\\d{1,3}) (?:horas?|minutos?|min)))?";

    private static Matcher m(String re, String l) { Matcher x = Pattern.compile(re).matcher(l); return x.matches() ? x : null; }

    /** La orden como un paso «avisos», o null si la frase no habla de esto. */
    static String entender(String original) {
        String o = original == null ? "" : original.trim().replaceAll("[.]+$", "").trim();
        String antes;
        do { antes = o; o = o.replaceAll("(?i)^(?:porfa|por favor|oye|mira|a ver|bueno|listo|ahora|entonces|y)[ ,]+", "").replaceAll("(?i)[ ,]+(?:por favor|porfa|porfis|gracias)$", "").trim(); } while (!o.equals(antes));
        String l = Ordenes.llano(o);
        if (l.length() != o.length() || l.isEmpty()) return null;
        Matcher x;

        // Apagarlo
        if (m("(?:ya )?no me (?:avises|anuncies|leas|digas)(?: mas| nada| nada mas)?(?: (?:de )?(?:las |mis |los )?(?:notificaciones|mensajes)(?: de (?:whatsapp business|whatsapp|wasap))?| lo que (?:llega|llegue))?(?: en voz alta)?(?: (?:cuando|que) (?:lleguen|llegan))?|(?:deja|para|pare) de (?:avisar|avisarme|anunciar|anunciarme)(?: .*)?|(?:quita|quitame|apaga|para|desactiva|cancela) (?:los|el|mis) avisos?(?: de (?:las )?notificaciones)?|ya no (?:mas )?avisos", l) != null)
            return "[" + Ordenes.paso("avisos", "modo", "apagar") + "]";

        // Preguntar por lo que ya llegó (no enciende nada)
        if (m("(?:cual (?:fue|es|era) (?:mi|la) ultima notificacion|(?:que|cual) fue lo ultimo que (?:me )?llego|(?:lee|leeme|dime|repite|repiteme) (?:mi |la )?ultima notificacion|que fue (?:eso|lo) que (?:me )?(?:llego|sono))", l) != null)
            return "[" + Ordenes.paso("avisos", "modo", "ultima") + "]";
        if (m("cuantas notificaciones (?:tengo|hay|me quedan)(?: (?:sin (?:ver|leer|abrir)|pendientes|nuevas))?|tengo notificaciones(?: (?:nuevas|pendientes|sin (?:ver|leer)))?", l) != null)
            return "[" + Ordenes.paso("avisos", "modo", "cuantas") + "]";
        if ((x = m("que (?:me )?(?:llego|ha llegado|han mandado|han escrito|hay de nuevo) (?:de|del|en|por|al) (?:el |la )?(.+?)(?: hoy)?", l)) != null && !x.group(1).matches("(?:nuevo|hoy|whatsapp|wasap|guasap|whatsapp business|mensajes?|(?:mi |la )?pantalla|frente|(?:mi |la )?camara|(?:mis |las )?notificaciones)"))
            return "[" + Ordenes.paso("avisos", "modo", "lista", "quien", sub(o, x, 1)) + "]";
        if (m("que notificaciones (?:tengo|hay|me llegaron|me han llegado)(?: hoy)?|(?:lee|leeme|dime|revisa|revisame) (?:mis|las) notificaciones(?: de hoy)?|que (?:me )?(?:ha llegado|llego) hoy|que hay de nuevo en (?:mis|las) notificaciones", l) != null)
            return "[" + Ordenes.paso("avisos", "modo", "lista") + "]";

        // 0.6.4: leerlos en voz alta apenas llegan (WhatsApp y WhatsApp Business): «léeme los mensajes cuando lleguen»
        if ((x = m("(?:lee|leeme|leer|leas|lees)(?: en voz alta)? (?:los |mis |todos los |todos mis )?(?:mensajes|whatsapps?|wasaps?)(?: (?:de|del|por|en)(?: el)? (?:whatsapp business|whatsapp|wasap))?(?: en voz alta)? (?:cuando|apenas|en cuanto|a medida que|que|segun) (?:me )?(?:lleguen|llegan|vayan llegando|van llegando|entren|caigan|escriban|manden)" + RATO, l)) != null
            || (x = m("(?:cuando|apenas|en cuanto) (?:me )?(?:lleguen|llegue|escriban|escriba alguien) (?:mensajes?|whatsapps?)?(?: de (?:whatsapp business|whatsapp|wasap))? ?(?:lee(?:melos|melo|los|lo)?|leeme)(?: en voz alta)?" + RATO, l)) != null)
            return "[" + Ordenes.paso("avisos", "modo", "leer", "minutos", minutos(x.group(1))) + "]";
        // Encenderlo: solo lo urgente
        if ((x = m("(?:" + AVISA + " )?(?:solo|solamente|unicamente|nada mas) (?:si es |si son |cuando sea |cuando sean |lo |las? |los? )?(?:urgentes?|importantes?)(?: .*?)??" + RATO, l)) != null)
            return "[" + Ordenes.paso("avisos", "modo", "urgente", "minutos", minutos(x.group(1))) + "]";
        // …de una persona: «avísame si escribe mamita», «avísame cuando me responda Nati»
        if ((x = m(AVISA + " " + CUANDO + " (?:me )?" + ESCRIBE + " (?:mi |la |el )?(.+?)" + RATO, l)) != null)
            return "[" + Ordenes.paso("avisos", "modo", "persona", "quien", sub(o, x, 1), "minutos", minutos(x.group(2))) + "]";
        // …si escriben, sin decir quién: solo mensajes
        if ((x = m(AVISA + " " + CUANDO + " (?:me )?(?:escriben|escriban|alguien me (?:escribe|escriba)|me llega un mensaje|me llegue un mensaje|me llegan mensajes|me lleguen mensajes)" + RATO, l)) != null)
            return "[" + Ordenes.paso("avisos", "modo", "mensajes", "minutos", minutos(x.group(1))) + "]";
        // …todo: «avísame si llega alguna notificación», «léeme las notificaciones cuando lleguen»
        if ((x = m(AVISA + " " + CUANDO + " (?:me )?" + LLEGA + " " + ALGO + RATO, l)) != null
            || (x = m("(?:" + AVISA + "|lee|leeme) (?:de )?(?:las |mis |todas las )?notificaciones(?: (?:" + CUANDO + "|a medida que|mientras) (?:me )?(?:lleguen|llegan|vayan llegando|entren|van llegando))?" + RATO, l)) != null && l.matches(".*\\b(?:avis\\w+|anunci\\w+|cuando|apenas|a medida|mientras)\\b.*"))
            return "[" + Ordenes.paso("avisos", "modo", "todo", "minutos", minutos(x.group(1))) + "]";
        // …de una app o de alguien: «avísame si llega algo de Instagram», «avísame lo de Instagram»
        if ((x = m(AVISA + " " + CUANDO + " (?:me )?" + LLEGA + " " + ALGO + " (?:de|del|en|por|al) (?:mi |la |el )?(.+?)" + RATO, l)) != null)
            return "[" + Ordenes.paso("avisos", "modo", "de", "quien", sub(o, x, 1), "minutos", minutos(x.group(2))) + "]";
        if ((x = m(AVISA + " (?:lo|los|las|lo que llegue|lo que llega) (?:de|del|en|por|al) (?:mi |la |el )?(.+?)" + RATO, l)) != null)
            return "[" + Ordenes.paso("avisos", "modo", "de", "quien", sub(o, x, 1), "minutos", minutos(x.group(2))) + "]";
        return null;
    }

    private static String sub(String o, Matcher x, int g) { return x.start(g) < 0 ? null : o.substring(x.start(g), x.end(g)).trim(); }

    /** «media hora», «dos horas», «15 minutos» → minutos como texto; null si no dijo cuánto. */
    static String minutos(String rato) {
        if (rato == null) return null;
        if (rato.equals("media hora")) return "30";
        if (rato.equals("un cuarto de hora")) return "15";
        String[] p = rato.split(" ");
        String[] letras = { "una", "un", "dos", "tres", "cuatro", "cinco", "seis", "ocho", "diez", "quince", "veinte", "treinta" };
        int[] vale = { 1, 1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 30 };
        int n = -1;
        for (int i = 0; i < letras.length; i++) if (letras[i].equals(p[0])) n = vale[i];
        if (n < 0) try { n = Integer.parseInt(p[0]); } catch (Exception e) { return null; }
        return String.valueOf(Math.min(p[1].startsWith("hora") ? n * 60 : n, 24 * 60));
    }

    /** Lo que confirma Nexa al encenderlo: qué va a avisar y hasta cuándo. */
    static String confirma(String modo, String quien, int minutos) {
        if ("leer".equals(modo)) return "Listo, te leo en voz alta los mensajes de WhatsApp y WhatsApp Business apenas lleguen, " + (minutos <= 0 ? "hasta que me digas «ya no me leas los mensajes»" : "durante " + (minutos % 60 == 0 ? (minutos == 60 ? "una hora" : minutos / 60 + " horas") : minutos + " minutos")) + ". Con el celular bloqueado solo te digo que llegó algo.";
        String que = "urgente".equals(modo) ? "solo de lo que parezca urgente" : "mensajes".equals(modo) ? "cuando te escriban"
            : "persona".equals(modo) ? "cuando te escriba " + quien : "de".equals(modo) ? "de lo que llegue de " + quien : "de cada notificación que llegue";
        String cuanto = minutos <= 0 ? "hasta que me digas «ya no me avises»" : "durante " + (minutos % 60 == 0 ? (minutos == 60 ? "una hora" : minutos / 60 + " horas") : minutos + " minutos");
        return "Listo, te aviso " + que + ", " + cuanto + ".";
    }

    // Lo que nunca se dice en voz alta: códigos de verificación y claves (de cualquier app), y todo lo de una app de banco o de dinero
    private static final Pattern CODIGO = Pattern.compile(".*\\b(?:codigo|code|clave|pin|otp|token|verificacion|verification|contrasena|password|passcode|seguridad|security)\\b.*");
    private static final Pattern CIFRAS = Pattern.compile(".*(?<![\\d.,$])\\d(?:[ -]?\\d){3,7}(?![\\d.,]).*");
    static boolean secreto(String paquete, String appDicha, String titulo, String texto) {
        if (Vetadas.paquete(paquete) || Vetadas.nombre(appDicha)) return true;
        String crudo = (titulo == null ? "" : titulo) + " " + (texto == null ? "" : texto);
        // las cifras se miran en el texto tal cual: un precio («$120.000») no es un código
        return CODIGO.matcher(Parecido.llano(crudo)).matches() && CIFRAS.matcher(crudo.replace('\n', ' ')).matches();
    }

    private static final Pattern URGENTE = Pattern.compile(".*\\b(?:urgente|urgencia|urge|emergencia|ayuda|ayudame|auxilio|socorro|hospital|clinica|accidente|grave|peligro|policia|llamame ya|contesta ya|contestame ya|es importante|muy importante|lo mas pronto|cuanto antes|rapido por favor)\\b.*");
    /** ¿El texto de un mensaje parece urgente? Solo sirve para decidir si se avisa; nunca para hacer algo. */
    static boolean urgente(String texto) { return texto != null && URGENTE.matcher(Parecido.llano(texto)).matches(); }

    /** ¿Esta notificación entra en lo que la persona pidió que le avisen? */
    static boolean aplica(String modo, String quien, String appDicha, String titulo, String texto, boolean esMensaje) {
        if (modo == null || modo.isEmpty()) return false;
        switch (modo) {
            case "todo": return true;
            case "mensajes": return esMensaje;
            case "leer": return esMensaje && appDicha != null && appDicha.startsWith("WhatsApp");
            case "urgente": return esMensaje && urgente(texto);
            case "persona": return esMensaje && parece(titulo, quien);
            case "de": return parece(appDicha, quien) || (esMensaje && parece(titulo, quien));
            default: return false;
        }
    }

    private static boolean parece(String nombre, String pedido) {
        if (nombre == null || pedido == null || nombre.trim().isEmpty() || pedido.trim().isEmpty()) return false;
        String a = Parecido.compacto(nombre), b = Parecido.compacto(pedido);
        return a.equals(b) || (b.length() >= 3 && a.contains(b)) || Parecido.notaPersona(nombre, Parecido.llano(pedido)) >= Parecido.MINIMO;
    }

    /** Una llegada: de qué app, de quién (o el título), y si es un grupo. Nada de su texto. */
    static final class Llegada {
        final String app, quien; final boolean mensaje, grupo;
        Llegada(String app, String quien, boolean mensaje, boolean grupo) { this.app = app; this.quien = quien == null ? "" : quien.trim(); this.mensaje = mensaje; this.grupo = grupo; }
    }

    /**
     * Cómo se dicen juntas las que llegaron seguidas. Con el celular bloqueado, solo la app (decisión del dueño: lo
     * privado pide desbloquear). Un grupo se nombra una vez, no mensaje por mensaje.
     */
    static String anuncio(List<Llegada> l, boolean bloqueado) {
        if (l == null || l.isEmpty()) return "";
        Map<String, Integer> porApp = new LinkedHashMap<>();
        for (Llegada x : l) porApp.merge(x.app, 1, Integer::sum);
        if (bloqueado) {
            if (porApp.size() == 1) return (l.size() == 1 ? "Te llegó algo de " : "Te llegaron " + l.size() + " cosas de ") + l.get(0).app + ". Desbloquea y te lo leo.";
            return "Te llegaron " + l.size() + " notificaciones: " + cuenta(porApp) + ". Desbloquea y te las leo.";
        }
        // Todas del mismo chat o de la misma persona
        boolean mismo = true;
        for (Llegada x : l) mismo &= x.mensaje && x.app.equals(l.get(0).app) && x.quien.equals(l.get(0).quien) && !x.quien.isEmpty();
        if (mismo) {
            Llegada p = l.get(0);
            if (p.grupo) return "Hay " + (l.size() == 1 ? "un mensaje nuevo" : l.size() + " mensajes nuevos") + " en el grupo " + p.quien + ", por " + p.app + ". ¿Te los leo?";
            return p.quien + " te escribió por " + p.app + (l.size() == 1 ? ". ¿Te lo leo?" : ", " + l.size() + " mensajes. ¿Te los leo?");
        }
        if (l.size() == 1) { Llegada p = l.get(0); return "Te llegó una notificación de " + p.app + (p.quien.isEmpty() ? "." : ": " + p.quien + "."); }
        List<String> quienes = new ArrayList<>();
        for (Llegada x : l) if (x.mensaje && !x.quien.isEmpty() && !quienes.contains((x.grupo ? "el grupo " : "") + x.quien)) quienes.add((x.grupo ? "el grupo " : "") + x.quien);
        boolean soloMensajes = true;
        for (Llegada x : l) soloMensajes &= x.mensaje;
        if (soloMensajes && !quienes.isEmpty() && quienes.size() <= 3) return "Te escribieron " + lista(quienes) + ". ¿Te los leo?";
        return "Te llegaron " + l.size() + " notificaciones: " + cuenta(porApp) + ".";
    }

    /** «¿Cuál fue mi última notificación?», «¿qué notificaciones tengo?», «¿cuántas tengo?». La lista viene de la más nueva a la más vieja. */
    static String resumen(String modo, List<Llegada> l, boolean bloqueado) {
        if (l == null || l.isEmpty()) return "No tienes notificaciones ahora.";
        Map<String, Integer> porApp = new LinkedHashMap<>();
        for (Llegada x : l) porApp.merge(x.app, 1, Integer::sum);
        String cuantas = l.size() == 1 ? "Tienes una notificación, de " + l.get(0).app + "." : "Tienes " + l.size() + " notificaciones: " + cuenta(porApp) + ".";
        if ("cuantas".equals(modo)) return cuantas;
        if (bloqueado) return ("ultima".equals(modo) ? "Lo último que llegó es de " + l.get(0).app + "." : cuantas) + " Desbloquea y te digo más.";
        if ("ultima".equals(modo)) return "Lo último que llegó es de " + una(l.get(0)) + ".";
        StringBuilder sb = new StringBuilder(cuantas);
        int n = 0;
        for (Llegada x : l) { if (n++ == 5) { sb.append(" Y ").append(l.size() - 5).append(" más."); break; } sb.append(" De ").append(una(x)).append("."); }
        return sb.toString();
    }

    private static String una(Llegada x) {
        if (x.quien.isEmpty()) return x.app + ", y eso no lo digo en voz alta";
        return x.app + ": " + (x.mensaje ? (x.grupo ? "el grupo " : "") + x.quien + (x.grupo ? "" : " te escribió") : x.quien);
    }

    private static String cuenta(Map<String, Integer> porApp) {
        List<String> p = new ArrayList<>();
        for (Map.Entry<String, Integer> e : porApp.entrySet()) p.add(e.getValue() + " de " + e.getKey());
        return lista(p);
    }

    private static String lista(List<String> p) {
        if (p.size() == 1) return p.get(0);
        return String.join(", ", p.subList(0, p.size() - 1)) + " y " + p.get(p.size() - 1);
    }
}
