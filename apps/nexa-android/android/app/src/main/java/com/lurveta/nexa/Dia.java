package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.TimeZone;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 0.7, láminas 15-1 y 15-2: el día armado. Junta lo que ya tiene hora (calendario y recordatorios), busca hueco para los pendientes
 * y lo propone: nada se guarda ni se mueve sin el «sí». Si algo del calendario se corre y choca con lo suyo, dice a qué hora le cabe.
 * Aquí se entiende lo dicho y se hacen las cuentas. Java puro, sin Android: pruebas/DiaPrueba.java. Lo demás, en DiaNexa.
 */
final class Dia {
    private Dia() {}
    static final int MAX = 12;
    private static final long MIN = 60000L, MARGEN = 15 * MIN;

    /** Una cosa del día. `de`: «cal» del calendario, «rec» un recordatorio, «pend» un pendiente. `propuesta`: la hora la puso Nexa. */
    static final class C {
        String id = "", que = "", de = "pend"; long ini = -1, fin = -1; boolean propuesta, cambiada, fija; int dura = 60;      // fija: un recordatorio que se repite; correrlo cambiaría todos los días
       
        C() {}
        C(String id, String que, String de, long ini, long fin) { this.id = id; this.que = que; this.de = de; this.ini = ini; this.fin = fin; dura = (int) Math.max(1, (fin - ini) / MIN); }
        boolean suya() { return !de.equals("cal"); }
    }

    // ── Lo que se entiende ───────────────────────────────────────────────────────
    private static final String VERBO = "(?:ir|[a-zñ]{2,}(?:ar|er|ir))(?:me|te|se|le|les|lo|la|los|las|selo|sela|melo|mela)?";
    private static final String DEBO = "(?:tengo que|tambien tengo que|debo|debo de|me toca|me falta|me faltan|hay que|necesito|quiero|voy a|tengo pendiente|tengo pendientes|tengo|falta|faltan)";
    private static final String DIA = "(?:(?:mi|el|este|ese) (?:dia|jornada|manana|tarde)|la (?:manana|tarde|jornada)|mi jornada|mi agenda|la agenda|mis (?:cosas|pendientes|tareas)|las (?:cosas|tareas)|todo(?: esto| lo que tengo)?)";
    private static final String ARMA = "(?:organiza|organizame|organizar|organizarme|ordena|ordename|ordenar|ordenarme|arma|armame|armar|armarme|acomoda|acomodame|acomodar|acomodarme|planea|planeame|planear|planifica|planificame|planificar|cuadra|cuadrame|cuadrar|cuadrarme|reparte|reparteme|repartir|distribuye|distribuyeme|reorganiza|reorganizame|reacomoda|reacomodame|programa|programame)";
    private static final String AYUDA = "(?:(?:ayudame|ayuda|me ayudas|puedes ayudarme|me puedes ayudar|quiero|necesito|puedes|me puedes|podrias|a ver|dale|hay que|quiero que(?: me)?|necesito que(?: me)?|hagamos|por favor)(?: a)? )*";
    private static final String HOY = "(?: (?:para |de |pa )?(?:hoy|manana|este dia|el dia de (?:hoy|manana)|todo el dia))?";
    private static final String COLA = "(?: (?:por favor|porfa|nexa|pues|entonces|ya|que (?:tengo|hay|ando|estoy|voy)\\b.{0,40}|porque\\b.{0,60}|con lo que (?:tengo|hay)|a ver))*";

    private static String paso(String que, String... x) { String[] y = new String[x.length + 2]; y[0] = "que"; y[1] = que; System.arraycopy(x, 0, y, 2, x.length); return "[" + Ordenes.paso("dia", y) + "]"; }
    /** En minúsculas y sin tildes, con sus comas: ahí es donde se separan las cosas. Mide lo mismo que lo limpio. */
    private static String igual(String limpio) { return java.text.Normalizer.normalize(limpio, java.text.Normalizer.Form.NFD).replaceAll("\\p{M}+", "").toLowerCase(java.util.Locale.ROOT); }
    private static String limpio(String t) { return java.text.Normalizer.normalize(t == null ? "" : t, java.text.Normalizer.Form.NFC).replaceAll("[¿?¡!.;:«»\"]+(?=\\s|$)|(?<=\\s|^)[¿?¡!.;:«»\"]+", " , ").replaceAll("[¿?¡!«»\"]+", " ").replaceAll("\\s*(?:,\\s*)+", ", ").replaceAll("\\s+", " ").replaceAll("^[, ]+|[, ]+$", ""); }
    static String llano(String t) { return igual(limpio(t)).replaceAll("^(?:(?:nexa|oye|hey|ey|hola|mira|ve|bueno|pues|listo|ay|uy|por favor|porfa)[ ,]+)+", "").replaceAll("[ ,]+(?:por favor|porfa|nexa|gracias)$", "").trim(); }

    private static final String SACA = "(?:quita|quitame|quite|quiteme|saca|sacame|saque|saqueme|borra|borrame|borre|borreme|elimina|elimine|tacha|tache|cancela|cancele|olvida|bajale|descarta)(?:l[ao]s?)?";
    /** Qué cosa quiere sacar de su día. `nombraElDia`: solo si lo dice («de mi día», «del plan»); sin eso puede ser cualquier otra cosa y hay que mirar si está en su día. */
    static String saca(String original, boolean nombraElDia) {
        String l = llano(original), del = " (?:(?:de|en) (?:mi|el)|del) (?:dia(?: de hoy| armado)?|plan(?: de hoy| del dia| de mi dia)?|horario(?: de hoy)?)";
        Matcher m = p(SACA + "(?: lo)?(?: de(?:l| la)?)? (?<q>.{2,70}?)" + del).matcher(l); if (m.matches()) return de(m.group("q"));
        m = p("(?:ya )?no (?:quiero|voy a|alcanzo a|puedo|pude) (?<q>.{3,70}?)(?: hoy)?[ ,]+" + SACA + del).matcher(l); if (m.matches()) return de(m.group("q"));
        if (nombraElDia) return null;
        m = p(SACA + "(?: lo)?(?: de(?:l| la)?)? (?<q>.{2,70}?)(?: de hoy| hoy| para hoy)?").matcher(l); if (m.matches()) return de(m.group("q"));
        m = p("(?:(?:hoy )?ya no|hoy no|(?:al final|mejor|siempre) (?:hoy )?no) (?:voy a|alcanzo a|puedo|pude|quiero|toca|hay que|tengo que) (?<q>.{3,70}?)(?: hoy)?").matcher(l); return m.matches() ? de(m.group("q")) : null;
    }
    private static String de(String q) { q = q.trim(); return q.matches("(?:el |la |mi |todo(?: el| mi)? ?)?(?:dia|plan|todo|eso|esto|horario)?") ? null : q; }
    /** Lo que se pide del día armado o de los pendientes. null si no es de esto. */
    static String entender(String original) {
        String l = llano(original); if (l.isEmpty() || l.matches(".*\\b(?:lurveta|publicaciones|descargas|viaje|cumpleanos|fiesta|fotos|galeria|carpetas?|archivos|contactos|escritorio|apps|aplicaciones|playlist|canciones)\\b.*")) return null;
        String dia = l.matches(".*\\b(?:pasado manana|(?:el |este |proximo )?(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)|la semana|el mes)\\b.*") ? "" : l.matches(".*\\b(?:para manana|de manana|dia manana|manana (?:tengo|debo)|manana me toca|organizo manana|manana (?:temprano|por)|agenda manana)\\b.*|manana .*|.* manana") && !l.matches(".*\\b(?:la|esta|por la|en la|de la|mi) manana$") ? "manana" : "hoy";
        // Los pendientes: guardar uno sin hora, tacharlo, verlos
        Matcher m = p("(?:anota|anotame|apunta|apuntame|agrega|agregame|anade|pon|ponme|mete|guarda|guardame|suma)(?:lo|la)? (?:(?:como|de|en|un|otro|en mis|a mis|a los|en los|entre mis|entre los) ?)*pendientes?(?: que| de|,)? (?:(?:lo de|que) )?(?<q>.{3,120})").matcher(l);
        if (m.matches()) return anotar(original, m.group("q"));
        m = p("(?:anota|anotame|apunta|apuntame|agrega|agregame|anade|pon|ponme|mete|guarda|guardame|suma) (?<q>.{3,120}?) (?:como|de|en|a|entre)(?: (?:los|mis|la lista de))? pendientes?").matcher(l);
        if (m.matches()) return anotar(original, m.group("q"));
        m = p("(?:tengo|hay|me quedo|me queda|quedo)(?: de)? pendientes? (?!para|hoy|manana|de hoy|por hacer|que hacer|con)(?:lo de |que |de )?(?<q>" + VERBO + "\\b.{2,120}?)(?<c>, (?:como me organizo|organizame|organizamelo|cuando|donde|en que).*)?").matcher(l);
        if (m.matches()) return m.group("c") == null ? anotar(original, m.group("q")) : paso("armar", "dia", dia, "pend", original(original, m.group("q")));
        m = p("(?:quita|quitame|borra|borrame|tacha|tachame|saca|elimina|marca como (?:hecho|listo))(?: lo de)? (?<q>.{3,80}?) (?:de|en)(?: los| mis| la lista de)? pendientes?").matcher(l);
        if (m.matches()) return paso("tachar", "de", m.group("q"));
        m = p("(?:ya (?:hice|termine|cumpli|acabe)|quita|borra|tacha|elimina)(?: con)? (?:el|ese|mi) pendiente (?:de |del |que era )?(?<q>.{3,80})").matcher(l);
        if (m.matches()) return paso("tachar", "de", m.group("q"));
        if (dia.isEmpty()) return null;
        // Quitar el que se armó
        if (l.matches("(?:quita|borra|cancela|olvida|deshaz|elimina|ya no quiero)(?:me)? (?:el (?:dia|plan)(?: de hoy)? que (?:me )?(?:armaste|hiciste|organizaste)|(?:mi |el )?(?:dia armado|plan del dia|plan de hoy|plan de mi dia))")) return paso("quitar");
        // Sacar una sola cosa del día ya aceptado: «quita lavar el carro de mi día»
        String saca = saca(original, true); if (saca != null) return paso("sacar", "de", saca);
        if (l.matches("(?:muestra(?:me)?|a ver|ver|dime|lee(?:me)?|como (?:va|quedo|esta|queda))(?: como (?:va|quedo|esta|queda))? (?:mi dia(?: armado)?|el dia armado|mi plan(?: de hoy| del dia)?|el plan (?:de hoy|del dia))(?: armado| de hoy)?|mi dia armado|que sigue (?:hoy|en mi dia|ahora en mi dia)")) return paso("ver");
        // «¿Dónde me cabe ir al banco?», «¿a qué hora puedo ir al banco hoy?», «búscale un hueco a lo de la portada»
        m = p("(?:(?:en que (?:momento|hueco|rato)|donde|cuando|a que horas?) (?:me cabe|me queda(?: tiempo| un hueco| espacio| rato)?(?: para)?|puedo meter|meto|podria|puedo|me conviene|me da tiempo de|alcanzo a)|(?:busca|buscame|buscale|hazme|hazle|abreme|encuentrame|encuentra) (?:un )?(?:hueco|espacio|rato|campo|ratico|tiempo|espacito|huequito)(?: hoy| manana)? (?:para|a))(?: hoy| manana)?(?: lo de| a)? (?<q>.{3,80}?)(?: (?:hoy|manana))?").matcher(l);
        if (m.matches() && (l.matches("(?:busca|haz|abre|encuentra).*") || l.matches(".*\\b(?:me cabe|me queda|meter|meto|me da tiempo|hueco)\\b.*") || dia.equals("manana") && l.matches(".* manana") || l.matches(".* hoy")) && m.group("q").matches("(?:" + VERBO + "|la|el|lo|los|las)\\b.*")) return paso("armar", "dia", dia, "pend", original(original, m.group("q")));
        // «Tengo que entregar la portada, ir al banco y lavar la ropa: ¿cómo me organizo?»
        String armar = AYUDA + "(?:como (?:me organizo|organizo|hago|me acomodo|me cuadro|lo organizo|los organizo|le hago|reparto|distribuyo|cuadro|acomodo)(?: " + DIA + ")?(?: (?:para )?(?:alcanzar|poder|hacer|que me alcance|que me rinda)\\b.{0,40})?|" + ARMA + "(?:lo|la|los|las|melo|mela|melos|melas)?(?: me)?(?: (?:bien|un poco|como veas|como puedas))?(?: " + DIA + "| un plan| un horario)?|(?:hazme|hagame|haz|dame|proponme|preparame|quiero|necesito|armame|arma) (?:un |el |mi )(?:plan|horario|orden|cronograma)(?: (?:del|de mi|para el|para mi) dia)?|que (?:hago|deberia hacer|me conviene hacer|toca hacer) (?:primero|de primero|antes|ahora primero)|por donde (?:empiezo|empezar|comienzo|arranco)|no se (?:por donde|como|que hacer primero|que hago primero)\\b.{0,40}|(?:no )?me (?:va a )?alcanza(?:r)? el (?:dia|tiempo)\\b.{0,40}|en que orden (?:hago|lo hago|los hago|las hago)(?: " + DIA + ")?)" + HOY + COLA;
        if (l.matches("(?:(?:hoy|manana)[ ,]+)?" + armar)) return solo(l) ? null : paso("armar", "dia", dia);
        m = p("(?:(?:hoy|manana)[ ,]+)?" + DEBO + " (?<q>.{3,220}?),? (?:y )?(?:entonces )?(?:nexa )?" + armar).matcher(l);
        if (m.matches() && !m.group("q").matches("(?:mil|muchas|muchisimas|un monton de|demasiadas|varias|tantas|mucho|muchos)\\b.{0,30}")) return paso("armar", "dia", dia, "pend", original(original, m.group("q")));
        if (m.matches()) return paso("armar", "dia", dia);
        m = p(armar.substring(0, armar.length() - HOY.length() - COLA.length()) + HOY + "[ ,]+(?:que |porque |con |y )?(?:hoy |manana )?" + DEBO + " (?<q>.{3,220})").matcher(l);
        if (m.matches()) return m.group("q").matches("(?:mil|muchas|muchisimas|un monton de|demasiadas|varias|tantas|mucho|muchos|de todo)\\b.{0,60}") ? paso("armar", "dia", dia) : paso("armar", "dia", dia, "pend", original(original, m.group("q")));
        return null;
    }
    /** «¿Cómo hago?», «ayúdame a ordenar» o «no sé cómo» a secas no son del día: les falta decir de qué. */
    private static boolean solo(String l) { return l.matches(AYUDA + "(?:como (?:hago|le hago)|no se como|" + ARMA + "(?:lo|la|los|las|melo|mela|melos|melas)?(?: (?:todo|todo esto|las cosas|la jornada))?|(?:hazme|hagame|haz|dame|proponme|preparame|quiero|necesito|armame|arma) (?:un |el |mi )(?:plan|horario|orden|cronograma)|que (?:hago|deberia hacer|toca hacer) antes|como (?:hago|le hago) (?:para )?(?:poder|hacer)\\b.*|no se como\\b.*|en que orden (?:hago|lo hago|los hago|las hago)(?: todo)?)") && !l.matches("(?:.* )?(?:organizarme|organizame|acomodarme|planeame|cuadrarme|ordenarme)"); }
    private static Pattern p(String x) { return Pattern.compile(x); }
    private static String anotar(String original, String q) { return paso("anotar", "pend", original(original, q)); }
    /** El trozo como lo dijo la persona, con sus tildes y mayúsculas. */
    static String original(String original, String q) { String o = limpio(original), l = igual(o); int i = l.length() == o.length() ? l.indexOf(q) : -1; return (i < 0 ? q : o.substring(i, i + q.length())).replaceAll("^[, ]+|[, ]+$", ""); }

    /** «entregar la portada, ir al banco y comprar pan»: cada cosa aparte. Una lista «pan y leche» no se parte. */
    static List<C> partes(String t, long ahora, TimeZone tz) {
        List<C> r = new ArrayList<>(); if (t == null) return r;
        for (String x : t.trim().split("\\s*,\\s*(?:y\\s+)?|\\s+(?:y|e)\\s+(?=(?i:(?:(?:luego|después|despues|también|tambien)\\s+)?(?:(?:tengo|hay)\\s+que\\s+|debo\\s+|me\\s+toca\\s+)?(?:ir|\\p{L}{2,}(?:ar|er|ir|ír))(?:me|te|se|le|les|lo|la|los|las)?\\b))")) {
            String s = x.replaceAll("(?i)^(?:(?:y|e|luego|después|despues|también|tambien|además|ademas|que|tengo que|debo|me toca|me falta|hay que|necesito|quiero|falta|hacer lo de|lo de)\\s+)+", "").replaceAll("[\\s,.]+$", "").trim(); if (s.length() < 3 || r.size() >= 6) continue;
            C c = new C(); int[] d = new int[1]; s = dura(s, d); boolean urge = llano(s).matches(".*\\b(?:urgente|es urgente|lo mas importante|lo primero|primero|de primero)\\b.*"); s = s.replaceAll("(?i),?\\s*(?:que )?(?:es |eso es )?(?:urgente|lo m[aá]s importante|lo primero|de primero|primero)\\b", "").trim();
            String[] resto = new String[1]; long h = Luego.momento(s, ahora, tz, resto); if (h > 0) { c.ini = h; s = resto[0].replaceAll("(?i)[\\s,]+(?:a|para|como)?$", "").trim(); } else if (h == -2 && resto[0] != null) s = resto[0].replaceAll("(?i)[\\s,]+(?:para)?$", "").trim();
            if (s.length() < 3) continue; c.que = mayus(s); c.dura = d[0] > 0 ? d[0] : estima(s); if (c.ini > 0) c.fin = c.ini + c.dura * MIN; if (urge) r.add(0, c); else r.add(c);
        }
        return r;
    }
    private static final String[] NUM = { "cero", "una", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez" };
    private static final Pattern DURA = Pattern.compile("(?i)[\\s,]*(?:que |y )?(?:(?:se |me )?(?:demora|demoro|toma|gasta|lleva|dura|tarda|tardo)\\s+)?(?:como |unas? |unos |por |m[aá]s o menos |aproximadamente )*\\b(?:(media hora)|(hora y media)|(una|dos|tres|cuatro|cinco|\\d{1,2}) horas?( y media)?|(\\d{1,3}|diez|quince|veinte|treinta|cuarenta) min(?:utos|uticos)?)\\b");
    /** Cuánto dijo que se demora, en minutos, y la frase sin eso. */
    static String dura(String s, int[] min) {
        Matcher m = DURA.matcher(s); if (!m.find()) return s; String antes = s.substring(0, m.start()); if (antes.matches("(?i).*\\b(?:en|dentro de|cada)$")) return s;
        if (m.group(1) != null) min[0] = 30; else if (m.group(2) != null) min[0] = 90;
        else if (m.group(3) != null) { int n = numero(m.group(3)); min[0] = n * 60 + (m.group(4) != null ? 30 : 0); }
        else min[0] = m.group(5).matches("\\d+") ? Integer.parseInt(m.group(5)) : new int[] { 10, 15, 20, 30, 40 }[java.util.Arrays.asList("diez", "quince", "veinte", "treinta", "cuarenta").indexOf(m.group(5).toLowerCase())];
        min[0] = Math.max(10, Math.min(480, min[0])); return (antes + s.substring(m.end())).replaceAll("\\s+", " ").trim();
    }
    private static int numero(String t) { if (t.matches("\\d+")) return Integer.parseInt(t); for (int i = 0; i < NUM.length; i++) if (NUM[i].equalsIgnoreCase(t)) return i; return 1; }
    /** Sin decir cuánto: lo que se hace en un momento, media hora; lo demás, una. */
    static int estima(String s) { return Parecido.llano(s).matches("(?:llamar|pagar|mandar|enviar|escribir|responder|contestar|recoger|confirmar|preguntar|sacar la basura|regar|consignar|transferir|recargar|imprimir|firmar|revisar el correo)\\w*\\b.*") ? 30 : 60; }

    // ── Las cuentas ──────────────────────────────────────────────────────────────
    static long dia0(long t, TimeZone tz) { Calendar c = Calendar.getInstance(tz); c.setTimeInMillis(t); c.set(Calendar.HOUR_OF_DAY, 0); c.set(Calendar.MINUTE, 0); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0); return c.getTimeInMillis(); }
    static long alas(long dia0, int h, int m, TimeZone tz) { Calendar c = Calendar.getInstance(tz); c.setTimeInMillis(dia0); c.set(Calendar.HOUR_OF_DAY, h); c.set(Calendar.MINUTE, m); return c.getTimeInMillis(); }
    static long media(long t) { long r = 30 * MIN; return (t + r - 1) / r * r; }
    static boolean chocan(long a, long b, long c, long d) { return a < d && c < b; }

    /** El primer hueco de esa duración, en horas y medias, entre las 8 de la mañana y las 8 de la noche, sin comerse el almuerzo si se puede. -1 si no cabe. */
    static long hueco(List<C> puestas, int dura, long desde, long dia0, TimeZone tz) {
        long abre = Math.max(alas(dia0, 8, 0, tz), desde), cierra = alas(dia0, 20, 0, tz), a1 = alas(dia0, 12, 30, tz), a2 = alas(dia0, 13, 30, tz);
        for (int vez = 0; vez < 2; vez++) for (long t = media(abre); t + dura * MIN <= cierra; t += 30 * MIN) {
            long f = t + dura * MIN; boolean libre = vez == 1 || !chocan(t, f, a1, a2);
            for (C c : puestas) if (c.ini > 0 && chocan(t, f, c.ini - (c.suya() && c.fin - c.ini < 31 * MIN ? 0 : MARGEN), c.fin + (c.fin - c.ini < 31 * MIN ? 0 : MARGEN))) { libre = false; break; }
            if (libre) return t;
        }
        return -1;
    }
    /** Pone los pendientes en sus huecos. `fuera` recibe los que no cupieron. Devuelve todo en orden de hora. */
    static List<C> armar(List<C> fijas, List<C> pend, long ahora, long dia0, TimeZone tz, List<C> fuera) {
        List<C> r = new ArrayList<>(fijas); long desde = Math.max(ahora + 10 * MIN, dia0);
        for (C c : pend) if (c.ini > 0) { c.fin = c.ini + c.dura * MIN; if (dia0(c.ini, tz) == dia0) r.add(c); else fuera.add(c); }
        for (C c : pend) if (c.ini <= 0) { long t = hueco(r, c.dura, desde, dia0, tz); if (t < 0) { fuera.add(c); continue; } c.ini = t; c.fin = t + c.dura * MIN; c.propuesta = true; r.add(c); }
        r.sort((a, b) -> Long.compare(a.ini, b.ini)); return r;
    }

    // ── «Cambiar algo» ───────────────────────────────────────────────────────────
    /** La que nombró, entre las del día. null si ninguna o si hay dos. */
    static C cual(List<C> l, String q) {
        String s = " " + Parecido.llano(q == null ? "" : q).replaceAll("\\b(?:el|la|los|las|lo|un|una|de|del|con|para|por|mi|mis|que|a|al|y|en)\\b", " ").replaceAll("[^a-z0-9ñ ]", " ").replaceAll("\\s+", " ").trim() + " "; if (s.trim().isEmpty()) return null;
        C mejor = null; int puntos = 0, empate = 0;
        for (C c : l) { int n = 0; String t = " " + Parecido.llano(c.que).replaceAll("[^a-z0-9ñ ]", " ") + " "; for (String w : s.trim().split(" ")) if (w.length() >= 3 && (t.contains(" " + w + " ") || w.length() > 4 && t.contains(" " + w.substring(0, w.length() - 1)))) n++; if (n > puntos) { puntos = n; mejor = c; empate = 1; } else if (n == puntos && n > 0) empate++; }
        return empate == 1 ? mejor : null;
    }
    /** ¿Todo lo que dijo está en esa cosa? «borra el mensaje de Laura» no es «Llamar a Laura». */
    static boolean toda(C c, String q) {
        String t = " " + Parecido.llano(c.que).replaceAll("[^a-z0-9ñ ]", " ") + " "; int n = 0;
        for (String w : Parecido.llano(q).replaceAll("\\b(?:el|la|los|las|lo|un|una|de|del|con|para|por|mi|mis|que|a|al|y|en|ir|hacer|esa|ese|eso)\\b", " ").replaceAll("[^a-z0-9ñ ]", " ").trim().split(" +")) { if (w.isEmpty()) continue; if (!t.contains(" " + (w.length() > 4 ? w.substring(0, w.length() - 1) : w + " "))) return false; n++; }
        return n > 0;
    }
    /** Cambia el día con lo dicho. Devuelve lo que se dice si no se pudo («»: se cambió), o null si no habla de esto. */
    static String cambia(List<C> l, String dicho, long ahora, long dia0, TimeZone tz) {
        List<C> eran = new ArrayList<>(l); long[][] t = new long[l.size()][]; boolean[] ca = new boolean[l.size()]; for (int i = 0; i < t.length; i++) { C c = eran.get(i); t[i] = new long[] { c.ini, c.fin, c.dura }; ca[i] = c.cambiada; }
        String r = cambia0(l, dicho, ahora, dia0, tz);
        for (int i = 0; i < t.length; i++) { C c = eran.get(i); if (!c.fija || c.ini == t[i][0] && c.dura == t[i][2] && l.contains(c)) continue;
            for (int j = 0; j < t.length; j++) { C x = eran.get(j); x.ini = t[j][0]; x.fin = t[j][1]; x.dura = (int) t[j][2]; x.cambiada = ca[j]; } l.clear(); l.addAll(eran);
            return "Ese se repite, y aquí lo cambiaría todos los días. Si eso quieres, di «cambia el recordatorio de " + baja(c.que) + "»."; }
        return r;
    }
    private static String cambia0(List<C> l, String dicho, long ahora, long dia0, TimeZone tz) {
        String t = llano(dicho).replaceAll("^(?:(?:no|si|mejor|pero|mas bien|entonces|a ver|que|y|dale)[ ,]+)+", ""); if (t.isEmpty()) return null;
        List<C> mias = new ArrayList<>(), prop = new ArrayList<>(); for (C c : l) { if (c.suya()) mias.add(c); if (c.propuesta || c.de.equals("pend")) prop.add(c); }
        // Quitar
        Matcher m = p("(?:quita|quitame|saca|borra|elimina|olvida|sin|no pongas|no metas|deja por fuera)(?:l[ao])?(?: lo de)?(?: (?<q>.{2,60}))?|(?<r>.{2,60}?) (?:no|hoy no|ya no|quitala|quitalo|ya la hice|ya lo hice)").matcher(t);
        if (m.matches()) { String q = m.group("q") != null ? m.group("q") : m.group("r"); C c = q == null ? prop.size() == 1 ? prop.get(0) : null : cual(l, q); if (c == null) return q == null ? "¿Cuál quito?" : null; if (!c.de.equals("pend")) return c.de.equals("cal") ? "Eso está en tu calendario y puede ser con otra persona, así que no lo quito yo." : "Ese ya es un recordatorio tuyo. Si quieres, di «borra el recordatorio de " + baja(c.que) + "»."; l.remove(c); return ""; }
        // Agregar
        m = p("(?:agrega|agregale|agregame|anade|suma|sumale|mete|metele|falta|faltan|me falta|falto|tambien(?: tengo que| falta| pon| mete)?|y tambien(?: tengo que)?|ademas(?: tengo que)?|ponle|pon|tengo que)(?: tambien)?(?: lo de)? (?<q>.{3,120})").matcher(t);
        if (m.matches() && (!t.matches("(?:pon|ponle|mete|metele|tengo que) .*") || m.group("q").matches("(?:" + VERBO + "|lo de|a las?)\\b.*"))) { String q = original(dicho, m.group("q")); String[] rr = new String[1]; long h = Luego.momento(q, ahora, tz, rr); C ya = cual(mias, h > 0 ? rr[0] : q);
            if (!(ya != null && h > 0)) { List<C> n = partes(q, ahora, tz), fuera = new ArrayList<>(); if (n.isEmpty()) return null; List<C> r = armar(new ArrayList<>(l), n, ahora, dia0, tz, fuera); l.clear(); l.addAll(r); return fuera.isEmpty() ? "" : "No me cabe " + baja(fuera.get(0).que) + "."; } }
        // Se demora más o menos
        int[] d = new int[1]; String sin = dura(t, d); if (d[0] > 0 && t.matches(".*\\b(?:demora|demoro|toma|lleva|dura|gasta|tarda|tardo)\\b.*")) { C c = cual(prop, sin); if (c == null && prop.size() == 1) c = prop.get(0); if (c == null) return "¿Cuál se demora eso?"; c.dura = d[0]; return recoloca(l, c, c.ini, ahora, dia0, tz) ? "" : "Con ese tiempo ya no me cabe hoy."; }
        // Antes o después de otra, más tarde, por la tarde
        m = p("(?:(?:pon|deja|pasa|mueve|haz|corre|coloca)(?:l[ao]|me)? )?(?:lo de )?(?<q>.{2,50}? )?(?:para )?(?<c>antes|despues|luego) de(?:l| la| el| lo de| las| los)? (?<o>.{3,50})").matcher(t);
        if (m.matches()) { C o = m.group("o").matches("almuerzo|almorzar|comer") ? new C("", "almuerzo", "rec", alas(dia0, 12, 30, tz), alas(dia0, 13, 30, tz)) : cual(l, m.group("o")), c = m.group("q") == null || m.group("q").trim().matches("|l[ao]|eso|esa|ese") ? prop.size() == 1 ? prop.get(0) : null : cual(l, m.group("q")); if (o == null || c == null || o == c) return null; if (!c.suya()) return DE_OTRO; if (m.group("c").equals("antes")) { long h = o.ini - c.dura * MIN - MARGEN; h = h / (30 * MIN) * (30 * MIN); return pon(l, c, h, ahora) ? "" : "Antes de eso ya no me cabe."; } return recoloca(l, c, Math.max(o.fin, ahora + 10 * MIN), ahora, dia0, tz) ? "" : "Después de eso ya no me cabe hoy."; }
        String[] resto = new String[1]; long h = Luego.momento(t, ahora, tz, resto); String q = h > 0 || h == -2 ? resto[0] : t; String nombre = q.replaceAll("\\b(?:pon|ponla|ponlo|ponme|deja|dejala|dejalo|pasa|pasala|pasalo|pasame|mueve|muevela|muevelo|corre|correla|correlo|haz|mejor|lo de|para|a|quiero|la quiero|mas|tarde|temprano|tardecito|antes|despues|luego|primero|de primero|de|al|final|ultim[oa]|por|en|la|el|noche|manana|que|sea|cambia|cambiala|cambialo)\\b", " ").replaceAll("[ ,]+", " ").trim();
        C c = nombre.isEmpty() ? prop.size() == 1 ? prop.get(0) : null : cual(l, nombre);
        boolean habla = h > 0 || t.matches(".*\\b(?:mas (?:tarde|temprano|tardecito)|por la (?:tarde|noche|manana)|en la (?:tarde|noche|manana)|(?:de )?primero|para manana|manana|al final|de ultimo|de ultima|luego|despues)\\b.*|(?:de )?primero .*"); if (!habla) return null;
        if (c == null) return nombre.isEmpty() || prop.size() > 1 && !nombre.isEmpty() && cual(prop, nombre) == null && nombre.matches("l[ao]|es[aeo]|es[ao]s") ? "¿Cuál cambio?" : null;
        if (!c.suya()) return DE_OTRO;
        if (h > 0 && dia0(h, tz) != dia0 || h <= 0 && t.matches(".*\\b(?:para manana|manana)\\b.*") && !t.matches(".*\\bla manana\\b.*")) { if (!c.de.equals("pend")) return "Ese ya es un recordatorio tuyo. Si quieres, di «cambia el recordatorio de " + baja(c.que) + "»."; l.remove(c); return "*"; }        // queda de pendiente para otro día
        if (h > 0) return pon(l, c, h, ahora) ? "" : h < ahora ? "Esa hora ya pasó." : "A esa hora ya tienes " + baja(topa(l, c, h).que) + ".";
        long desde = t.matches(".*\\btarde\\b.*") && !t.matches(".*\\bmas tarde\\b.*") ? alas(dia0, 14, 0, tz) : t.matches(".*\\bnoche\\b.*") ? alas(dia0, 18, 0, tz) : t.matches(".*\\b(?:primero|temprano|manana)\\b.*") ? ahora + 10 * MIN : t.matches(".*\\b(?:final|ultim[oa])\\b.*") ? l.get(l.size() - 1).fin : c.ini + 60 * MIN;
        return recoloca(l, c, Math.max(desde, ahora + 10 * MIN), ahora, dia0, tz) ? "" : "Para esa hora ya no me cabe hoy.";
    }
    static final String DE_OTRO = "Eso está en tu calendario y puede ser con otra persona, así que no lo muevo. Dime cuál de lo tuyo cambio.";
    private static C topa(List<C> l, C c, long h) { for (C x : l) if (x != c && chocan(h, h + c.dura * MIN, x.ini, x.fin)) return x; return c; }
    private static boolean pon(List<C> l, C c, long h, long ahora) { if (h < ahora || topa(l, c, h) != c) return false; c.ini = h; c.fin = h + c.dura * MIN; c.propuesta = false; c.cambiada = true; l.sort((a, b) -> Long.compare(a.ini, b.ini)); return true; }
    private static boolean recoloca(List<C> l, C c, long desde, long ahora, long dia0, TimeZone tz) { List<C> otras = new ArrayList<>(l); otras.remove(c); long h = hueco(otras, c.dura, Math.max(desde, ahora + 5 * MIN), dia0, tz); if (h < 0) return false; c.ini = h; c.fin = h + c.dura * MIN; c.cambiada = true; if (c.de.equals("pend")) c.propuesta = true; l.sort((a, b) -> Long.compare(a.ini, b.ini)); return true; }

    // ── Si algo se corre ─────────────────────────────────────────────────────────
    /** Un choque: lo suyo que quedó encima de `evento`, y a qué hora le cabe (-1 si hoy ya no). */
    static final class Choque { C suya, evento; long cabe; boolean nuevo; final List<Choque> mas = new ArrayList<>(); 
        /** Esta y las otras suyas que quedaron encima del mismo evento. */
        List<Choque> todas() { List<Choque> l = new ArrayList<>(); l.add(this); l.addAll(mas); return l; }
        /** Se puede hacer algo con ella: le cabe más tarde, o la puso Nexa y puede volver a los pendientes. */
        boolean mueve() { return cabe >= 0 || suya.de.equals("pend"); } }
    /** Lo que choca entre lo suyo y el calendario de ahora: lo del `plan` y también los recordatorios que ya tenía (`fijas`), menos los que se repiten, porque correrlos cambiaría todos los días.
     *  Si son varias encima del mismo evento van juntas en `mas`: una sola pregunta. `antes`: cómo estaba el calendario cuando se armó. `dichos`: los que ya se avisaron. */
    static Choque choque(List<C> plan, List<C> calendario, List<C> antes, List<String> dichos, List<C> fijas, long ahora, TimeZone tz) {
        List<C> mias = new ArrayList<>(plan), puestas = new ArrayList<>(); for (C x : fijas) { boolean ya = !x.suya() || x.fija; for (C y : plan) ya |= y.id.equals(x.id); if (!ya) mias.add(x); } Choque k = null;
        for (C s : mias) { if (!s.suya() || s.fin <= ahora) continue; for (C e : calendario) {
            if (k != null && !k.evento.id.equals(e.id) || !chocan(s.ini, s.fin, e.ini, e.fin) || dichos.contains(clave(s, e))) continue; C era = null; for (C x : antes) if (x.id.equals(e.id)) era = x; if (era != null && chocan(s.ini, s.fin, era.ini, era.fin)) continue;      // ya chocaban y así lo dejó
            Choque q = new Choque(); q.suya = s; q.evento = e; q.nuevo = era == null; List<C> todo = new ArrayList<>(calendario); todo.addAll(puestas); for (C x : fijas) if (!x.id.equals(s.id)) todo.add(x); for (C x : plan) if (x != s && !x.id.equals(s.id)) todo.add(x);
            q.cabe = hueco(todo, s.dura, Math.max(ahora + 10 * MIN, s.ini), dia0(s.ini, tz), tz); if (q.cabe >= 0) puestas.add(new C(s.id + "+", s.que, s.de, q.cabe, q.cabe + s.dura * MIN)); if (k == null) k = q; else k.mas.add(q); break;
        } }
        return k;
    }
    private static final Pattern PARTE = Pattern.compile("\\s*,\\s*(?:y\\s+|pero\\s+)?|\\s+(?:pero|mejor)\\s+|\\s+y\\s+(?!(?:media|cuarto|pico|cinco|diez|quince|veinte|veinticinco|treinta|cuarenta|\\d)\\b)");
    /** Lo que contesta cuando chocaron varias. «0@0;1@173…»: esas pasan, a la hora que les cabe o a la que dijo. «»: ninguna. «-1»: esa se queda y falta decidir la otra. «?»: dio una hora sin decir cuál. null: no habla de esto. */
    static String elige(Choque k, String dicho, long ahora, TimeZone tz) {
        List<Choque> t = k.todas(); List<C> cs = new ArrayList<>(); for (Choque q : t) cs.add(q.suya); String l = llano(dicho).replaceAll("[ ,]+(?:no mas|nada mas|solamente|pues|si|gracias)$", "").trim(); if (l.isEmpty()) return null;
        boolean todas = l.matches("(?:(?:si|claro|dale|hazlo|hagale|listo|ok|okay|bueno|de una|perfecto|esta bien|adelante|correcto|todas|todo)\\b).*"), queda = false; long[] h = new long[t.size()]; java.util.Arrays.fill(h, -2); int nombradas = 0;      // -2: no la nombró; -1: se queda
        for (String x : PARTE.split(l)) { if (x.matches(".*\\b(?:no|deja\\w*|igual|sin|menos|excepto|salvo|quiet[ao]s?)\\b.*")) queda = true; else if (x.matches(".*\\b(?:si|pas[ae]\\w*|mueve\\w*|corre\\w*|pon\\w*|solo|cambia\\w*)\\b.*")) queda = false;
            C c = cual(cs, x); if (c == null) continue; int i = cs.indexOf(c); nombradas++; long cu = queda ? 0 : Luego.hora(x, "", ahora, tz); h[i] = queda ? -1 : Math.max(0, cu); }
        if (nombradas == 0) {
            if (l.matches("(?:no|igual|ninguna|ninguno|nada|cancela|olvidalo|dejalo|deja(?:l[ao]s?|me)?(?: las dos| todo| todas)? (?:igual(?:es)?|asi|como estan?|ahi|quiet[ao]s?)|dejal[ao]s)(?:[ ,]+(?:las dejes?|las muevas|muevas nada|gracias|asi|igual|dejal[ao]s.{0,16}))?")) return "";
            if (!l.matches("(?:(?:si|claro|dale|hazlo|hagale|listo|ok|okay|bueno|de una|perfecto|esta bien|adelante|correcto)[ ,]*)*(?:(?:a |pasa(?:me)?|mueve|corre|pasal[ao]s|muevel[ao]s|correl[ao]s|cambial[ao]s)?[ ,]*(?:las dos|los dos|ambas|ambos|todas|todo|las tres|esas|asi)?(?: por favor| de una| ya)?)")) return Luego.hora(l, "", ahora, tz) > 0 && Ordenes.entender(dicho) == null ? "?" : null;
            StringBuilder b = new StringBuilder(); for (int i = 0; i < t.size(); i++) if (t.get(i).mueve()) b.append(b.length() == 0 ? "" : ";").append(i).append("@0"); return b.toString();
        }
        boolean pasa = false; for (long x : h) pasa |= x >= 0; StringBuilder b = new StringBuilder(); int faltan = 0, q = -1; for (int i = 0; i < h.length; i++) { if (h[i] == -1) q = i; if (h[i] == -2 && t.get(i).mueve()) faltan++; }
        if (!pasa && faltan > 0 && !todas) return "-" + q; for (int i = 0; i < h.length; i++) if (h[i] >= 0 || !pasa && h[i] == -2 && t.get(i).mueve()) b.append(b.length() == 0 ? "" : ";").append(i).append("@").append(Math.max(0, h[i])); return b.toString();
    }
    static String clave(C s, C e) { return s.id + "|" + e.id + "|" + e.ini; }

    // ── Lo que se dice ───────────────────────────────────────────────────────────
    static String mayus(String s) { s = s == null ? "" : s.trim(); return s.isEmpty() ? s : s.substring(0, 1).toUpperCase(new java.util.Locale("es", "CO")) + s.substring(1); }
    static String baja(String s) { return Ausencia.minuscula(s); }
    static int minutos(long t, TimeZone tz) { Calendar c = Calendar.getInstance(tz); c.setTimeInMillis(t); return c.get(Calendar.HOUR_OF_DAY) * 60 + c.get(Calendar.MINUTE); }
    static String hora(long t, TimeZone tz) { return Creador.horaDicha(minutos(t, tz)); }
    /** «9:00», como en la lámina. */
    static String reloj(long t, TimeZone tz) { int m = minutos(t, tz), h = m / 60 % 12; return (h == 0 ? 12 : h) + ":" + (m % 60 < 10 ? "0" : "") + m % 60; }
    /** «3:00 p. m.» */
    static String relojEntero(long t, TimeZone tz) { return reloj(t, tz) + (minutos(t, tz) < 720 ? " a. m." : " p. m."); }
    static String cuantas(int n) { return n < NUM.length ? NUM[n] : String.valueOf(n); }
    /** El título en dos renglones: «Hoy tienes tres cosas» / «y te cabe una más.» */
    static String[] titulo(List<C> l, boolean manana) {
        int f = 0, n = 0; for (C c : l) if (c.propuesta) n++; else f++; String d = manana ? "Mañana" : "Hoy";
        String a = f == 0 ? d + " no tienes nada fijo" : d + " tienes " + cuantas(f) + (f == 1 ? " cosa" : " cosas"), b = n == 0 ? f == 0 ? "y el día está libre." : cruce(l) != null ? "y dos se cruzan." : "y el resto está libre." : "y te " + (n == 1 ? "cabe " : "caben ") + cuantas(n) + (f == 0 ? n == 1 ? " cosa." : " cosas." : " más.");
        return new String[] { a, b };
    }
    /** Lo suyo que cae dentro de algo del calendario: { lo suyo, el evento }. null si nada se cruza. */
    static C[] cruce(List<C> l) { for (C s : l) if (s.suya() && s.ini > 0) for (C e : l) if (e.de.equals("cal") && e.fin - e.ini < 24 * 3600000L && chocan(s.ini, s.fin, e.ini, e.fin)) return new C[] { s, e }; return null; }
    /** Lo que dura dos horas o más dice hasta cuándo: si no, un choque con lo de la tarde no se entiende. */
    static boolean larga(C c) { return c.de.equals("cal") && c.ini >= 0 && c.fin - c.ini >= 2 * 3600000L && c.fin - c.ini < 24 * 3600000L; }
    static String sub(C c, TimeZone tz) { return c.de.equals("cal") ? "En tu calendario" + (larga(c) ? ", hasta las " + reloj(c.fin, tz) : "").replace("las 1:", "la 1:") : c.de.equals("rec") ? "Recordatorio de hoy" : c.propuesta ? "Pendiente. Aquí te cabe" : "Pendiente, a la hora que dijiste"; }
    /** Todo dicho, en orden, para quien no ve la pantalla. */
    static String dicho(List<C> l, List<C> fuera, boolean manana, TimeZone tz) {
        String[] t = titulo(l, manana); StringBuilder b = new StringBuilder(t[0] + " " + t[1]);
        for (C c : l) { String h = hora(c.ini, tz); b.append(" A ").append(h).append(c.propuesta ? " te propongo " : ", ").append(baja(c.que)).append(larga(c) ? ", hasta " + hora(c.fin, tz).replaceFirst("^a ", "") : "").append("."); }
        C[] x = cruce(l); if (x != null) b.append(" ").append(mayus(x[0].que)).append(" te cae en plena ").append(baja(x[1].que)).append(".");
        if (!fuera.isEmpty()) { b.append(" No me cupo "); for (int i = 0; i < fuera.size(); i++) b.append(i == 0 ? "" : i == fuera.size() - 1 ? " ni " : ", ").append(baja(fuera.get(i).que)); b.append(": queda de pendiente."); }
        return b.toString();
    }
    /** «La reunión se corrió», «Te salió algo nuevo». */
    static String cabeza(Choque k) {
        if (k.nuevo) return "Te salió algo nuevo"; String w = Parecido.llano(k.evento.que).split(" ")[0];
        String[][] n = { { "reunion", "La reunión" }, { "cita", "La cita" }, { "clase", "La clase" }, { "llamada", "La llamada" }, { "entrevista", "La entrevista" }, { "junta", "La junta" }, { "cena", "La cena" }, { "comida", "La comida" }, { "consulta", "La consulta" }, { "almuerzo", "El almuerzo" }, { "desayuno", "El desayuno" }, { "examen", "El examen" }, { "partido", "El partido" }, { "entrenamiento", "El entrenamiento" }, { "vuelo", "El vuelo" }, { "turno", "El turno" } };
        for (String[] x : n) if (x[0].equals(w)) return x[1] + " se corrió"; return "Algo se corrió";
    }
    /** «Entregar la portada» → «la portada»; «Ir al banco» → «ir al banco». */
    static String cosa(String que) { Matcher m = p("(?i)" + "(?:entregar|terminar|hacer|recoger|comprar|pagar|lavar|revisar|enviar|mandar|preparar|arreglar|acabar|escribir|leer|estudiar|limpiar|corregir|montar|diseñar|imprimir) ((?:el|la|los|las|mi|mis|un|una) .+)").matcher(que.trim()); return m.matches() ? baja(m.group(1)) : baja(que); }
    static String pregunta(Choque k, TimeZone tz) {
        if (!k.mas.isEmpty()) return preguntas(k, tz); if (!k.mueve()) return "Ahora choca con " + baja(k.suya.que) + ", y más tarde hoy ya no cabe. Te lo recuerdo igual a " + corta(k.suya.ini, tz) + ".";
        String c = cosa(k.suya.que), choca = "Ahora choca con " + c + ".", la = c.matches("(?:la|una|mis?) .*") && !c.matches("mi .*o") ? "La" : c.matches("las .*") ? "Las" : c.matches("los .*") ? "Los" : c.matches("(?:el|un|mi) .*") ? "Lo" : "Lo";
        if (k.cabe < 0) return choca + " Hoy ya no cabe. ¿" + la + " dejo de pendiente?"; int m = minutos(k.cabe, tz); String h = Creador.horaDicha(m).replaceAll(" (?:de la mañana|del mediodía|de la tarde|de la noche)$", "").replaceFirst("^las (\\d+)$", "las $1");
        return choca + " ¿" + la + " paso para " + h + "?";
    }
    /** «las 3 y media», sin decir de la tarde. */
    static String corta(long t, TimeZone tz) { return Creador.horaDicha(minutos(t, tz)).replaceAll(" (?:de la mañana|del mediodía|de la tarde|de la noche)$", "").replaceFirst("^a ", ""); }
    private static String junta(List<String> l) { StringBuilder b = new StringBuilder(); for (int i = 0; i < l.size(); i++) b.append(i == 0 ? "" : i == l.size() - 1 ? " y " : ", ").append(l.get(i)); return b.toString(); }
    /** Varias a la vez: se nombran todas, con su hora, y se pregunta una sola vez. */
    private static String preguntas(Choque k, TimeZone tz) {
        List<String> son = new ArrayList<>(), pasan = new ArrayList<>(), dejan = new ArrayList<>(), siguen = new ArrayList<>();
        for (Choque q : k.todas()) { son.add(baja(q.suya.que) + " a " + corta(q.suya.ini, tz)); if (q.cabe >= 0) pasan.add(cosa(q.suya.que) + " para " + corta(q.cabe, tz)); else if (q.mueve()) dejan.add(cosa(q.suya.que)); else siguen.add(baja(q.suya.que)); }
        String b = "Ahora choca con " + cuantas(son.size()) + " cosas tuyas: " + junta(son) + "."; if (!siguen.isEmpty()) b += " " + mayus(junta(siguen)) + (siguen.size() == 1 ? " hoy ya no cabe más tarde: te lo recuerdo a su hora." : " hoy ya no caben más tarde: te los recuerdo a su hora."); if (pasan.isEmpty() && dejan.isEmpty()) return b;
        return b + " ¿" + (pasan.isEmpty() ? "Dejo " : "Paso " + junta(pasan) + (dejan.isEmpty() ? "" : " y dejo ")) + (dejan.isEmpty() ? "" : junta(dejan) + (dejan.size() == 1 ? " de pendiente" : " de pendientes")) + "?";
    }
    /** «Solo muevo lo tuyo. A Laura no le escribo.» */
    static String nota(Choque k) { Matcher m = p("(?:.* )?con (?:el |la |mi )?(\\p{Lu}[\\p{L}]+(?: \\p{Lu}[\\p{L}]+)?)\\b.*").matcher(k.evento.que); return "Solo muevo lo tuyo. A " + (m.matches() ? m.group(1) + " no" : "nadie") + " le escribo."; }
}
