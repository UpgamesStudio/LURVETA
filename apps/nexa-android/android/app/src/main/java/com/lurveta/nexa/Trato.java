package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TimeZone;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 0.7, lámina 13-5: «Contesto por ti» con tu horario y con un trato para cada quien. Lo que se entiende, lo que se guarda y lo que se
 * dice; sin Android (pruebas/TratoPrueba.java). Lo que Nexa le escribe a la otra persona lo arma el servidor.
 */
final class Trato {
    private Trato() {}
    static final String NUEVOS = "*"; static final int MAX = 30;

    // ── Cómo se le habla a alguien ───────────────────────────────────────────────
    static final class T {
        String clave = "", nombre = "", dato = ""; boolean usted, tu, carino, corto, recado;
        boolean vacio() { return !usted && !tu && !carino && !corto && !recado && dato.isEmpty(); }
        boolean conPrecio() { return Parecido.llano(dato).matches(".*(?:\\$|\\b(?:vale|valen|cuesta|cuestan|precio|cobr\\w+|mil|pesos|gratis)\\b).*"); }
        /** «De usted, corto y con el precio que diste». */
        String como() {
            if (recado) return "Solo recibo el recado"; List<String> l = new ArrayList<>(); if (usted) l.add("de usted"); if (tu) l.add("de tú"); if (carino) l.add("con cariño"); if (corto) l.add("corto"); if (!dato.isEmpty()) l.add(conPrecio() ? "con el precio que diste" : "con lo que me dijiste");
            if (l.isEmpty()) return "Como siempre"; StringBuilder b = new StringBuilder(l.get(0)); for (int i = 1; i < l.size(); i++) b.append(i == l.size() - 1 && l.size() > 2 ? " y " : ", ").append(l.get(i)); b.setCharAt(0, Character.toUpperCase(b.charAt(0))); return b.toString();
        }
        /** Lo nuevo encima de lo que ya había: «y también corto». De usted quita de tú, y al revés. */
        void suma(T o) { if (o.usted) { usted = true; tu = false; carino = o.carino; } if (o.tu) { tu = true; usted = false; } if (o.carino) { carino = true; recado = false; } if (o.corto) corto = true; if (!o.dato.isEmpty()) { dato = o.dato; recado = false; } if (o.recado) { recado = true; carino = false; corto = false; dato = ""; } else if (o.usted || o.tu) recado = false; }
    }
    private static final String GRUPO = "(proveedor|alumn[oa]|estudiante|vecin[oa]|emplead[oa]|trabajador|amig[oa]|companer[oa]|paciente|domiciliari[oa]|distribuidor|soci[oa]|arrendatari[oa]|inquilin[oa])(?:es|s|as|a)?";
    private static String grupo(String g) { return g.matches("alumna|vecina|empleada|amiga|companera|domiciliaria|socia|arrendataria|inquilina") ? g.substring(0, g.length() - 1) + "o" : g; }
    private static final Pattern DE_NUEVOS = Pattern.compile("^(?:(?:los|las|mis|el|la|un|una|a|todos|todas) )*(?:clientes?(?: nuev[oa]s?| que no conozco)?|clientas?|gente(?: nueva| que no conozco)?|personas?(?: nuevas?| que no conozco)?|desconocid[oa]s?|que no (?:conozco|conoces|tengo guardad[oa]s?)|numeros? (?:nuevos?|desconocidos?|que no conozco)|quien no conozca|quienes no conozco|los demas|demas|todos|todo el mundo|cualquiera)$");
    static String clave(String quien) {
        String q = Parecido.llano(quien).replaceAll("^(?:a |al )", "").trim(); if (NUEVOS.equals(quien) || DE_NUEVOS.matcher(q).matches()) return NUEVOS;
        Matcher g = Pattern.compile("^(?:(?:los|las|mis|mi|el|la|un|una) )*" + GRUPO + "$").matcher(q); if (g.matches()) return "g:" + grupo(g.group(1)); return Ausencia.clave(q.replaceAll("^(?:mi|el|la) ", ""));
    }
    static String nombre(String clave) {
        if (clave.equals(NUEVOS)) return "Clientes nuevos"; if (clave.startsWith("g:")) { String g = clave.substring(2); g = g.equals("companero") ? "compañero" : g; return Character.toUpperCase(g.charAt(0)) + g.substring(1) + (g.endsWith("r") ? "es" : "s"); }
        StringBuilder b = new StringBuilder(); for (String w : clave.split(" ")) if (!w.isEmpty()) b.append(b.length() > 0 ? " " : "").append(Character.toUpperCase(w.charAt(0))).append(w.substring(1)); return b.toString();
    }
    private static String a(String clave) { return clave.equals(NUEVOS) ? "los clientes nuevos" : clave.startsWith("g:") ? "los " + nombre(clave).toLowerCase() : nombre(clave); }
    static String aQuien(String clave) { return "a " + a(clave); }

    private static final Pattern DATO = Pattern.compile("(?iu)\\b(?:d[ií]les?|d[ií]gales?|d[ií]galo|les? dices|cu[eé]ntales?|contesta(?:les?)?|resp[oó]nde(?:les?)?) que (.{3,150})$|\\b(?:el|mi) precio (?:es|son) (?:de )?(.{2,80})$");
    /** Lo que trae la frase, sin saber a quién. */
    static T rasgos(String original) {
        String l = Parecido.llano(original); T t = new T(); Matcher d = DATO.matcher(original.trim().replaceAll("[.!?]+$", ""));
        if (d.find()) { String x = d.group(1) != null ? d.group(1) : (d.group().toLowerCase().startsWith("mi") ? "el precio es " : "el precio es ") + d.group(2); t.dato = x.trim(); l = Parecido.llano(original.trim().substring(0, d.start())); }
        t.usted = l.matches(".*\\b(?:de usted|usted|ustede\\w+|formal(?:mente)?|con respeto)\\b.*"); t.tu = !t.usted && l.matches(".*\\b(?:de tu|tute\\w+|de vos|informal(?:mente)?|de confianza|en confianza)\\b.*");
        t.carino = l.matches(".*\\b(?:con (?:mucho |todo el )?(?:carino|amor)|carinos[oa]s?|bien bonito|con ternura|tierna)\\b.*"); t.corto = l.matches(".*\\b(?:cort(?:o|a|ico|ica|ito|ita|os|as)|breves?|al grano|sin (?:tanta )?carreta|en pocas palabras|sin tanto cuento)\\b.*");
        t.recado = l.matches(".*\\b(?:solo|solamente|nada mas|unicamente) (?:les? )?(?:recib\\w*|recibe\\w*|tom\\w*|anot\\w*|cog\\w*|apunt\\w*|guard\\w*)? ?(?:el |los |la |su |sus )?(?:recados?|mensajes?|razon)\\b.*|.*\\b(?:recibe\\w*|toma\\w*|anota\\w*) (?:solo|solamente|nada mas) (?:el |los |la )?(?:recados?|mensajes?|razon)\\b.*|.*\\bno (?:les? )?(?:converses|charles|hables mucho)\\b.*"); return t;
    }

    // ── El horario ───────────────────────────────────────────────────────────────
    static final class H {
        int dias, ini, fin; long unDia; boolean on = true;       // dias: bit 0 lunes … bit 6 domingo; unDia: solo ese día (días desde 1970), si no 0
        boolean vale() { return (dias != 0 || unDia > 0) && ini != fin; }
        String guardar() { return dias + "," + ini + "," + fin + "," + unDia + "," + (on ? 1 : 0); }
        static H leer(String s) { try { String[] x = s.split(","); H h = new H(); h.dias = Integer.parseInt(x[0]); h.ini = Integer.parseInt(x[1]); h.fin = Integer.parseInt(x[2]); h.unDia = Long.parseLong(x[3]); h.on = x[4].equals("1"); return h.vale() ? h : null; } catch (Exception e) { return null; } }
        /** Dentro del horario: hasta cuándo. Afuera, 0. */
        long hasta(long ahora, TimeZone tz) { for (int d = -1; d <= 0; d++) { long[] v = vuelta(ahora, d, tz); if (v != null && ahora >= v[0] && ahora < v[1]) return v[1]; } return 0; }
        /** Cuándo empieza la próxima, o 0 si ya no hay. */
        long proxima(long ahora, TimeZone tz) { for (int d = 0; d <= 8; d++) { long[] v = vuelta(ahora, d, tz); if (v != null && v[0] > ahora) return v[0]; } return 0; }
        private long[] vuelta(long ahora, int mas, TimeZone tz) {
            Calendar c = Calendar.getInstance(tz); c.setTimeInMillis(ahora); c.set(Calendar.HOUR_OF_DAY, 12); c.add(Calendar.DAY_OF_MONTH, mas); long dia = dia(c.getTimeInMillis(), tz); int s = (c.get(Calendar.DAY_OF_WEEK) + 5) % 7;
            if (unDia > 0 ? unDia != dia : (dias & 1 << s) == 0) return null; c.set(Calendar.HOUR_OF_DAY, ini / 60); c.set(Calendar.MINUTE, ini % 60); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0); long a = c.getTimeInMillis();
            if (fin <= ini) c.add(Calendar.DAY_OF_MONTH, 1); c.set(Calendar.HOUR_OF_DAY, fin / 60); c.set(Calendar.MINUTE, fin % 60); return new long[] { a, c.getTimeInMillis() };
        }
    }
    static long dia(long t, TimeZone tz) { return Math.floorDiv(t + tz.getOffset(t), 86400000L); }
    private static final String[] DIAS = { "lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo" }, DICHOS = { "lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo" };
    static int dias(String l) {
        if (l.matches(".*\\b(?:todos los dias|cada dia|a diario|diario|diariamente|toda la semana|siempre)\\b.*")) return sin(l, 127); if (l.matches(".*\\b(?:entre semana|dias de semana|dias laborales|dias habiles)\\b.*")) return sin(l, 31); int r = 0; if (l.matches(".*\\b(?:fin(?:es)? de semana|fines)\\b.*")) r = 96;
        String corte = l.replaceAll("\\b(?:menos|excepto|salvo|pero no) .*", ""); Matcher m = Pattern.compile("\\b(?:de |del )?(lunes|martes|miercoles|jueves|viernes|sabado|domingo)s? (?:a|hasta el|hasta) (lunes|martes|miercoles|jueves|viernes|sabado|domingo)s?\\b").matcher(corte);
        if (m.find()) { int a = indice(m.group(1)), b = indice(m.group(2)); for (int i = a; ; i = (i + 1) % 7) { r |= 1 << i; if (i == b) break; } corte = corte.substring(0, m.start()) + corte.substring(m.end()); }
        for (int i = 0; i < 7; i++) if (corte.matches(".*\\b" + DIAS[i] + "s?\\b.*")) r |= 1 << i; return sin(l, r);
    }
    private static int sin(String l, int r) { Matcher m = Pattern.compile("\\b(?:menos|excepto|salvo|pero no) (.*)$").matcher(l); if (m.find()) for (int i = 0; i < 7; i++) if (m.group(1).matches(".*\\b" + DIAS[i] + "s?\\b.*")) r &= ~(1 << i); return r; }
    private static int indice(String d) { for (int i = 0; i < 7; i++) if (DIAS[i].equals(d)) return i; return 0; }
    static String diasDichos(int d) {
        if (d == 127) return "todos los días"; if (d == 96) return "los fines de semana"; int a = -1, b = -1, n = Integer.bitCount(d); for (int i = 0; i < 7; i++) if ((d & 1 << i) != 0) { if (a < 0) a = i; b = i; }
        if (n == 1) return "los " + DICHOS[a] + (a > 4 ? "s" : ""); if (n > 2 && b - a == n - 1) return "de " + DICHOS[a] + " a " + DICHOS[b]; StringBuilder s = new StringBuilder(); int k = 0; for (int i = 0; i < 7; i++) if ((d & 1 << i) != 0) { s.append(k == 0 ? "" : k == n - 1 ? " y " : ", ").append(DICHOS[i]); k++; } return s.toString();
    }
    private static final String NUM = "(?:\\d{1,2}|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|mediodia|medianoche)", PARTE = "(?:de la |del |en la |por la )?(manana|tarde|noche|madrugada|mediodia|a ?m|p ?m|am|pm)", MIN = "(?::(\\d{2})| (\\d{2})| y (media|cuarto|\\d{1,2}))?";
    private static final Pattern RANGO = Pattern.compile("\\b(?:de|desde|entre)(?: las?| el)? (" + NUM + ")" + MIN + "(?: " + PARTE + ")? (?:a|hasta|y)(?: las?| el| la)? (" + NUM + ")" + MIN + "(?: " + PARTE + ")?\\b");
    /** {ini, fin} en minutos, o null. «De 8 a 6» es de 8 de la mañana a 6 de la tarde. */
    static int[] rango(String l) {
        Matcher m = RANGO.matcher(l); if (!m.find()) return null; int a = min(m.group(1), m.group(2), m.group(3), m.group(4)), b = min(m.group(6), m.group(7), m.group(8), m.group(9)); if (a < 0 || b < 0) return null; String p = m.group(5) == null ? "" : m.group(5), q = m.group(10) == null ? "" : m.group(10);
        boolean solo = a / 60 > 12 || b / 60 > 12; a = parte(a, p); b = parte(b, q); if (!solo && p.isEmpty() && a < 720 && !m.group(1).startsWith("medi")) { if (q.matches("tarde|noche|p ?m") && a >= 60 && a < 300) a += 720; else if (a < 300) a += 720; }
        if (!solo && q.isEmpty() && b <= 720 && !m.group(6).startsWith("medi")) { if (p.matches("noche|p ?m") && b < 720) { if (b > a - 720 && a >= 720) b += 720; } else if (b <= a && b < 720) b += 720; }
        return a == b || a >= 1440 || b > 1440 ? null : new int[] { a, b == 1440 ? 0 : b };
    }
    private static int min(String h, String m1, String m2, String m3) { if (h.equals("mediodia")) return 720; if (h.equals("medianoche")) return 0; int x = h.equals("una") ? 1 : Ordenes.numero(h), y = m1 != null ? Integer.parseInt(m1) : m2 != null ? Integer.parseInt(m2) : m3 == null ? 0 : m3.equals("media") ? 30 : m3.equals("cuarto") ? 15 : Ordenes.numero(m3); return x < 0 || x > 23 || y < 0 || y > 59 ? -1 : x * 60 + y; }
    private static int parte(int t, String p) { p = p.replace(" ", ""); if (p.matches("tarde|noche|pm|mediodia") && t < 720) return t + 720; if (p.matches("noche") && t >= 720 && t < 780) return t - 720; if (p.matches("manana|madrugada|am") && t >= 720 && t < 780) return t - 720; return t; }
    static String hora(int t) { int h = t / 60, m = t % 60, x = h % 12 == 0 ? 12 : h % 12; return t == 720 ? "12 m." : x + (m == 0 ? "" : ":" + (m < 10 ? "0" : "") + m) + (h < 12 ? " a. m." : " p. m."); }
    static String deHoras(H h) { return "De " + hora(h.ini) + " a " + hora(h.fin); }
    static String cuando(H h, long ahora, TimeZone tz) { return h.unDia > 0 ? (h.unDia == dia(ahora, tz) ? "solo hoy" : h.unDia == dia(ahora, tz) + 1 ? "solo mañana" : "un solo día") : diasDichos(h.dias); }
    static String dicho(H h, long ahora, TimeZone tz) { return cuando(h, ahora, tz) + " de " + hora(h.ini) + " a " + hora(h.fin); }
    /** Lo mismo cerrando la frase, sin doblar el punto de «p. m.». */
    static String cerrado(H h, long ahora, TimeZone tz) { String d = dicho(h, ahora, tz); return d.endsWith(".") ? d : d + "."; }

    // ── Lo que se pide ───────────────────────────────────────────────────────────
    private static String paso(String... x) { return Ordenes.paso("ausencia", x); }
    private static final String CONTESTA = "(?:contest\\w+|respond\\w+|atiend\\w+|atend\\w+)", MIO = "(?:contesto por ti|contest\\w+ por mi|respond\\w+ por mi|contest\\w+ (?:mis|los) (?:mensajes|chats)|respond\\w+ (?:mis|los) (?:mensajes|chats)|atiend\\w+ (?:mis|a mis|los|a los) (?:mensajes|chats|clientes))";
    private static final Pattern VER = Pattern.compile("^(?:(?:muestrame|dime|quiero ver|ver|ensename|abre) )?(?:como (?:le|les) (?:hablas|contestas|respondes) a (?:cada (?:quien|uno|persona)|la gente|mis clientes|los clientes)|(?:el|mi) horario (?:de|para) (?:contesto por ti|contestar(?: por mi| mensajes)?)|(?:en |a )?(?:que|cual es (?:el|mi|tu)) (?:horario|horas?) (?:tienes para contestar|contestas(?: por mi| mis mensajes)?|(?:de|para) contest\\w+(?: por (?:mi|ti))?)|(?:el |los )?tratos?(?: de cada quien| por persona| que tienes)?)$");
    private static final Pattern QUITA_H = Pattern.compile("^(?:quita|borra|elimina|cancela)(?:me)? (?:el |ese |mi )?horario(?: (?:de|para) (?:contesto por ti|contestar(?: por mi)?|contestar(?: mis)? mensajes))?$|^(?:ya )?no (?:contestes|respondas)(?: mas)?(?: por mi)? (?:sola|solita|con horario|por horario)$");
    private static final Pattern GRUPOS = Pattern.compile("^(.{2,60}?) (?:es|son|es un|es una|es mi|son mis|tambien es|tambien son) (?:un |una |mi |mis |de los |de mis )?" + GRUPO + "$"), NO_GRUPO = Pattern.compile("^(.{2,40}?) (?:ya )?no (?:es|son) (?:un |una |mi |mis )?" + GRUPO + "$");
    private static final String QUE_TRATO = "(?:habl\\w+|trat\\w+|contest\\w+|respond\\w+|dirigete|solo\\b|solamente|nada mas|de usted|de tu\\b|con (?:mucho |todo el )?(?:carino|respeto|amor)|siempre (?:de|con)|cort(?:o|ico|ito)\\b|diles?\\b|dale\\b|si (?:te |le |les )?pregunt\\w+|cuando (?:te )?pregunt\\w+|tutea\\w*|ustede\\w+|como siempre|recibe\\w*|se (?:formal|carinosa|breve|corta|amable)|no (?:les? )?(?:converses|charles))";
    private static final Pattern P1 = Pattern.compile("^(?:(?:cuando|al) (?:les? )?contest\\w+(?: por mi)?,? )?(?:a|con|al) (?<q>.+?),? (?=" + QUE_TRATO + ")(?<r>.+)$"), P2 = Pattern.compile("^(?:hablale|hablales|habla|trata|tratal[aeo]s?|contestales?|contesta|respondeles?|responde|tutea|dirigete|se (?:formal|carinosa|breve|corta))(?<a> .*?)??(?: a| con| al) (?<q>.+?)(?<b> (?:(?:siempre |bien |muy |mas )*(?:de usted|de tu\\b|con (?:mucho |todo el )?(?:carino|respeto|amor)|cort(?:o|ico|ito)\\b|solo\\b|formal|carinos[oa]|al grano|breve)|y ).*)?$");
    private static final Pattern PRECIO = Pattern.compile("^(?:si|cuando)(?: (?:un|una|algun|alguna|alguien|los|las|mis|me|te|le|les|el|la|cliente|clientes|persona|nuevo|nuevos|desconocido))* (?:pregunt\\w+|pide|piden|quieren saber|quiere saber)\\b.*?,? (?:diles?|digales?|les? dices|contestales?|respondeles?|contesta|responde) que .+$"), OLVIDA = Pattern.compile("^(?:olvida|quita|borra)(?:te de)? (?:el trato|como (?:le|les) hablo|lo) (?:de|a|con) (.+)$|^(?:hablale|hablales|trata|tratal[aeo]s?|contestales?) (?:a|con) (.+?) como siempre$|^(?:a|con) (.+?),? (?:(?:hablale|hablales|tratal[aeo]s?|contestales?) )?como siempre$");

    /** La orden, si es del horario o del trato de «Contesto por ti»; null si no. */
    static String entender(String original, long ahora, TimeZone tz) {
        String o = (original == null ? "" : original).trim().replaceAll("[¿?¡!]+", "").replaceAll("[.]+$", "").trim(), l = Parecido.llano(o).replaceAll("\\b([ap])\\. ?m\\b\\.?", "$1m").replaceAll(",", " ").replaceAll("\\s+", " ").trim(); Matcher m;
        for (String antes = ""; !antes.equals(l); ) { antes = l; l = l.replaceAll("^(?:nexa|oye|hey|bueno|por favor|porfa|y|ahora|mira|quiero que|necesito que|me gustaria que|te pido que|puedes|podrias|desde hoy|de ahora en adelante|a partir de hoy) ", ""); } l = l.replaceAll(" (?:por favor|porfa|nexa|gracias)$", "");
        if (l.length() < 4) return null; if (VER.matcher(l).matches()) return paso("accion", "trato_ver"); if (QUITA_H.matcher(l).matches()) return paso("accion", "horario", "que", "quitar");
        if ((m = Pattern.compile("^(apaga|desactiva|pausa|prende|enciende|activa)(?:me)? (?:el |ese |mi )?horario(?: (?:de|para) (?:contesto por ti|contestar(?: por mi)?|contestar(?: mis)? mensajes))?$").matcher(l)).matches()) return paso("accion", "horario", "que", m.group(1).matches("apaga|desactiva|pausa") ? "apagar" : "prender"); if (l.matches("cambiarlo hablando|cambiar (?:lo de|el) contesto por ti")) return paso("accion", "horario", "que", "cual");
        if ((m = OLVIDA.matcher(l)).matches()) { String q = m.group(1) != null ? m.group(1) : m.group(2) != null ? m.group(2) : m.group(3); return quienVale(q) ? paso("accion", "trato_quitar", "quien", clave(q)) : null; }
        if ((m = NO_GRUPO.matcher(l)).matches() && quienVale(m.group(1))) return paso("accion", "grupo", "quien", clave(m.group(1)), "grupo", "");
        if ((m = GRUPOS.matcher(l)).matches() && !m.group(2).matches("ami.*|compa.*|soci.*") && !m.group(1).matches("(?:.* )?(?:quien|que|el|ella|yo|tu|usted|eso|esto|cual|hoy|ese|esa|cuando|como|donde|cuanto).*")) return paso("accion", "grupo", "quien", m.group(1), "grupo", grupo(m.group(2)));
        // El horario: la hora de empezar y la de terminar, y que hable de contestar
        boolean deContestar = l.matches(".*\\b" + MIO + "\\b.*") || l.matches("(?:.* )?" + CONTESTA + " (?:tu|sola|solita)\\b.*") || l.matches("^(?:contesta|contestes|responde|respondas|atiende|atiendas)(?: solo| solamente| nada mas)? (?:de|desde|todos|entre|los|el)\\b.*") || l.matches(".*\\bhorario (?:de|para|a) (?:contest\\w+|contesto por ti|respond\\w+).*") || l.matches(".*\\b" + CONTESTA + "(?:les|le)? (?:a )?(?:mis |los |las )?(?:mensajes|chats|clientes|whatsapps?)\\b.*");
        int[] r = rango(l); if (deContestar && r != null && !l.matches(".*\\b(?:recuerdame|llama|alarma|despiertame|dile|contestame)\\b.*")) {
            int d = dias(l); long uno = d != 0 ? 0 : l.matches(".*\\bhoy\\b.*") ? dia(ahora, tz) : l.matches(".*\\b(?:solo |solamente )?manana\\b.*") && l.replaceAll("(?:de|en|por) la manana", "").matches(".*\\bmanana\\b.*") ? dia(ahora, tz) + 1 : 0; H h = new H(); h.dias = d == 0 && uno == 0 ? 127 : d; h.unDia = uno; h.ini = r[0]; h.fin = r[1]; return paso("accion", "horario", "que", "poner", "h", h.guardar(), "canales", l.matches(".*\\bsolo (?:en |por )?(?:whatsapp )?business\\b.*") ? "business" : l.matches(".*\\bsolo (?:en |por )?(?:el chat de )?lurveta\\b.*") ? "lurveta" : "");
        }
        if ((m = Pattern.compile("^(?:ya )?no (?:contestes|respondas|atiendas)(?: por mi| mensajes| mis mensajes)? (?:los |el |en )(.+)$").matcher(l)).matches() && dias(m.group(1)) != 0) return paso("accion", "horario", "que", "sin", "dias", String.valueOf(dias(m.group(1))));
        if ((m = Pattern.compile("^(?:contesta|responde|atiende)(?: por mi| mis mensajes)? (?:tambien |ademas )(?:los |el |en )?(.+)$").matcher(l)).matches() && dias(m.group(1)) != 0) return paso("accion", "horario", "que", "con", "dias", String.valueOf(dias(m.group(1))));
        if ((m = Pattern.compile("^(?:cambia|cambiale|pon|ponle|corre|mueve|ajusta)(?:me)? (?:el |mi )?horario (?:de|para) contest\\w+(?: por (?:mi|ti))?.*$").matcher(l)).matches()) return paso("accion", "horario", "que", "cual");
        // El trato
        T t = rasgos(o); if (t.vacio()) return null; String q = null;
        if (PRECIO.matcher(l).matches()) q = NUEVOS; else if ((m = P1.matcher(l)).matches()) q = m.group("q"); else if ((m = P2.matcher(l)).matches()) q = m.group("q").replaceAll(" (?:siempre|bien|muy|mas)$", ""); if (q == null || !quienVale(q)) return null;
        String k = clave(q); boolean persona = !k.equals(NUEVOS) && !k.startsWith("g:"); if (k.isEmpty()) return null;
        // «A Laura dile que ya voy» es un mensaje, no un trato. A una persona, lo dicho solo cuenta con su «si pregunta»
        if (persona && !t.dato.isEmpty() && !l.matches(".*\\b(?:si|cuando) (?:te |le |me )?pregunt\\w+\\b.*")) return null; if (persona && l.matches(".*\\b(?:contest\\w+|respond\\w+) (?:de usted |de tu |con carino |corto )?que\\b.*")) return null;
        return paso("accion", "trato", "quien", k, "t", codigo(t), "dato", t.dato);
    }
    private static boolean quienVale(String q) { return q != null && q.split(" ").length <= 5 && !q.matches("(?:.* )?(?:mi mama y|que hora|eso|esto|mi|el|la|ella|usted|ti|nadie)$") && !q.matches(".*\\b(?:que|porque|cuando|donde)\\b(?! no conozco| no tengo).*") || q != null && DE_NUEVOS.matcher(q).matches(); }
    /** «uc»: de usted y corto. */
    static String codigo(T t) { return (t.usted ? "u" : "") + (t.tu ? "t" : "") + (t.carino ? "k" : "") + (t.corto ? "c" : "") + (t.recado ? "r" : ""); }
    static T leer(String clave, String codigo, String dato) { T t = new T(); t.clave = clave; t.nombre = nombre(clave); t.usted = codigo.contains("u"); t.tu = codigo.contains("t"); t.carino = codigo.contains("k"); t.corto = codigo.contains("c"); t.recado = codigo.contains("r"); t.dato = dato == null ? "" : dato; return t; }

    // ── Guardar ──────────────────────────────────────────────────────────────────
    static Map<String, T> leer(String s) { Map<String, T> m = new LinkedHashMap<>(); for (String x : (s == null ? "" : s).split("\n")) { String[] f = x.split("\t", -1); if (f.length >= 3 && !f[0].isEmpty()) m.put(f[0], leer(f[0], f[1], f[2])); } return m; }
    static String guardar(Map<String, T> m) { StringBuilder b = new StringBuilder(); for (T t : m.values()) b.append(t.clave).append('\t').append(codigo(t)).append('\t').append(t.dato.replaceAll("[\\t\\n]+", " ")).append('\n'); return b.toString(); }

    /** El trato de este chat: el de la persona, el de su grupo, o el de los nuevos si no es de la familia. null: el de siempre. */
    static T para(String titulo, Map<String, T> tratos, Map<String, String> grupos, boolean familia) {
        Map<String, String> k = new LinkedHashMap<>(); for (String c : tratos.keySet()) if (!c.equals(NUEVOS) && !c.startsWith("g:")) k.put(c, c); String p = Ausencia.parentesco(titulo, k); if (p != null) return tratos.get(p);
        String g = Ausencia.parentesco(titulo, grupos); if (g != null && tratos.containsKey("g:" + g)) return tratos.get("g:" + g); String t = Ausencia.clave(titulo); for (String c : tratos.keySet()) if (c.startsWith("g:") && t.matches(".*\\b" + c.substring(2).replaceAll("o$", "[oa]") + "(?:es|s|as|a)?\\b.*")) return tratos.get(c); return familia ? null : tratos.get(NUEVOS);
    }
}
