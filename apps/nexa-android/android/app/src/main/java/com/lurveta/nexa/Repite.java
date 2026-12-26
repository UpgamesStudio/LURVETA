package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 0.7: cada cuánto se repite un recordatorio: «el 24 de cada mes», «cada 24, Railway, avísame», «todos los lunes y
 * jueves», «cada 12 de marzo», «cada 8 horas», «a fin de mes, siempre». Java puro, sin Android: pruebas/RepitePrueba.java.
 *
 * La repetición se guarda como texto corto:
 *   dia · dias:N · min:N · semana:lunes,jueves · mes:15,30 · meses:N:D · mesdia:K:lunes (K 1-4, o -1 el último) · anio:MM-DD
 * Un «?» en lugar del dato («mes:?», «semana:?», «anio:?», «?») es lo que falta y se pregunta. El 29, 30 o 31, en un mes que no
 * los tiene, es el último día. Nunca se adivina qué día es un pago: si no lo dijeron, se pregunta.
 */
final class Repite {
    private Repite() {}

    static final int HORA = 9;                    // la hora de siempre, si no dijeron ninguna: Nexa la dice en voz alta
    static final int MINIMO_MIN = 30;             // más seguido que esto no: Nexa lo dice

    private static final String N = "(?:\\d{1,3}|un|una|uno|primero|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieciseis|diecisiete|dieciocho|diecinueve|veinte|veinti[a-z]+"
        + "|treinta(?: y (?:un|uno))?|cuarenta|cuarenta y cinco|cincuenta)";
    private static final String SEM = "(?:lunes|martes|miercoles|jueves|viernes|sabados?|domingos?)";
    private static final String MES = "(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)";
    private static final String LISTA_SEM = SEM + "(?:(?: ?, ?| y | e |, y )(?:los |el |cada )?" + SEM + ")*";
    private static final String LISTA_N = "(?:dia )?" + N + "(?:(?: ?, | y )(?:el |los |cada )?(?:dia )?" + N + "(?! (?:de la|am|pm|horas?|minutos?)))?";
    private static final String CADA_MES = "(?:cada mese?s?|todos los mese?s?|todo los mese?s?|cada uno de los meses|mensual(?:mente|es)?|mes a mes|mes tras mes|(?:una vez )?(?:al|por) mes)";
    private static final String CADA_ANIO = "(?:cada anos?|todos los anos?|anual(?:mente|es)?|ano tras ano|una vez al ano)";
    private static final String CADA_SEMANA = "(?:cada semana|todas las semanas|semanal(?:mente|es)?|(?:una vez )?(?:a la|por) semana|cada 8 dias|cada ocho dias)";
    private static final String CADA_DIA = "(?:todos los dias|todo los dias|cada dia|a diario|diario|diaria|diariamente|dia a dia|(?:una vez )?al dia|dia de por medio)";

    // Lo que no puede venir después de un número suelto para que sea un día del mes
    private static final String NO_DIA = "(?! ?(?:horas?|horitas?|minutos?|minuticos?|mins?|segundos?|dias?|semanas?|quincenas?|meses|mes(?! )|anos?|veces|pesos|mil|%|[:.]\\d|\\d))(?![a-z0-9])";
    private static final String ANTES = "(?<![a-z0-9])";

    private static Pattern p(String s) { return Pattern.compile(ANTES + s + "(?![a-z0-9])"); }

    private static final Pattern CADA_TIEMPO = p("cada (?:(?<media>media hora)|(?<una>hora)|(?<n>" + N + ") (?<u>horas?|horitas?|minutos?|minuticos?|mins?|dias?|semanas?|meses|anos?)(?<medio> y media)?)");
    private static final Pattern PERIODO = p("(?:cada )?(?<p>bimestral(?:mente)?|bimestre|trimestral(?:mente)?|trimestre|semestral(?:mente)?|semestre|quincenal(?:mente)?|quincenas?)|todas las (?<q>quincenas)|los dias de (?<r>quincena)");
    private static final Pattern FIN_MES = p("(?:(?:el |los )?ultimos? dias? (?:de |del )?(?<cada1>cada |todos los )?mes(?:es)?|(?:a |al |el |los )?(?<cada2>cada |todos los )?(?:fin|fines|final|finales) (?:de |del )(?<cada3>cada |todos los )?mes(?:es)?)");
    private static final Pattern INI_MES = p("(?:a |al |el )?(?<cada1>cada )?(?:principios?|comienzos?|inicios?) (?:de |del )(?<cada2>cada |todos los )?mes(?:es)?");
    private static final Pattern K_SEM = p("(?:el |los |cada )?(?<k>primer|primeros?|segundos?|tercer|terceros?|cuartos?|ultimos?) (?<s>" + SEM + ") (?:de |del )(?<cada>cada |todos los )?mes(?:es)?");
    private static final Pattern FECHA = p("(?<antes>(?:todos los|cada|el|los)(?: dias?)?) (?<d>" + N + ") de (?<m>" + MES + ")(?<cada>(?: de)? (?:cada ano|todos los anos))?");
    // «el 24 de cada mes», «los 15 y 30 de todos los meses», «el día 5 del mes», «cada mes el 24»
    private static final Pattern DIA_MES = p("(?:el |los |todos los |cada |para el |cada (?=dia ))?(?:dias? )?(?<l>" + LISTA_N + ") (?:de |del |en )?(?:cada mese?s?|todos los mese?s?|todo los mese?s?|cada uno de los meses|(?<suelto>del? mes|mes))");
    private static final Pattern MES_DIA = p(CADA_MES + ",? (?:es |son |toca |cae |caen )?(?:el|los|cada|para el|al)(?: dias?)? (?<l>" + LISTA_N + ")" + "(?! de (?:" + MES + "))");
    // «cada 24», «todos los 24»: un número suelto tras «cada» es el día del mes
    private static final Pattern CADA_N = Pattern.compile(ANTES + "(?:cada|todos los|todo los)(?: dias?)? (?<l>" + LISTA_N + ")" + NO_DIA);
    // «los 24» a secas solo vale si lo que sigue es lo que hay que hacer («recuérdame llevar los 3 libros» no)
    private static final Pattern LOS_N = Pattern.compile("(?:^|(?<=[, ]))los (?<l>" + LISTA_N + ")(?=$| ?,|  | (?:de |que |me toca|toca|tengo|hay|pago|debo|se paga|recuerdame|acuerdame|avisame|[a-z]+(?:ar|er|ir)(?:me|lo|la|le)?(?: |$)))");
    private static final Pattern CADA_SEM = p("(?:cada|todos los|todo los|los)(?: dias?)? (?<l>" + LISTA_SEM + ")");
    private static final Pattern ENTRE_SEMANA = p("(?:entr[ea] semana|(?:todos los|los|cada) dias? (?:habiles|laborales|de trabajo|de semana)|(?:todos los dias )?de lunes a viernes)");
    private static final Pattern LUN_SAB = p("(?:todos los dias )?de lunes a sabados?");
    private static final Pattern FIN_SEM = p("(?:cada|todos los|los) (?:fin|fines) de semana");
    private static final Pattern PARTE = p("(?:todas las|cada) (?<p>mananas?|tardes?|noches?|madrugadas?)");
    private static final Pattern U_MES = p(CADA_MES), U_ANIO = p(CADA_ANIO), U_SEMANA = p(CADA_SEMANA), U_DIA = p(CADA_DIA);
    // «siempre» cuenta si está junto al pedido o cierra la frase; «recuérdame que siempre llegan tarde» no
    private static final String PIDE = "(?:recuerda ?me(?:lo)?|recuerdeme(?:lo)?|recordame(?:lo)?|acuerda ?me(?:lo)?|acuerdeme(?:lo)?|avisa ?me|aviseme|me (?:lo )?recuerd[ae]s?|me avis[ae]s?|hazme acordar|que no se me (?:olvide|pase))";
    private static final Pattern SIEMPRE = Pattern.compile("(?<=" + PIDE + ",? )siempre(?: siempre)?(?![a-z])(?! (?:que|me|se|lo|la|le|llega|esta|hay) )|" + ANTES + "(?:y )?(?:para |por )?siempre(?=,? (?:que )?" + PIDE + ")|" + ANTES + "(?:y )?(?:para |por )?siempre(?: por favor| porfa)?$|^siempre(?= )|(?<=(?:el|los|dia) \\d{1,2} )siempre|" + ANTES + "siempre(?= (?:me toca|toca|tengo que|hay que|pago|debo) )");

    private static final Pattern SUELTO_FECHA = p("(?:el |para el )?(?:dias? )?(?<d>" + N + ") de (?<m>" + MES + ")");
    private static final Pattern SUELTO_NUM = Pattern.compile("(?:^|(?<=[, ]))(?:el|los|para el|dia|dias)(?: dias?)? (?<l>" + LISTA_N + ")" + NO_DIA + "(?! de " + MES + ")");
    private static final Pattern SUELTO_SEM = p("(?:el |los |para el )?(?<l>" + LISTA_SEM + ")");

    private static int num(String t) { return t == null ? -1 : t.equals("primero") ? 1 : Ordenes.numero(t); }

    private static void tapar(StringBuilder l, boolean[] fuera, int a, int b) { for (int i = a; i < b; i++) { fuera[i] = true; l.setCharAt(i, '#'); } }

    /**
     * Busca en la frase (sin tildes) cada cuánto se repite. Marca en `fuera` lo que usó y deja en `p` la repetición y, si la
     * dijeron, la parte del día. No toca nada si la frase no habla de repetir.
     */
    static void leer(String frase, Recordatorios.Pedido p, boolean[] fuera) {
        StringBuilder l = new StringBuilder(frase);
        for (int i = 0; i < fuera.length; i++) if (fuera[i]) l.setCharAt(i, ' ');
        Matcher x;
        String r = "";
        // «siempre» se busca en la frase entera: el «recuérdame» que lo acompaña ya está tapado
        boolean siempre = false;
        x = SIEMPRE.matcher(frase);
        while (x.find()) { siempre = true; tapar(l, fuera, x.start(), x.end()); }

        // «todas las noches a las 9»: todos los días, por la noche
        x = PARTE.matcher(l);
        if (x.find()) { p.parte = x.group("p").replaceAll("s$", ""); r = "dia"; tapar(l, fuera, x.start(), x.end()); }

        if (r.isEmpty() && (x = CADA_TIEMPO.matcher(l)).find()) { r = tiempo(x); if (!r.isEmpty()) tapar(l, fuera, x.start(), x.end()); }
        if (r.isEmpty() && (x = PERIODO.matcher(l)).find()) {
            String q = x.group("p") != null ? x.group("p") : "quincena";
            boolean suelta = q.equals("quincena") && !x.group().startsWith("cada") && x.group("r") == null && !siempre;
            if (!suelta) { r = q.startsWith("quincen") ? "mes:15,30" : "meses:" + (q.startsWith("bi") ? 2 : q.startsWith("tri") ? 3 : 6) + ":?"; tapar(l, fuera, x.start(), x.end()); }
        }
        boolean mes = false, anio = false, semana = false, dia = false;
        if (r.isEmpty() && (x = K_SEM.matcher(l)).find() && (x.group("cada") != null || x.group().startsWith("cada") || x.group().startsWith("los") || siempre || hay(U_MES, l))) {
            String k = x.group("k");
            r = "mesdia:" + (k.startsWith("pri") ? 1 : k.startsWith("seg") ? 2 : k.startsWith("ter") ? 3 : k.startsWith("cua") ? 4 : -1) + ":" + singular(x.group("s"));
            tapar(l, fuera, x.start(), x.end());
        }
        if (r.isEmpty() && (x = FIN_MES.matcher(l)).find() && (x.group("cada1") != null || x.group("cada2") != null || x.group("cada3") != null || x.group().startsWith("los") || siempre || fuera(U_MES, l, x))) { r = "mes:31"; tapar(l, fuera, x.start(), x.end()); }
        if (r.isEmpty() && (x = INI_MES.matcher(l)).find() && (x.group("cada1") != null || x.group("cada2") != null || siempre || fuera(U_MES, l, x))) { r = "mes:1"; tapar(l, fuera, x.start(), x.end()); }
        if (r.isEmpty() && (x = FECHA.matcher(l)).find() && (x.group("cada") != null || x.group("antes").matches("(?:todos los|cada|los).*") || siempre || hay(U_ANIO, l))) {
            r = anio(num(x.group("d")), x.group("m"));
            if (!r.isEmpty()) tapar(l, fuera, x.start(), x.end());
        }
        // El «del mes» suelto («el 5 del mes») solo repite si además dijeron «siempre» o «cada»
        if (r.isEmpty() && (x = DIA_MES.matcher(l)).find() && (x.group("suelto") == null || x.group().matches("(?:cada|todos los|los) .*") || siempre)) { r = mes(x.group("l")); if (!r.isEmpty()) tapar(l, fuera, x.start(), x.end()); }
        if (r.isEmpty() && (x = MES_DIA.matcher(l)).find()) { r = mes(x.group("l")); if (!r.isEmpty()) tapar(l, fuera, x.start(), x.end()); }
        if (r.isEmpty() && (x = ENTRE_SEMANA.matcher(l)).find()) { r = "semana:lunes,martes,miercoles,jueves,viernes"; tapar(l, fuera, x.start(), x.end()); }
        if (r.isEmpty() && (x = LUN_SAB.matcher(l)).find()) { r = "semana:lunes,martes,miercoles,jueves,viernes,sabado"; tapar(l, fuera, x.start(), x.end()); }
        if (r.isEmpty() && (x = FIN_SEM.matcher(l)).find()) { r = "semana:sabado,domingo"; tapar(l, fuera, x.start(), x.end()); }
        if (r.isEmpty() && (x = CADA_SEM.matcher(l)).find()) { r = "semana:" + semana(x.group("l")); tapar(l, fuera, x.start(), x.end()); }
        if (r.isEmpty() && (x = CADA_N.matcher(l)).find()) { r = mes(x.group("l")); if (!r.isEmpty()) tapar(l, fuera, x.start(), x.end()); }
        if (r.isEmpty() && (x = LOS_N.matcher(l)).find()) { r = mes(x.group("l")); if (!r.isEmpty()) tapar(l, fuera, x.start(), x.end()); }

        // Las palabras que solo dicen la frecuencia: «cada mes», «mensual», «todos los años»
        x = U_MES.matcher(l); while (x.find()) { mes = true; tapar(l, fuera, x.start(), x.end()); }
        x = U_ANIO.matcher(l); while (x.find()) { anio = true; tapar(l, fuera, x.start(), x.end()); }
        x = U_SEMANA.matcher(l); while (x.find()) { semana = true; tapar(l, fuera, x.start(), x.end()); }
        x = U_DIA.matcher(l); while (x.find()) { if (x.group().equals("dia de por medio")) { if (r.isEmpty()) r = "dias:2"; } else dia = true; tapar(l, fuera, x.start(), x.end()); }

        boolean abierto = r.startsWith("meses:") && r.endsWith("?");
        if (r.isEmpty() && !(siempre || mes || anio || semana || dia)) return;
        if (r.isEmpty() || abierto) {
            // El día se dijo aparte: «el 24 me toca lo de Railway, acuérdame siempre»
            if (!abierto && !semana && !mes && !dia && (x = SUELTO_FECHA.matcher(l)).find()) { r = anio(num(x.group("d")), x.group("m")); if (!r.isEmpty()) tapar(l, fuera, x.start(), x.end()); }
            else if (!anio && !semana && !dia && (x = SUELTO_NUM.matcher(l)).find()) {
                String m = mes(x.group("l"));
                if (!m.isEmpty()) { r = abierto ? r.replace("?", m.substring(4).split(",")[0]) : m; tapar(l, fuera, x.start(), x.end()); }
            } else if (!abierto && !anio && !mes && !dia && (x = SUELTO_SEM.matcher(l)).find()) { r = "semana:" + semana(x.group("l")); tapar(l, fuera, x.start(), x.end()); }
        }
        if (r.isEmpty()) r = mes ? "mes:?" : anio ? "anio:?" : semana ? "semana:?" : dia ? "dia" : "?";
        p.repite = r;
    }

    private static boolean hay(Pattern u, CharSequence l) { return u.matcher(l).find(); }
    /** ¿La frecuencia está dicha fuera de lo que ya encontró `x`? */
    private static boolean fuera(Pattern u, CharSequence l, Matcher x) { return u.matcher(l.subSequence(0, x.start())).find() || u.matcher(l.subSequence(x.end(), l.length())).find(); }

    private static String tiempo(Matcher x) {
        if (x.group("media") != null) return "min:30";
        if (x.group("una") != null) return "min:60";
        int n = num(x.group("n"));
        String u = x.group("u");
        if (n < 1) return "";
        if (u.startsWith("hor")) { int m = n * 60 + (x.group("medio") != null ? 30 : 0); return m <= 72 * 60 ? (m % 1440 == 0 ? (m == 1440 ? "dia" : "dias:" + m / 1440) : "min:" + m) : ""; }
        if (u.startsWith("min")) return "min:" + n;
        // «cada 8 días» es cada semana y «cada 15 días», cada dos, como se dice aquí
        if (u.startsWith("dia")) return n == 1 ? "dia" : "dias:" + (n == 8 ? 7 : n == 15 ? 14 : n);
        if (u.startsWith("sem")) return "dias:" + 7 * n;
        if (u.startsWith("mes")) return n == 1 ? "mes:?" : n <= 24 ? "meses:" + n + ":?" : "";
        return n == 1 ? "anio:?" : n <= 2 ? "meses:" + 12 * n + ":?" : "";
    }

    private static String mes(String lista) {
        List<Integer> d = new ArrayList<>();
        for (String t : lista.replaceAll("\\b(?:el|los|cada|dias?)\\b", " ").split(",| y ")) {
            t = t.trim();
            if (t.isEmpty()) continue;
            int n = num(t);
            if (n < 1 || n > 31) return "";
            if (!d.contains(n)) d.add(n);
        }
        Collections.sort(d);
        return d.isEmpty() ? "" : "mes:" + d.toString().replaceAll("[\\[\\] ]", "");
    }

    static final String[] MESES = { "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre" };
    private static final int[] DIAS = { 31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31 };
    private static String anio(int d, String mes) {
        int m = java.util.Arrays.asList(MESES).indexOf(mes.equals("setiembre") ? "septiembre" : mes);
        return m < 0 || d < 1 || d > DIAS[m] ? "" : String.format(Locale.ROOT, "anio:%02d-%02d", m + 1, d);
    }

    private static final String[] SEMANA = { "domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado" };
    private static final String[] SEMANA_DICHA = { "domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado" };
    private static String singular(String s) { return s.replaceAll("^(sabado|domingo)s$", "$1"); }
    private static int diaSemana(String s) { return java.util.Arrays.asList(SEMANA).indexOf(s) + 1; }
    private static String semana(String lista) {
        List<String> d = new ArrayList<>();
        Matcher x = Pattern.compile(SEM).matcher(lista);
        while (x.find()) { String s = singular(x.group()); if (!d.contains(s)) d.add(s); }
        // Del lunes al domingo, se digan en el orden que se digan
        Collections.sort(d, (a, b) -> (diaSemana(a) + 5) % 7 - (diaSemana(b) + 5) % 7);
        return String.join(",", d);
    }

    // ── Completar lo que faltaba ────────────────────────────────────────────────
    static boolean falta(String r) { return r != null && r.contains("?"); }

    static String pregunta(String r) {
        if (r.startsWith("semana")) return "¿Qué día de la semana?";
        if (r.startsWith("anio")) return "¿Qué día y de qué mes?";
        if (r.startsWith("mes")) return "¿Qué día del mes?";
        return "¿Cada cuánto te lo recuerdo: cada día, cada semana o cada mes?";
    }

    /** La respuesta a esa pregunta: «el 24», «los lunes», «el último», «cada mes». null si no la contesta. Puede quedar algo por preguntar. */
    static String completar(String r, String respuesta) {
        String l = Parecido.llano(respuesta == null ? "" : respuesta).replaceAll("[¿?¡!.]+", " ").replaceAll("\\s+", " ").trim();
        if (l.isEmpty()) return null;
        if (r.startsWith("mes") && l.matches("(?:pues )?(?:el |los |a )?(?:ultimo(?: dia)?|fin(?:al)?|fin(?:al)? de mes|ultimo dia del mes|ultimo del mes)")) return r.startsWith("meses") ? r.replace("?", "31") : "mes:31";
        Recordatorios.Pedido p = new Recordatorios.Pedido();
        leer(l, p, new boolean[l.length()]);
        if (!p.repite.isEmpty() && !p.repite.equals("?")) {
            if (r.startsWith("meses") && p.repite.matches("mes:\\d+")) return r.replace("?", p.repite.substring(4));
            return p.repite;
        }
        if (r.equals("?")) {
            if (l.matches("(?:pues )?(?:cada |todos los |por )?(?:mes|meses|mensual)")) return "mes:?";
            if (l.matches("(?:pues )?(?:cada |todas las |por )?(?:semana|semanas|semanal)")) return "semana:?";
            if (l.matches("(?:pues )?(?:cada |todos los |por )?(?:dia|dias|diario)")) return "dia";
            if (l.matches("(?:pues )?(?:cada |todos los |por )?(?:ano|anos|anual)")) return "anio:?";
        }
        Matcher x = SUELTO_FECHA.matcher(l);
        if ((r.startsWith("anio") || r.equals("?")) && x.find()) { String a = anio(num(x.group("d")), x.group("m")); return a.isEmpty() ? null : a; }
        if (r.startsWith("semana") || r.equals("?")) { x = SUELTO_SEM.matcher(l); if (x.find()) return "semana:" + semana(x.group("l")); }
        if (r.startsWith("mes") || r.equals("?")) {
            x = Pattern.compile("^(?:pues |como |seria |es )?(?:el |los |cada )?(?:dias? )?(" + LISTA_N + ")(?: (?:de cada|del?|cada) mes)?(?: por favor)?$").matcher(l);
            if (x.find()) { String m = mes(x.group(1)); if (!m.isEmpty()) return r.startsWith("meses") ? r.replace("?", m.substring(4).split(",")[0]) : m; }
        }
        return null;
    }

    // ── La próxima vez ──────────────────────────────────────────────────────────
    /**
     * La primera vez después de `despues`, a la misma hora y minuto que `base` (que además es de donde se cuentan los
     * «cada 15 días» o «cada 3 meses»). -1 si la repetición no está completa.
     */
    static long proxima(String r, long base, long despues, TimeZone tz) {
        if (r == null || r.isEmpty() || falta(r)) return -1;
        Calendar b = cal(base, tz);
        int h = b.get(Calendar.HOUR_OF_DAY), m = b.get(Calendar.MINUTE);
        String[] t = r.split(":");
        try {
            switch (t[0]) {
                case "min": {
                    long paso = Integer.parseInt(t[1]) * 60000L;
                    return base > despues ? base : base + ((despues - base) / paso + 1) * paso;
                }
                case "dia": return dias(1, b, despues);
                case "dias": return dias(Integer.parseInt(t[1]), b, despues);
                case "semana": {
                    Calendar c = a(cal(despues, tz), h, m);
                    for (int i = 0; i < 9; i++) { if (c.getTimeInMillis() > despues && ("," + t[1] + ",").contains("," + SEMANA[c.get(Calendar.DAY_OF_WEEK) - 1] + ",")) return c.getTimeInMillis(); c.add(Calendar.DAY_OF_MONTH, 1); }
                    return -1;
                }
                case "mes": {
                    Calendar c = a(cal(despues, tz), h, m);
                    for (int i = 0; i < 3; i++) {
                        for (String d : t[1].split(",")) { Calendar k = enDia(c, Integer.parseInt(d)); if (k.getTimeInMillis() > despues) return k.getTimeInMillis(); }
                        c.set(Calendar.DAY_OF_MONTH, 1); c.add(Calendar.MONTH, 1);
                    }
                    return -1;
                }
                case "meses": {
                    int cada = Integer.parseInt(t[1]), d = Integer.parseInt(t[2]);
                    Calendar c = (Calendar) b.clone(); c.set(Calendar.DAY_OF_MONTH, 1);
                    for (int i = 0; i < 1200; i++) { Calendar k = enDia(c, d); if (k.getTimeInMillis() > despues && k.getTimeInMillis() >= base) return k.getTimeInMillis(); c.add(Calendar.MONTH, cada); }
                    return -1;
                }
                case "mesdia": {
                    Calendar c = a(cal(despues, tz), h, m); c.set(Calendar.DAY_OF_MONTH, 1);
                    for (int i = 0; i < 3; i++) {
                        Calendar k = (Calendar) c.clone();
                        k.set(Calendar.DAY_OF_WEEK, diaSemana(t[2])); k.set(Calendar.DAY_OF_WEEK_IN_MONTH, Integer.parseInt(t[1]));
                        if (k.getTimeInMillis() > despues) return k.getTimeInMillis();
                        c.add(Calendar.MONTH, 1);
                    }
                    return -1;
                }
                case "anio": {
                    Calendar c = a(cal(despues, tz), h, m);
                    for (int i = 0; i < 3; i++) {
                        Calendar k = (Calendar) c.clone(); k.set(Calendar.DAY_OF_MONTH, 1); k.set(Calendar.MONTH, Integer.parseInt(t[1].substring(0, 2)) - 1);
                        k = enDia(k, Integer.parseInt(t[1].substring(3)));
                        if (k.getTimeInMillis() > despues) return k.getTimeInMillis();
                        c.set(Calendar.DAY_OF_MONTH, 1); c.add(Calendar.YEAR, 1);
                    }
                    return -1;
                }
                default: return -1;
            }
        } catch (RuntimeException e) { return -1; }
    }

    private static Calendar cal(long t, TimeZone tz) { Calendar c = Calendar.getInstance(tz, new Locale("es", "CO")); c.setTimeInMillis(t); return c; }
    private static Calendar a(Calendar c, int h, int m) { c.set(Calendar.HOUR_OF_DAY, h); c.set(Calendar.MINUTE, m); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0); return c; }
    /** El día `d` del mes de `c`; si ese mes no lo tiene, el último. */
    private static Calendar enDia(Calendar c, int d) { Calendar k = (Calendar) c.clone(); k.set(Calendar.DAY_OF_MONTH, 1); k.set(Calendar.DAY_OF_MONTH, Math.min(d, k.getActualMaximum(Calendar.DAY_OF_MONTH))); return k; }
    private static long dias(int n, Calendar b, long despues) {
        if (n < 1) return -1;
        Calendar c = (Calendar) b.clone();
        long faltan = despues - c.getTimeInMillis();
        if (faltan >= 0) { c.add(Calendar.DAY_OF_MONTH, (int) (faltan / 86400000L / n) * n); while (c.getTimeInMillis() <= despues) c.add(Calendar.DAY_OF_MONTH, n); }
        return c.getTimeInMillis();
    }

    /** La primera vez: `dia` es el día que hayan dicho aparte («cada 15 días, desde el viernes»), o "". */
    static long primera(String r, String dia, int hora, int minuto, long ahora, TimeZone tz) {
        if (r.startsWith("min:")) {
            long paso = Integer.parseInt(r.substring(4)) * 60000L;
            return hora < 0 ? ahora + paso : Recordatorios.cuando(dia, hora, minuto, ahora, tz);
        }
        boolean cuenta = r.startsWith("dias:");
        if (cuenta || (r.equals("dia") && !dia.isEmpty())) return Recordatorios.cuando(dia, hora, minuto, ahora, tz);
        Calendar c = a(cal(ahora, tz), hora, minuto);
        if (r.startsWith("meses:")) c.set(Calendar.DAY_OF_MONTH, 1);
        return proxima(r, c.getTimeInMillis(), ahora, tz);
    }

    // ── Cerrar una vez, y pasar a la siguiente ──────────────────────────────────
    private static void limpia(Recordatorios.R r) { r.sigue = 0; r.veces = 0; r.previoDado = false; }

    /** Los que tocan con segundos de diferencia suenan juntos. */
    static final long JUNTO = 15000;

    /** «En 10 minutos». Si ya se había pasado a la próxima, se aplaza la que quedó sin respuesta; una ya contestada no revive. */
    static void posponer(Recordatorios.R r, int minutos, long ahora) {
        if (!r.repite.isEmpty() && r.cuando > ahora + JUNTO) { if (r.pendiente <= 0) return; r.cuando = r.pendiente; r.pendiente = 0; }
        r.sigue = ahora + Math.max(1, minutos) * 60000L; r.veces = 0;
    }

    /**
     * «Listo», «ya lo pagué»: cierra la vez que toca y deja el recordatorio en la próxima. Si lo dicen antes de tiempo, cierra
     * la que viene solo si ya está cerca; si la acababan de cerrar, no se salta un mes. Devuelve «hecho» o «ya».
     */
    static String cerrar(Recordatorios.R r, long ahora, TimeZone tz) {
        String como = "hecho";
        if (r.cuando <= ahora + JUNTO) { r.hecho = r.cuando; r.pendiente = 0; r.cuando = proxima(r.repite, r.cuando, Math.max(ahora, r.cuando), tz); }
        else if (r.pendiente > 0) { r.hecho = r.pendiente; r.pendiente = 0; }
        else {
            long luego = proxima(r.repite, r.cuando, r.cuando, tz);
            // Falta menos de media vuelta: lo hizo antes de la fecha. Si falta más, esa vez ya estaba cerrada. Lo de cada día se
            // cierra solo el mismo día: «ya me la tomé», dicho por la noche, no calla la pastilla de mañana
            if (r.cuando - ahora < (luego - r.cuando) / 2 && (luego - r.cuando > 4 * 86400000L || mismoDia(ahora, r.cuando, tz))) { r.hecho = r.cuando; r.cuando = luego; }
            else como = r.hecho > 0 ? "ya" : "hecho";
        }
        limpia(r);
        return como;
    }

    private static boolean mismoDia(long a, long b, TimeZone tz) { Calendar x = cal(a, tz), y = cal(b, tz); return x.get(Calendar.YEAR) == y.get(Calendar.YEAR) && x.get(Calendar.DAY_OF_YEAR) == y.get(Calendar.DAY_OF_YEAR); }

    /** Sonó las veces que tocaba y nadie contestó: queda pendiente y se pasa a la próxima, para que esa también suene. */
    static void vencer(Recordatorios.R r, long ahora, TimeZone tz) {
        if (r.cuando <= ahora) { r.pendiente = r.cuando; r.cuando = proxima(r.repite, r.cuando, ahora, tz); }
        limpia(r);
    }

    /** El teléfono estuvo apagado varias vueltas: solo se dice la última que se pasó. La que ya sonó y nadie contestó queda pendiente. */
    static void alDia(Recordatorios.R r, long ahora, TimeZone tz) {
        for (int i = 0; i < 5000; i++) { long n = proxima(r.repite, r.cuando, r.cuando, tz); if (n < 0 || n > ahora) return; if (r.veces > 0 || r.sigue > 0) r.pendiente = r.cuando; r.cuando = n; limpia(r); }
    }

    // ── Decirlo ─────────────────────────────────────────────────────────────────
    private static String juntos(List<String> l) {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < l.size(); i++) b.append(i == 0 ? "" : i == l.size() - 1 ? " y " : ", ").append(l.get(i));
        return b.toString();
    }

    /** «cada mes, el 24», «todos los lunes y jueves», «cada año, el 12 de marzo», «cada 8 horas». */
    static String dicho(String r) {
        if (r == null || r.isEmpty()) return "";
        String[] t = r.split(":");
        switch (t[0]) {
            case "dia": return "todos los días";
            case "dias": { int n = Integer.parseInt(t[1]); return n == 7 ? "cada semana" : n == 14 ? "cada 15 días" : n % 7 == 0 ? "cada " + n / 7 + " semanas" : "cada " + n + " días"; }
            case "min": { int n = Integer.parseInt(t[1]); return n == 30 ? "cada media hora" : n == 60 ? "cada hora" : "cada " + Ordenes.duracionDicha(n * 60); }
            case "semana": {
                if (t[1].equals("lunes,martes,miercoles,jueves,viernes")) return "de lunes a viernes";
                if (t[1].equals("lunes,martes,miercoles,jueves,viernes,sabado")) return "de lunes a sábado";
                if (t[1].equals("sabado,domingo")) return "los fines de semana";
                List<String> d = new ArrayList<>();
                for (String s : t[1].split(",")) { String q = SEMANA_DICHA[diaSemana(s) - 1]; d.add(q.endsWith("s") ? q : q + "s"); }
                return "todos los " + juntos(d);
            }
            case "mes": { List<String> d = new ArrayList<>(); for (String s : t[1].split(",")) d.add(ordinal(s)); return "cada mes, " + (t[1].equals("31") ? "el último día" : "el " + juntos(d).replace(" y ", " y el ")); }
            case "meses": { int n = Integer.parseInt(t[1]); return (n == 12 ? "cada año" : n == 24 ? "cada 2 años" : "cada " + n + " meses") + ", " + (t[2].equals("31") ? "el último día" : "el " + ordinal(t[2])); }
            case "mesdia": return "cada mes, el " + (t[1].equals("-1") ? "último" : new String[] { "primer", "segundo", "tercer", "cuarto" }[Integer.parseInt(t[1]) - 1]) + " " + SEMANA_DICHA[diaSemana(t[2]) - 1];
            case "anio": return "cada año, el " + ordinal(String.valueOf(Integer.parseInt(t[1].substring(3)))) + " de " + MESES[Integer.parseInt(t[1].substring(0, 2)) - 1];
            default: return "";
        }
    }
    /** Solo el ritmo, con mayúscula: «Cada mes», «Cada semana», «Cada 8 horas», «De lunes a viernes». */
    static String cadaCuanto(String r) {
        if (r == null || r.isEmpty()) return "";
        if (r.startsWith("?")) return "Siempre";
        String d = r.matches("mes:.*|mesdia:.*") ? "cada mes" : r.startsWith("anio") ? "cada año" : r.matches("semana:(?:[a-z]+|\\?)") ? "cada semana" : dicho(r.replace("?", "1")).split(",")[0];
        return d.isEmpty() ? "" : d.substring(0, 1).toUpperCase() + d.substring(1);
    }

    /**
     * Las piezas del renglón de la lámina 10: [Cada mes] el [24]. Cada una { "p", texto } si se puede tocar, o { "t", texto }.
     * Lo que falta por decir va como { "f", «¿qué día?» }.
     */
    static List<String[]> piezas(String r) {
        List<String[]> l = new ArrayList<>();
        if (r == null || r.isEmpty()) return l;
        if (falta(r)) { l.add(new String[] { "p", cadaCuanto(r) }); l.add(new String[] { "f", r.startsWith("?") ? "¿cada cuánto?" : "¿qué día?" }); return l; }
        String[] t = r.split(":");
        l.add(new String[] { "p", cadaCuanto(r) });
        String que = "";
        if (t[0].equals("mes")) que = t[1].equals("31") ? "último día" : dicho(r).substring("cada mes, el ".length());
        else if (t[0].equals("meses")) que = dicho(r).substring(dicho(r).indexOf(", el ") + 5);
        else if (t[0].equals("mesdia") || t[0].equals("anio")) que = dicho(r).substring(dicho(r).indexOf(", el ") + 5);
        else if (t[0].equals("semana") && !t[1].contains(",")) { l.add(new String[] { "t", "el" }); l.add(new String[] { "p", SEMANA_DICHA[diaSemana(t[1]) - 1] }); return l; }
        if (!que.isEmpty()) { l.add(new String[] { "t", "el" }); l.add(new String[] { "p", que }); }
        return l;
    }

    private static String ordinal(String d) { return d.equals("1") ? "primero" : d; }

    /** Lo que conviene avisar una vez: qué pasa en los meses que no tienen ese día. "" si no hace falta. */
    static String nota(String r) {
        Matcher x = Pattern.compile("^(?:mes:(?:\\d+,)*|meses:\\d+:)(29|30)$").matcher(r == null ? "" : r);
        if (!x.matches()) return "";
        return x.group(1).equals("30") || x.group(1).equals("29") ? "Si el mes no tiene " + x.group(1) + ", te aviso el último día." : "";
    }
}
