package com.lurveta.nexa;

import java.util.ArrayDeque;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 0.7.1: nada de lo que Nexa dice puede ser una orden para ella misma. Dos seguros:
 * - Lo que dice en voz alta nunca TERMINA en algo que active, llame, mande o cuente como un «sí»: el micrófono se abre cuando ella acaba, y lo que se
 *   cuela es la cola. En pantalla la frase queda igual («di: nexa, ayuda»); la voz lo explica de otra manera, para quien no ve.
 * - Lo que se oye en los 15 segundos siguientes y es un pedazo de lo que acaba de decir no llama, no manda y no contesta. «Sí o no» nunca es una respuesta.
 * La emergencia tiene además EcoAyuda. Java puro: pruebas/VozPropiaPrueba.java recorre todas las frases de la app y las del servidor.
 */
final class VozPropia {
    private VozPropia() {}
    static final long VENTANA = EcoAyuda.VENTANA;

    // Lo que hace algo fuera de la conversación: llamar, escribir, mandar, publicar, apagar, la emergencia (y pararla) y sus contactos
    private static final Pattern ACTUA = Pattern.compile("\"tipo\":\"(?:llamar|whatsapp|responder|enviar|emergencia|emergencia_contacto|contesto|contestar|colgar|publicar|borrar|apagar|sms|correo|mensajes_responder)\"");
    private static final Pattern PISTA = Pattern.compile("ayud|auxili|socorr|emergenc|poli[cs]ia|bulan|bombero|falsa|\\d{3}|llam|marc|envi|mand|publi|apag|dile|digale|escrib|respond|contest|borr|pregunt|cuelg|agreg|contacto|me (?:cai|mue|estan)|aire|sangr|respir");
    /** ¿Esa frase, oída como una orden, haría algo de lo que no se puede deshacer callándola? */
    static boolean actua(String t) {
        if (t == null || !PISTA.matcher(Parecido.llano(t)).find()) return false;
        if (Socorro.nivel(t) > 0) return true;
        String e = Ordenes.entender(t); return e != null && ACTUA.matcher(e).find();
    }
    private static final Pattern NUNCA = Pattern.compile("(?:(?:di|dime|digame|solo|nexa|contesta|contestame|responde) )*(?:un )?si (?:o |u |y )?(?:un )?no(?: (?:dime|di|si|no))*");
    /** «Sí o no», «dime sí o no»: es la pregunta de Nexa, nunca la respuesta de nadie. */
    static boolean nunca(String oido) { return oido != null && NUNCA.matcher(Parecido.llano(oido)).matches(); }

    // ── Lo que dice ────────────────────────────────────────────────────────────────────────────────────────────
    // Lo que se enseña a decir, dicho de otra manera: en pantalla sigue la frase exacta
    private static final String[][] EXPLICA = {
        { "Si necesitas (?:más )?ayuda, di: nexa, ayuda[.]", "Si algo anda mal, di mi nombre y cuéntame qué pasa." },
        { "(?i)\\bdi:? «?(?:nexa, )?falsa alarma»?\\s*[.]", "dime que estás bien, y ya." },
        { "(?i)\\bdi:? «?nexa, agrega a (?:mi )?mam[aá] como contacto de emergencia»?\\s*[.]", "llámame por mi nombre y dime a quién le aviso si te pasa algo." } };
    private static final Pattern ENSENA = Pattern.compile("(?s).*[«\"][^«»\"]{1,60}[»\"]\\s*[.!…]?\\s*$");
    private static final String COLA = " Dime.";
    private static final Pattern EMPIEZA = Pattern.compile("^(?:nexa |ay |que |y )?(?:me )?(?:[a-zñ]{0,3})?(?:" + PISTA.pattern() + ")[a-zñ]*");
    static boolean empieza(String t) { return EMPIEZA.matcher(Parecido.llano(t)).find(); }
    /** La frase como la dice en voz alta. */
    static String segura(String t) {
        if (t == null || t.trim().isEmpty()) return t;
        for (String[] x : EXPLICA) t = t.replaceAll(x[0], Matcher.quoteReplacement(x[1]));
        return riesgo(t) ? t.replaceAll("\\s+$", "").replaceAll("([^.!?…»\"])$", "$1.") + COLA : t;
    }
    /** ¿El final, solo, activaría algo o sonaría a que sí? */
    private static boolean riesgo(String t) {
        String s = t.trim(); if (s.endsWith(COLA.trim())) return false;
        String[] w = s.split("\\s+"); int n = w.length;
        if (ENSENA.matcher(s).matches() && !nunca(cola(w, Math.max(0, n - 3)))) return true;
        for (int k = 1; k <= Math.min(12, n); k++) {
            String c = cola(w, n - k); if (nunca(c)) return false;
            if (k <= 3 && Parecido.llano(c).matches("si|(?:pues |que )?si (?:llam|mand|envi|apag|pon|hazlo|dale|publi).*") && c.replaceAll("^[^\\p{L}]*", "").toLowerCase(java.util.Locale.ROOT).startsWith("sí")) return true;
            if (EMPIEZA.matcher(Parecido.llano(c)).find() && actua(c)) return true;      // solo si ahí puede empezar una orden: entenderla cuesta unos milisegundos
        }
        return false;
    }
    private static String cola(String[] w, int de) { return String.join(" ", java.util.Arrays.copyOfRange(w, de, w.length)); }

    // ── Lo que oye ─────────────────────────────────────────────────────────────────────────────────────────────
    private static final class Frase { String[] w; long hasta; boolean suena; }
    private static final ArrayDeque<Frase> dichas = new ArrayDeque<>();
    static synchronized void dijo(String frase, long ahora) {
        EcoAyuda.dijo(frase, ahora);
        String[] w = frase == null ? new String[0] : EcoAyuda.palabras(frase); if (w.length == 0) return; ultima = frase; visto = "";
        Frase f = new Frase(); f.w = w; f.suena = true; f.hasta = ahora + 1500 + frase.length() * 85L + VENTANA; dichas.addLast(f); while (dichas.size() > 4) dichas.removeFirst();
    }
    private static long calloEn;
    /**
     * ¿Empezó a hablar la persona, y no la cola de la voz de Nexa? Su eco llega apenas calla; quien contesta empieza después. Así «la pantalla» contesta
     * «¿Miro por la cámara o la pantalla?» a la primera. Lo que llamaría, mandaría o contaría como un «sí» no se cree por esto: sigue pidiéndose dos veces.
     */
    static boolean contesto(String oido, long empezo, long callo) { return empezo > 0 && empezo - callo >= EMPIEZA_TRAS && !pesa(oido); }
    static synchronized boolean contesto(String oido, long empezo) { return calloEn > 0 && contesto(oido, empezo, calloEn); }
    static final long EMPIEZA_TRAS = 700;
    static synchronized void callo(long ahora) { calloEn = ahora; EcoAyuda.callo(ahora); for (Frase f : dichas) if (f.suena) { f.suena = false; f.hasta = ahora + VENTANA; } }
    static synchronized void olvida() { dichas.clear(); ultima = visto = ""; EcoAyuda.olvida(); }

    /**
     * ¿Es la voz de Nexa que le volvió? Vale para «sí o no» siempre, y para un pedazo de tres palabras o más de lo que dijo, tal cual, si de tomarlo en
     * serio llamaría, mandaría o contaría como un «sí». «Ayuda» y «me caí» no se descartan aquí nunca: si suenan a lo que dijo, se preguntan (EcoAyuda).
     */
    static synchronized boolean es(String oido, long ahora) {
        if (nunca(oido)) return true;
        if (oido == null || Socorro.nivel(oido) > 0 || Socorro.urgente(oido)) return false;
        String[] a = EcoAyuda.palabras(oido); if (a.length < 3 && !(a.length == 2 && a[1].equals("dime"))) return false;
        boolean suya = false; for (Frase f : dichas) if (f.hasta >= ahora && EcoAyuda.cambios(a, f.w) == 0) { suya = true; break; }
        return suya && (a[0].equals("si") || actua(oido));
    }
    // El final de lo último que dijo, oído de primero, no se cumple: sin límite de tiempo (hay teléfonos que entregan tarde lo que oyeron). Dicho otra vez,
    // ya es la persona. Lo inofensivo («léemelo») solo se descarta en los primeros segundos, como siempre
    private static String ultima = "", visto = "";
    static synchronized boolean colaPrimera(String oido) {
        String l = Parecido.llano(oido == null ? "" : oido); if (l.isEmpty() || ultima.isEmpty() || !Parecido.eco(oido, ultima) || !ultima.contains("?") && !pesa(oido)) return false;
        if (l.equals(visto)) { visto = ""; return false; } visto = l; return true;
    }
    /** ¿Tomado en serio haría algo, o contaría como un «sí»? */
    static boolean pesa(String t) { return t != null && (Parecido.llano(t).matches("(?:si|claro|dale|hazlo|hagale|ok|okay|de una|adelante|confirmo|envi|mand|publi|apag|llam|marc)\\b?.*") || actua(t)); }

    /** Pidió ayuda con las mismas palabras con que terminó lo último que dijo Nexa («…de emergencia», «…si pides ayuda»): no se ignora ni se activa, se pregunta. */
    static synchronized boolean colaDeAyuda(String oido, long ahora) {
        if (oido == null) return false; String l = Parecido.llano(oido).replaceFirst("^nexa ", ""); if (!Ordenes.esEmergencia(oido) || l.split(" ").length > 2) return false;
        String[] a = EcoAyuda.palabras(l); for (Frase f : dichas) if (f.hasta >= ahora && a.length > 0 && f.w.length >= a.length && java.util.Arrays.equals(a, java.util.Arrays.copyOfRange(f.w, f.w.length - a.length - (f.w[f.w.length - 1].equals("dime") && f.w.length > a.length ? 1 : 0), f.w.length - (f.w[f.w.length - 1].equals("dime") && f.w.length > a.length ? 1 : 0)))) return true;
        return false;
    }
}
