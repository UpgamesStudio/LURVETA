package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 0.7, láminas 13 y 15: lo de los planes para quien publica en Lurveta. Su día sin pedirlo, una publicación frente a otra, «avísame
 * cuando llegue a cien descargas» y el informe de la semana. Aquí solo se entiende y se arma lo que se dice; sin Android, para
 * probarlo en la compilación. Preguntar los números en el momento sigue gratis (EnLurveta).
 */
final class Creador {
    private Creador() { }

    private static final String N = "(?:\\d{1,3}(?:[. ]\\d{3})+|\\d{1,7}|un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|quince|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|cientos?|ciento \\w+(?: y \\w+)?|doscient[oa]s|trescient[oa]s|cuatrocient[oa]s|quinient[oa]s|seiscient[oa]s|setecient[oa]s|ochocient[oa]s|novecient[oa]s|mil|millon)";
    static final String CANTIDAD = N + "(?: (?:mil|millon(?:es)?|y " + N + "|" + N + "))*";
    private static final String COSA = "descargas?|bajadas|vistas?|visitas?|visualizaciones|favoritos?|likes?|me gustas?|comentarios?|seguidores?|personas siguiendome";

    private static boolean hay(String re, String l) { return Pattern.compile("\\b(?:" + re + ")\\b").matcher(l).find(); }
    private static String esc(String t) { return t.replace("\\", "").replace("\"", "'").replaceAll("[\\u0000-\\u001f]", " ").trim(); }
    static String paso(String que, String... kv) {
        StringBuilder b = new StringBuilder("{\"tipo\":\"creador\",\"que\":\"").append(que).append('"');
        for (int i = 0; i + 1 < kv.length; i += 2) if (kv[i + 1] != null && !kv[i + 1].trim().isEmpty()) b.append(",\"").append(kv[i]).append("\":\"").append(esc(kv[i + 1])).append('"');
        return b.append('}').toString();
    }

    // ── Números y horas dichos ──────────────────────────────────────────────────
    private static final String[] UNI = { "cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince", "dieciseis", "diecisiete", "dieciocho", "diecinueve", "veinte" };
    private static final String[] DEC = { "", "", "veinte", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa" };
    private static final String[] CEN = { "", "cien", "doscient", "trescient", "cuatrocient", "quinient", "seiscient", "setecient", "ochocient", "novecient" };
    /** «cien», «mil quinientas», «10 mil», «1.500» → el número; -1 si no es uno. */
    static long numero(String t) {
        String l = Codigos.llano(t == null ? "" : t).replaceAll("(?<=\\d)[. ](?=\\d{3}\\b)", "").trim(); if (l.isEmpty()) return -1;
        long total = 0, va = 0; boolean algo = false;
        for (String w : l.split("\\s+")) {
            if (w.equals("y")) continue;
            if (w.matches("\\d{1,9}")) { va += Long.parseLong(w); algo = true; continue; }
            if (w.equals("mil")) { total += (va == 0 ? 1 : va) * 1000; va = 0; algo = true; continue; }
            if (w.matches("millon(?:es)?")) { total = (total + (va == 0 ? 1 : va)) * 1000000; va = 0; algo = true; continue; }
            if (w.matches("un|una")) { va += 1; algo = true; continue; }
            int v = -1;
            for (int i = 0; i < UNI.length; i++) if (UNI[i].equals(w)) v = i;
            for (int i = 2; i < 10 && v < 0; i++) if (DEC[i].equals(w)) v = i * 10;
            if (v < 0 && w.matches("veinti\\w+")) for (int i = 1; i < 10; i++) if (w.equals("veinti" + UNI[i])) v = 20 + i;
            if (v < 0 && w.matches("cien|cientos?")) v = 100;
            for (int i = 2; i < 10 && v < 0; i++) if (w.matches(CEN[i] + "[oa]s")) v = i * 100;
            if (v < 0) return -1;
            va += v; algo = true;
        }
        return algo ? total + va : -1;
    }

    static final Pattern HORA = Pattern.compile("\\b(?:a|para|sobre|tipo) (?:las? )?(?<h>\\d{1,2}|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)(?:(?: y |[: ])(?<m>media|cuarto|\\d{2}|diez|veinte))?(?: en punto)?(?: ?(?<p>a ?m|p ?m|de la (?:ma[nñ]ana|tarde|noche|madrugada)|del mediodia))?\\b");
    /** Minutos desde la medianoche, o -1. Sin decir si es mañana o tarde, es la de la tarde o la noche: es para contar cómo fue el día. */
    static int hora(String l) {
        Matcher x = HORA.matcher(l); if (!x.find()) return hay("al mediodia", l) ? 720 : -1;
        int h = (int) numero(x.group("h")); if (h < 0 || h > 23) return -1;
        String m = x.group("m"), p = x.group("p") == null ? "" : x.group("p"); int min = m == null ? 0 : m.equals("media") ? 30 : m.equals("cuarto") ? 15 : (int) numero(m); if (min < 0 || min > 59) return -1;
        boolean am = p.startsWith("a") || p.matches(".*ma[nñ]ana.*") || p.contains("madrugada");
        if (h <= 12) h = h == 12 ? (am || p.contains("noche") ? 0 : 12) : am ? h : h + 12;
        return h * 60 + min;
    }
    static String horaDicha(int min) { int h = min / 60, m = min % 60, h12 = h % 12 == 0 ? 12 : h % 12; return (h12 == 1 ? "la " : "las ") + h12 + (m == 0 ? "" : m == 30 ? " y media" : m == 15 ? " y cuarto" : ":" + (m < 10 ? "0" : "") + m) + (h < 12 ? " de la mañana" : h < 13 ? " del mediodía" : h < 19 ? " de la tarde" : " de la noche"); }
    static final String[] DIAS = { "lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo" };
    static final String[] DIAS_DICHOS = { "lunes", "martes", "miércoles", "jueves", "viernes", "sábados", "domingos" };
    /** 1 lunes … 7 domingo, 0 si no dijo. */
    static int dia(String l) { for (int i = 0; i < 7; i++) if (hay("(?:los |el |cada |todos los )?" + DIAS[i] + "s?", l)) return i + 1; return 0; }

    /** La próxima vez que toca esa hora (y ese día, si es semanal), después de `ahora`. */
    static long proxima(int min, int dia, long ahora, java.util.TimeZone tz) {
        java.util.Calendar c = java.util.Calendar.getInstance(tz); c.setTimeInMillis(ahora);
        c.set(java.util.Calendar.HOUR_OF_DAY, min / 60); c.set(java.util.Calendar.MINUTE, min % 60); c.set(java.util.Calendar.SECOND, 0); c.set(java.util.Calendar.MILLISECOND, 0);
        for (int i = 0; i < 9; i++) { int d = (c.get(java.util.Calendar.DAY_OF_WEEK) + 5) % 7 + 1; if (c.getTimeInMillis() > ahora && (dia == 0 || d == dia)) return c.getTimeInMillis(); c.add(java.util.Calendar.DAY_OF_YEAR, 1); }
        return -1;
    }

    /** La de esa hora que no se alcanzó a decir (apagado, sin internet) todavía sirve: hasta tres horas después y el mismo día. */
    static boolean alcanza(long toca, long ahora, java.util.TimeZone tz) {
        if (toca <= 0 || toca > ahora || ahora - toca > 3 * 3600000L) return false;
        java.util.Calendar a = java.util.Calendar.getInstance(tz), b = java.util.Calendar.getInstance(tz); a.setTimeInMillis(toca); b.setTimeInMillis(ahora);
        return a.get(java.util.Calendar.DAY_OF_YEAR) == b.get(java.util.Calendar.DAY_OF_YEAR);
    }

    // ── Lo que se pide ─────────────────────────────────────────────────────────
    private static final String SIEMPRE = "todos los dias|cada dia|diario|a diario|diariamente|cada noche|todas las noches|en las noches|por las noches|cada tarde|todas las tardes|siempre|cada ma[nñ]ana|todas las ma[nñ]anas";
    private static final String LUR = "lurveta|mis publicaciones|mi publicacion|mis descargas|mis apps|mis juegos";
    private static final String CONTAR = "dime|digame|cuentame|cuenteme|avisame|leeme|dame|deme|pasame|quiero|quiero que me (?:digas|cuentes)|me (?:dices|cuentas|das|lees|avisas)|mandame|informame|hazme";

    /** El paso `creador`, o null si la frase no es de esto. */
    static String entender(String original) {
        String o = EnLurveta.limpio(original), l = Codigos.llano(o);
        if (l.isEmpty() || l.length() != o.length() || l.length() > 220) return null;
        if (l.matches("(?:dile|digale|mandale|enviale|escribele|pregunta(?:le)?|busca|recuerdame|acuerdame|llama|abre) .*")) return null;
        Matcher x;

        // ── Alertas: «avísame cuando mi proyecto llegue a cien descargas» ──
        String llega = "(?:llegue|llegan?|lleguen|alcance|pase|pasen|pasa|tenga|tengan|tengamos|tiene|supere|cumpla|complete|vaya|suba|marque|este)(?:mos)?(?: ya)?(?: (?:a|de|por|en))?(?: (?:las|los|mas de|unas|unos))?";
        String cuando = "(?:cuando|si|apenas|en cuanto|una vez que|el dia que|ni bien)";
        x = Pattern.compile("^(?:por favor )?(?:avisa(?:me)?|aviseme|avises|dime|digame|me (?:avisa[sr]?|avises|avise|dices|digas|cuentas|cuentes)|cuentame|alertame|notificame|pon(?:me)?(?: una)? alerta(?: para)?|(?:crea|haz)(?:me)? una alerta(?: para)?|quiero (?:una alerta|que me avises)|alerta)(?: (?:de una|ya))? " + cuando + "(?: (?:ya|yo))? (?<de>.*?)\\b ?" + llega + " (?<n>" + CANTIDAD + ")(?: (?:de )?(?<q>" + COSA + "))?(?<cola> .*)?$").matcher(l);
        Matcher y = Pattern.compile("^" + cuando + "(?: (?:ya|yo))? (?<de>.*?)\\b ?" + llega + " (?<n>" + CANTIDAD + ")(?: (?:de )?(?<q>" + COSA + "))?,? (?:me )?(?:avisa(?:s|me)?|dices|dime|cuentas|cuentame|alertas|alertame)(?<cola> .*)?$").matcher(l);
        Matcher z = x.matches() ? x : y.matches() ? y : null;
        if (z != null) {
            String q = cosa(z.group("q")), cola = z.group("cola") == null ? "" : z.group("cola").trim(), de = z.group("de").trim();
            // Batería, hora, temperatura, precio…: no es de Lurveta
            if (hay("bateria|carga|celular|temperatura|grados|hora|dolar|precio|nati|mama|papa|bus|pedido|reloj|cronometro|porcentaje|por ciento|marcador", l)) return null;
            if (q.isEmpty() && !cola.isEmpty()) { Matcher c = Pattern.compile("\\b(" + COSA + ")\\b").matcher(cola); if (c.find()) q = cosa(c.group(1)); }
            if (q.isEmpty() && !hay(LUR, l)) return null;
            long n = numero(z.group("n")); if (n < 1) return null;
            if (q.equals("seguidores")) de = ""; else {
                de = o.substring(z.start("de"), z.end("de")).trim();
                if (nombre(de).isEmpty()) { Matcher c = Pattern.compile("\\b(?:en|de) (?<c>.+)$").matcher(cola); if (c.find()) de = o.substring(o.length() - c.group("c").length()); }
                de = nombre(de);
            }
            return paso("alerta", "de", de, "cosa", q.isEmpty() ? "descargas" : q, "meta", String.valueOf(n));
        }
        if (l.matches("(?:que|cuales|cuantas) (?:son mis )?alertas (?:tengo|hay|puse|tienes|tengo puestas)?.*|(?:muestrame|dime|lee(?:me)?|ver|cuales son) (?:mis|las) alertas.*|mis alertas")) return paso("alertas");
        x = Pattern.compile("^(?:ya no me avises|quita(?:me)?|borra(?:me)?|elimina|cancela|apaga|olvida)(?: (?:de|lo de|con))?(?: (?:la|las|mi|mis|todas las|todas mis|esa))? (?:alertas?)(?: (?:de|del|que tengo de|para) (?<de>.+))?$").matcher(l);
        if (x.matches()) return paso("alerta_quitar", "de", x.group("de") == null ? "" : nombre(o.substring(x.start("de"), x.end("de"))), "todas", hay("todas|alertas", l) && x.group("de") == null ? "si" : "");

        // ── Quitar o mover su día y su informe ──
        boolean semanal = hay("semana|semanal|semanales|semanalmente", l), dia = hay("mi dia|el dia|dia en lurveta|del dia|como me fue|resumen|informe|reporte", l);
        boolean lur = hay(LUR, l);
        if (l.matches("(?:ya )?(?:no (?:me )?(?:digas|cuentes|des|leas|avises|quiero)|deja de (?:decirme|contarme|darme|leerme)|quita(?:me)?|apaga|cancela|para)\\b.*") && (semanal && hay("informe|resumen|reporte|semana en lurveta|como me fue", l) || lur && dia || hay("mi dia en lurveta|resumen del dia|resumen diario", l)))
            return paso("apagar", "cual", semanal ? "semana" : "dia");

        int h = hora(l), d = dia(l); boolean siempre = hay(SIEMPRE, l);
        // «los domingos a las 6 dame el informe», «cada domingo cuéntame cómo me fue en Lurveta»
        if (hay("informe|reporte|resumen|como me (?:fue|ha ido|esta yendo)|mi semana|semana en lurveta|numeros de la semana", l) && (d > 0 && hay("los " + DIAS[Math.max(0, d - 1)] + "s?|cada " + DIAS[Math.max(0, d - 1)] + "|todos los " + DIAS[Math.max(0, d - 1)] + "s?", l) || hay("cada semana|todas las semanas|semanalmente", l)) && (lur || semanal || hay("informe", l)) && !hay("clase|universidad|colegio|trabajo|tarea|jefe|banco", l))
            return paso("hora", "cual", "semana", "min", h < 0 ? "" : String.valueOf(h), "dia", d == 0 ? "" : String.valueOf(d));
        // «dime todos los días a las ocho cómo me fue en Lurveta»
        if (siempre && !semanal && (lur && (dia || hay("como (?:va|voy|vamos|me va)|numeros|descargas", l)) || hay("mi dia en lurveta", l)) && (hay(CONTAR, l) || h >= 0)) return paso("hora", "cual", "dia", "min", h < 0 ? "" : String.valueOf(h));
        if (h >= 0 && lur && dia && !semanal && hay(CONTAR, l) && !hay("hoy|ayer|ma[nñ]ana (?:a|por)", l)) return paso("hora", "cual", "dia", "min", String.valueOf(h));

        // ── El informe de la semana, ahora ──
        if (semanal && !hay("pasada de|proxima|que viene|entrante|santa|clase|trabajo|clima|tiempo", l) && (l.matches("(?:" + CONTAR + ")?(?: ?(?:el|mi|un))? ?(?:informe|reporte|resumen|balance)(?: semanal| de (?:la|mi|esta) semana(?: pasada)?)(?: (?:en|de) lurveta)?") || lur && hay("como (?:me|nos|le) (?:fue|ha ido|va|esta yendo)|como estuvo|informe|reporte|resumen|que tal|numeros|descargas", l)
            || l.matches("(?:dime |cuentame )?(?:como me (?:fue|ha ido)|que tal me fue|como estuvo) (?:esta|en la|la|mi) semana(?: pasada)?(?: (?:en|con) (?:lurveta|mis publicaciones))"))) return paso("semana");
        // ── Su día, ahora ──
        if (l.matches("(?:(?:" + CONTAR + "|muestrame|ver|a ver) )?(?:mi|el) dia en lurveta|(?:(?:dime|cuentame) )?como (?:me (?:fue|ha ido|va)|estuvo) (?:hoy|el dia)(?: de hoy)? (?:en|con) (?:lurveta|mis publicaciones|mis descargas)|como (?:cerro|termino) (?:el dia|mi dia|hoy) en lurveta")) return paso("dia");

        // ── Una frente a otra ──
        if (l.matches("compara(?:r)?(?:me)? (?:otra|otras|otras dos|otras publicaciones)")) return paso("comparar", "otra", "si");
        String otra = compara(o, l); if (otra != null) return otra;
        return null;
    }

    private static final String VERSUS = "(?:,? (?:o|vs|versus|contra|frente a|comparad[oa] con|o mejor|con|y) (?:la |el |con )?(?:de )?)";
    /** «¿cuál va mejor, Focus Timer o Mapa de notas?», «compara Focus con Mapa», «Focus Timer contra Mapa de notas». */
    private static String compara(String o, String l) {
        if (hay("entre|pesos|dolares|millon(?:es)?|me (?:cuentas|avisas|dices)|la mejor|opciones|precio|precios|marca|marcas|barato|barata|celulares|portatiles|tiendas?|vuelos?|hotel(?:es)?|equipo|partido|clima|pelicula|cancion|dolar|euro|almuerzo|ruta|bus|taxi", l)) return null;
        Matcher x = Pattern.compile("^(?:y )?(?:cual|quien|que publicacion|cual (?:de las dos|publicacion)) (?:(?:me )?va|le va|esta|fue|ha ido|anda|salio|rinde|pego|gusto|gusta|tuvo|tiene)(?: yendo)? (?:mejor|mas|peor|ganando)(?: (?:en|de) lurveta)?(?: (?:descargas|vistas))?[,: ]+(?<a>.+?)" + VERSUS + "(?<b>.+?)(?: en lurveta)?$").matcher(l);
        boolean si = x.matches();
        if (!si) { x = Pattern.compile("^(?:compara(?:me)?|pon(?:me)? (?:frente a frente|lado a lado)|enfrenta)(?: (?:a|los numeros de|las descargas de|como van?|mis publicaciones))? (?<a>.+?)(?:,? (?:con|contra|y|vs|versus|frente a) (?:la |el )?(?:de )?)(?<b>.+?)(?: en lurveta)?$").matcher(l); si = x.matches(); }
        if (!si) { x = Pattern.compile("^(?:como va )?(?<a>.+?),? (?:va|le va|esta) (?:mejor|peor)(?: o peor)? que (?<b>.+?)(?: en lurveta)?$").matcher(l); si = x.matches() && hay(LUR + "|publicacion|descargas", l); }
        if (!si) return null;
        String a = nombre(o.substring(x.start("a"), x.end("a"))), b = nombre(o.substring(x.start("b"), x.end("b")));
        // «esta o la otra», «la última y la anterior»: la última frente a la de antes
        boolean pa = a.isEmpty(), pb = b.isEmpty();
        if (a.length() > 60 || b.length() > 60) return null;
        // Sin decir Lurveta ni publicación, «compara A con B» puede ser de cualquier cosa: solo si los nombres suenan a los suyos lo sabe quien pregunta
        // «Compara tu carro con el mío»: cosas de la vida, no publicaciones
        if (!hay(LUR + "|publicacion(?:es)?|descargas|proyectos?", l) && (l.matches(".*\\bcompar\\w* (?:tu|su|mi|nuestr[oa]|este|esta|ese|esa) (?!app|aplicacion|juego|mod|video|software|programa).*") || Codigos.llano(b).matches("(?:el |la )?(?:tuy|mi|suy|nuestr)[oa]s?\\b.*"))) return null;
        return paso("comparar", "a", pa ? "" : a, "b", pb ? "" : b, "dicho", o, "segura", hay(LUR + "|publicacion(?:es)?|descargas|proyectos?", l) || pa && pb ? "si" : "");
    }

    /** El nombre de una publicación dicho como sea; "" si es «la última», «esta» o no dijo cuál. */
    static String nombre(String t) {
        String s = t.replaceAll("[«»\"“”¿?]", "").trim(), a;
        do { a = s; s = s.replaceAll("(?i)^(?:mi|mis|la|el|los|las|una?|de|del|en|a|al|que|ya|se|le|me|yo|esa|ese|esta|este)\\s+", "").replaceAll("(?i)^(?:nueva |nuevo |[uú]ltima |[uú]ltimo )?(?:publicaci[oó]n|publicaciones|app|aplicaci[oó]n|juego|mod|proyecto|programa|video|post|cosa)(?:\\s+(?:nueva|nuevo|[uú]ltima|anterior|de|del|llamad[oa]|que se llama))*(?:\\s+|$)", "").trim(); } while (!a.equals(s));
        return Codigos.llano(s).matches("|mi|mis|la|el|lurveta|en lurveta|yo|esta|este|esa|eso|otra|otro|ultima|ultimo|nueva|nuevo|(?:anterior|pasada|otra)(?: (?:o |a ver |y |que |va |mejor|peor|comparala|comparalas|con ).*)?|primera|publicacion|proyecto|que|se|le|me|ya|las dos|ella|el total|total") ? "" : s;
    }

    static String cosa(String q) {
        if (q == null) return ""; String l = Codigos.llano(q);
        return l.matches("descargas?|bajadas") ? "descargas" : l.matches("vistas?|visitas?|visualizaciones") ? "vistas" : l.matches("favoritos?|likes?|me gustas?") ? "favoritos" : l.matches("comentarios?") ? "comentarios" : l.matches("seguidores?|personas siguiendome") ? "seguidores" : "";
    }
    static String cosas(String q, long n) { return n != 1 ? q : q.equals("seguidores") ? "seguidor" : q.replaceAll("s$", ""); }
    static String mil(long n) { String s = Long.toString(n); StringBuilder b = new StringBuilder(); for (int i = 0; i < s.length(); i++) { if (i > 0 && (s.length() - i) % 3 == 0) b.append('.'); b.append(s.charAt(i)); } return b.toString(); }

    // ── Las alertas guardadas ──────────────────────────────────────────────────
    static final int MAX = 20;
    static final class A { String id = "", de = "", pub = "", cosa = "descargas"; long meta, van; }
    /** Las alertas de las que habla: «la de descargas de Focus» es una; «la de descargas», las que haya de eso; «la de Focus», las de esa publicación. */
    static List<A> cuales(List<A> l, String dicho) {
        String cosa = "", de = Codigos.llano(dicho).replaceAll("\\b(?:alertas?|lurveta)\\b", " "); Matcher m = Pattern.compile("\\b(?:" + COSA + ")\\b").matcher(de);
        if (m.find()) { String c = cosa(m.group()); if (!c.isEmpty()) { String sin = (de.substring(0, m.start()) + " " + de.substring(m.end())); cosa = c; de = sin; } }
        de = de.replaceAll("\\s+", " ").trim().replaceAll("^(?:(?:de|del|la|el|las|los|en|para) )+|(?:^| )(?:de|del|la|las|el|los|en|para)$", "").trim(); List<A> r = new ArrayList<>();
        for (A x : l) { String t = Codigos.llano(x.de); if ((cosa.isEmpty() || x.cosa.equals(cosa)) && (de.isEmpty() ? !cosa.isEmpty() : !t.isEmpty() && (t.contains(de) || de.contains(t)))) r.add(x); }
        if (r.isEmpty() && !cosa.isEmpty()) for (A x : l) if (Codigos.llano(x.de).contains(Codigos.llano(dicho).trim())) r.add(x);      // una publicación que se llama «Vistas»
        return r;
    }
    /** Una por renglón; el nombre va de último porque puede traer cualquier letra. */
    static String guardar(List<A> l) { StringBuilder b = new StringBuilder(); for (A a : l) b.append(a.cosa).append('\t').append(a.meta).append('\t').append(a.van).append('\t').append(a.pub).append('\t').append(a.de.replaceAll("[\\t\\n]", " ")).append('\n'); return b.toString(); }
    static List<A> leer(String t) {
        List<A> l = new ArrayList<>();
        for (String r : (t == null ? "" : t).split("\n")) { String[] c = r.split("\t", 5); if (c.length < 5) continue; try { A a = new A(); a.cosa = c[0]; a.meta = Long.parseLong(c[1]); a.van = Long.parseLong(c[2]); a.pub = c[3]; a.de = c[4]; l.add(a); } catch (NumberFormatException e) { /* un renglón dañado no tumba los demás */ } }
        return l;
    }
    private static boolean esta(List<A> l, A a, boolean conMeta) { for (A n : l) if (n.cosa.equals(a.cosa) && n.pub.equals(a.pub) && (!conMeta || n.meta == a.meta)) return true; return false; }
    /** Lo que quitó mientras se miraba no vuelve, lo que cambió de número vale con el nuevo, y lo que pidió no se pierde. Deja en `llegaron` solo las que siguen puestas. */
    static List<A> alMirar(List<A> miradas, List<A> quedan, List<A> llegaron, List<A> hoy) {
        List<A> r = new ArrayList<>(); llegaron.removeIf(a -> !esta(hoy, a, true));
        for (A a : quedan) if (esta(hoy, a, true)) r.add(a);
        for (A n : hoy) if (!esta(miradas, n, true)) r.add(n);
        return r;
    }
    static String dicha(A a) { return (a.cosa.equals("seguidores") ? "" : a.de.isEmpty() ? "tu última publicación " : "«" + a.de + "» ") + "llegue" + " a " + mil(a.meta) + " " + a.cosa; }
    static String lista(List<A> l) {
        if (l.isEmpty()) return "No tienes alertas. Dime, por ejemplo, «avísame cuando llegue a cien descargas».";
        StringBuilder b = new StringBuilder(l.size() == 1 ? "Tienes una alerta: cuando " : "Tienes " + l.size() + " alertas: cuando ");
        for (int i = 0; i < Math.min(5, l.size()); i++) b.append(i == 0 ? "" : i == Math.min(5, l.size()) - 1 && l.size() <= 5 ? ", y cuando " : ", cuando ").append(dicha(l.get(i)));
        return b.append(l.size() > 5 ? " y " + (l.size() - 5) + " más." : ".").toString();
    }
    static String cumplida(A a, long van) { return (a.cosa.equals("seguidores") ? "¡Ya tienes " : "¡«" + a.de + "» ya tiene ") + mil(van) + " " + cosas(a.cosa, van) + "! Querías que te avisara a las " .replace("a las ", a.cosa.matches("descargas|vistas") ? "a las " : "a los ") + mil(a.meta) + "."; }
    /** «mejor 200», «que sean doscientas», «cámbialo a 500» → 200; -1 si no. */
    static long cambio(String t) {
        String l = Codigos.llano(EnLurveta.limpio(t));
        Matcher x = Pattern.compile("^(?:no,? ?)?(?:mejor|que sean?|cambial[oa] (?:a|por)|pon(?:le|lo|la)?|ponme|cuando (?:llegue|tenga|pase)(?: a| de)?|a|a los|a las|con|digamos)? ?(?:en |a )?(?<n>" + CANTIDAD + ")(?: (?:" + COSA + "))?$").matcher(l);
        return x.matches() ? numero(x.group("n")) : -1;
    }
}
