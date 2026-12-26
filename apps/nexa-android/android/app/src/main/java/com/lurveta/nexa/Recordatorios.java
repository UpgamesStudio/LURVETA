package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Recordatorios y citas dichos en una frase: «mañana a las 3 tengo que entregar una tarea, recuérdamelo»,
 * «recuérdame en una hora que saque la ropa», «el viernes tengo cita con el odontólogo a las 10», «¿qué tengo mañana?»,
 * «borra lo de la tarea». Java puro, sin Android: pruebas/RecordatoriosPrueba.java.
 *
 * Aquí se entiende la frase, se calcula la fecha con el reloj que le pasen y se arma lo que Nexa dice. Guardar, programar
 * la alarma y sonar es de RecordatoriosNexa. La acción que sale es la misma del contrato con el servidor
 * (`recordatorio`, `agenda`, `recordatorio_quitar`), para que una frase rara entendida por el plan haga lo mismo.
 */
final class Recordatorios {
    private Recordatorios() {}

    /** Un recordatorio guardado. `cuando` es la hora de la cosa; una cita avisa además `antes` minutos antes. */
    static final class R {
        String id = "", texto = "";
        long cuando;
        boolean cita;
        int antes;               // minutos del aviso previo (solo citas); 0 = sin aviso previo
        boolean previoDado;      // el aviso previo ya sonó
        int veces;               // cuántas veces ha sonado a su hora sin que respondan
        long sigue;              // la próxima vez que suena, si se pospuso o se repite; 0 = a su hora
        long evento;             // id del evento en el calendario del teléfono, si se guardó ahí; 0 = no
        String pasos = "";       // 0.6.7: una acción programada (los pasos de Nexa); vacío = un recordatorio de siempre
        String repite = "";      // 0.7: cada cuánto (Repite); vacío = una sola vez
        long pendiente;          // la última vez que sonó sin que dijeran «listo» o «ya lo pagué»; 0 = nada pendiente
        long hecho;              // la última vez que la cerraron; 0 = ninguna
        boolean pago;            // es algo que se paga

        /** La próxima vez que este recordatorio debe sonar. */
        long proximo() {
            // Lo que se repite: insistir en uno, o aplazarlo, no tapa ni corre el siguiente, que suena a su hora
            if (sigue > 0) { long n = repite.isEmpty() ? -1 : Repite.proxima(repite, cuando, cuando, TimeZone.getDefault()); return n > 0 ? Math.min(sigue, n) : sigue; }
            if (cita && antes > 0 && !previoDado) return cuando - antes * 60000L;
            return cuando;
        }
    }

    static final int REPITE_MIN = 5, LUEGO_MIN = 10, VECES = 3;
    /** `sigue` de uno que ya sonó las veces que tocaban sin respuesta: no vuelve a sonar solo, pero sigue ahí por si dicen «en 10 minutos». */
    static final long NUNCA = Long.MAX_VALUE;

    /** Acaba de sonar a su hora: sin respuesta se repite a los 5 minutos; a la tercera se deja de insistir (queda la notificación). */
    static void sono(R r, long ahora, TimeZone tz) {
        r.previoDado = true;
        r.veces++;
        if (r.veces >= VECES && !r.repite.isEmpty()) Repite.vencer(r, ahora, tz);     // y la próxima vez también suena
        else r.sigue = r.veces >= VECES ? NUNCA : ahora + REPITE_MIN * 60000L;
    }

    // ── Entender la frase ───────────────────────────────────────────────────────
    private static final String N = "(?:\\d{1,2}|un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieciseis|diecisiete|dieciocho|diecinueve|veinte|veinti[a-z]+"
        + "|(?:treinta|cuarenta|cincuenta)(?: y (?:un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve))?)";
    private static final String DIA_SEMANA = "lunes|martes|miercoles|jueves|viernes|sabado|domingo";
    private static final String MES = "enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre";
    private static final String PARTE = "manana|tarde|noche|madrugada";

    // «a las 3», «a las 3:30 pm», «a las tres y media de la tarde», «a la una», «al mediodía», «a las 8 menos cuarto»
    private static final Pattern HORA = Pattern.compile("(?<![a-z0-9])(?:(?:como |tipo |para |pa |desde )?(?:a |para |pa )?(?:las|la) (?<h>" + N + ")(?:(?::| y | con )(?<m>" + N + "|media|cuarto)| menos (?<menos>" + N + "|cuarto))?"
        + "|(?:al|a|a el|para el) (?<fijo>mediodia|medianoche))(?: en punto)?"
        + "(?: ?(?<ampm>a\\.? ?m\\.?|p\\.? ?m\\.?)(?![a-z])| (?:de|en|por) la (?<parte>" + PARTE + ")| del? (?<dia>dia|mediodia))?");
    // Una hora suelta, como respuesta a «¿a qué hora?»: «3», «tres y media», «3 de la tarde», «15:30»
    private static final Pattern HORA_SUELTA = Pattern.compile("^(?:como |tipo |a )?(?:(?:las|la) )?(?<h>" + N + ")(?:(?::| y | con )(?<m>" + N + "|media|cuarto)| menos (?<menos>" + N + "|cuarto))?(?: en punto)?"
        + "(?: ?(?<ampm>a\\.? ?m\\.?|p\\.? ?m\\.?)| (?:de|en|por) la (?<parte>" + PARTE + ")| del? (?<dia>dia|mediodia))?$");
    private static final Pattern PARTE_SOLA = Pattern.compile("(?<![a-z])(?:(?<hoy>esta|hoy en la|hoy por la)|por la|en la|de la) (?<p>" + PARTE + ")(?![a-z])");
    private static final Pattern DIA = Pattern.compile("(?<![a-z])(?:(?:para |pa )?(?<rel>hoy|pasado manana|manana)(?![a-z])"
        + "|(?:para |pa )?(?:el |este |el proximo |el otro |proximo )?(?<sem>" + DIA_SEMANA + ")(?: que viene| proximo| entrante)?(?![a-z])"
        + "|(?:para |pa )?el (?:dia )?(?<num>\\d{1,2})(?: de (?<mes>" + MES + "))?(?![a-z0-9:])"
        + "|(?:en|dentro de) (?<dias>" + N + ") dias?(?![a-z])"
        + "|(?:en|dentro de) (?<sems>una|un|" + N + ") semanas?(?![a-z]))");
    private static final Pattern EN = Pattern.compile("(?<![a-z])(?:en|dentro de|de aqui a|al cabo de) ((?:(?:una? )?media hor(?:a|ita)|(?:un )?cuarto de hora|tres cuartos de hora|(?:" + N + " )?(?:segundos?|minutos?|minuticos?|minutitos?|mins?|horas?|horitas?)(?: (?:y |con )?(?:media|medio|cuarto|" + N + " (?:segundos?|minutos?|mins?)))?))(?![a-z])");

    private static final String PIDE = "recuerda melo|recuerda me|acuerda me|acuerdamelo|acordame|acordamelo|me acuerdas|me lo acuerdas|que me acuerdes?|acuerdate de (?:decirme|recordarme|avisarme)|(?:que )?no se me (?:vaya a )?(?:pase|pasar|olvidar)|no me dejes pasar|recuerdamelo|recuerdemelo|recuerdame|recuerdeme|recordame|recordarme|me (?:lo )?recuerdas|me (?:lo )?recuerde|que me (?:lo )?recuerdes?|me haces? acordar|hazme acordar|haceme acordar|acuerdame|acuerdeme"
        + "|no me dejes olvidar(?:lo)?|que no se me olvide|no se me puede olvidar|para que no se me olvide"
        + "|(?:pon|ponme|crea|creame|programa|programame|guarda|guardame|agrega|agregame|hazme|deja|dejame)(?: un| el| otro)? recordatorio(?: (?:de|para|que diga))?"
        + "|(?:anota|anotame|apunta|apuntame|agenda|agendame)(?: que| una?| la| el| mi)?"
        + "|(?:programa|programame|pon|ponme|crea|creame|guarda|guardame)(?: una| la| mi)? cita";
    private static final String AVISA = "avisa me|avisamelo|avisame|aviseme|me avisas|me avise|que me avises?|me das aviso";
    private static final String CITA = "cita|citas|reunion|junta|entrevista|consulta|turno|control";

    /** Lo que se entendió de una frase de recordatorio: lo que falte queda sin poner (hora -1, día ""). */
    static final class Pedido {
        String texto = "", dia = "";
        int hora = -1, minuto = 0, enSegundos = -1;
        boolean duda, cita;
        String parte = "";       // «por la tarde» sin hora: ayuda a no preguntar de más
        String repite = "";      // 0.7: cada cuánto (Repite); con «?», lo que falta por saber
        boolean pago;            // habló de pagar
        boolean conTiempo() { return hora >= 0 || enSegundos > 0 || !dia.isEmpty(); }
    }

    private static int num(String t) { return Ordenes.numero(t); }

    // Aplica una hora encontrada al pedido. Devuelve false si no es una hora válida.
    private static boolean hora(Matcher x, Pedido p, boolean conFijo) {
        String fijo = conFijo ? x.group("fijo") : null;
        int h, mi = 0;
        if (fijo != null) h = fijo.equals("mediodia") ? 12 : 0;
        else {
            h = num(x.group("h"));
            if (x.group("m") != null) mi = x.group("m").equals("media") ? 30 : x.group("m").equals("cuarto") ? 15 : num(x.group("m"));
            if (x.group("menos") != null) { int menos = x.group("menos").equals("cuarto") ? 15 : num(x.group("menos")); if (menos < 1 || menos > 59) return false; mi = 60 - menos; h -= 1; }
        }
        if (h < 0 || h > 23 || mi < 0 || mi > 59) return false;
        String ampm = x.group("ampm") == null ? "" : x.group("ampm").replaceAll("[. ]", ""), parte = x.group("parte") == null ? "" : x.group("parte");
        if (x.group("dia") != null) parte = x.group("dia").equals("mediodia") ? "tarde" : "manana";
        boolean tarde = ampm.equals("pm") || parte.equals("tarde") || parte.equals("noche"), manana = ampm.equals("am") || parte.equals("manana") || parte.equals("madrugada");
        boolean doce = fijo == null && h >= 1 && h <= 12;
        if (parte.equals("noche") && h == 12) h = 0;
        else if (tarde && h < 12) h += 12;
        else if (manana && h == 12) h = 0;
        p.hora = h; p.minuto = mi;
        p.duda = doce && !tarde && !manana;
        return true;
    }

    private static void tapar(boolean[] fuera, int a, int b) { for (int i = a; i < b && i < fuera.length; i++) fuera[i] = true; }

    // Saca de la frase la hora, el día y el «en una hora». Marca en `fuera` lo que ya se usó.
    private static void tiempos(String l, Pedido p, boolean[] fuera, long ahora, TimeZone tz) {
        Matcher x = HORA.matcher(l);
        while (x.find()) {
            if (p.hora >= 0) break;
            if (hora(x, p, true)) tapar(fuera, x.start(), x.end());
        }
        x = EN.matcher(l);
        if (p.hora < 0 && x.find()) {
            int s = Ordenes.duracion(x.group(1));
            if (s > 0) { p.enSegundos = s; tapar(fuera, x.start(), x.end()); }
        }
        // El día, en lo que quedó (así «a las 8 de la mañana» no se confunde con «mañana»)
        StringBuilder resto = new StringBuilder(l);
        for (int i = 0; i < fuera.length; i++) if (fuera[i]) resto.setCharAt(i, '#');
        x = PARTE_SOLA.matcher(resto);
        if (x.find()) {
            p.parte = x.group("p");
            if (x.group("hoy") != null) p.dia = "hoy";
            tapar(fuera, x.start(), x.end());
            for (int i = x.start(); i < x.end(); i++) resto.setCharAt(i, '#');
        }
        x = DIA.matcher(resto);
        if (p.dia.isEmpty() && x.find()) {
            String d = dia(x, ahora, tz);
            if (!d.isEmpty()) { p.dia = d; tapar(fuera, x.start(), x.end()); }
        }
        // «por la tarde» resuelve la duda de la hora
        if (p.duda && !p.parte.isEmpty()) {
            if ((p.parte.equals("tarde") || p.parte.equals("noche")) && p.hora < 12) p.hora += 12;
            if ((p.parte.equals("noche") && p.hora == 24)) p.hora = 0;
            p.duda = false;
        }
    }

    private static String dia(Matcher x, long ahora, TimeZone tz) {
        if (x.group("rel") != null) return x.group("rel").equals("pasado manana") ? "pasado" : x.group("rel");
        if (x.group("sem") != null) return x.group("sem");
        Calendar c = Calendar.getInstance(tz, new Locale("es", "CO"));
        c.setTimeInMillis(ahora);
        c.set(Calendar.HOUR_OF_DAY, 0); c.set(Calendar.MINUTE, 0); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0);
        if (x.group("dias") != null) { int n = num(x.group("dias")); if (n < 1 || n > 60) return ""; c.add(Calendar.DAY_OF_MONTH, n); return fecha(c); }
        if (x.group("sems") != null) { int n = x.group("sems").startsWith("un") ? 1 : num(x.group("sems")); if (n < 1 || n > 8) return ""; c.add(Calendar.DAY_OF_MONTH, 7 * n); return fecha(c); }
        int d = Integer.parseInt(x.group("num"));
        if (d < 1 || d > 31) return "";
        if (x.group("mes") != null) {
            int mes = mes(x.group("mes"));
            Calendar k = (Calendar) c.clone();
            k.set(Calendar.DAY_OF_MONTH, 1); k.set(Calendar.MONTH, mes);
            if (d > k.getActualMaximum(Calendar.DAY_OF_MONTH)) return "";
            k.set(Calendar.DAY_OF_MONTH, d);
            if (k.before(c)) k.add(Calendar.YEAR, 1);
            return fecha(k);
        }
        // «el 15»: el próximo día 15 (hoy cuenta)
        Calendar k = (Calendar) c.clone();
        for (int i = 0; i < 3; i++) {
            if (d <= k.getActualMaximum(Calendar.DAY_OF_MONTH)) { k.set(Calendar.DAY_OF_MONTH, d); if (!k.before(c)) return fecha(k); }
            k.set(Calendar.DAY_OF_MONTH, 1); k.add(Calendar.MONTH, 1);
        }
        return "";
    }

    private static int mes(String m) {
        String[] t = { "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre" };
        if (m.equals("setiembre")) return 8;
        for (int i = 0; i < t.length; i++) if (t[i].equals(m)) return i;
        return 0;
    }

    private static String fecha(Calendar c) {
        return String.format(Locale.ROOT, "%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH));
    }

    // Verbos frecuentes dichos como «que saque…», «que llame…»: se guardan en infinitivo, como se lee mejor
    private static final String[][] VERBOS = {
        { "saque", "sacar" }, { "levante", "levantar" }, { "acueste", "acostar" }, { "bañe", "bañar" }, { "conecte", "conectar" }, { "cargue", "cargar" }, { "renueve", "renovar" }, { "riegue", "regar" }, { "llame", "llamar" }, { "compre", "comprar" }, { "pague", "pagar" }, { "tome", "tomar" }, { "vaya", "ir" }, { "haga", "hacer" }, { "lleve", "llevar" },
        { "recoja", "recoger" }, { "envie", "enviar" }, { "mande", "mandar" }, { "apague", "apagar" }, { "revise", "revisar" }, { "traiga", "traer" }, { "busque", "buscar" }, { "salga", "salir" },
        { "escriba", "escribir" }, { "entregue", "entregar" }, { "estudie", "estudiar" }, { "lave", "lavar" }, { "cocine", "cocinar" }, { "prenda", "prender" }, { "cierre", "cerrar" }, { "abra", "abrir" },
        { "riegue", "regar" }, { "saques", "sacar" }, { "llames", "llamar" }, { "compres", "comprar" }, { "pagues", "pagar" }, { "tomes", "tomar" }, { "vayas", "ir" }, { "hagas", "hacer" },
        { "baje", "bajar" }, { "suba", "subir" }, { "pida", "pedir" }, { "devuelva", "devolver" }, { "limpie", "limpiar" }, { "descanse", "descansar" }, { "coma", "comer" }, { "almuerce", "almorzar" },
    };

    private static final String BORDE = "que|de que|de|del|para|pa|y|e|es|son|sera|hay|tengo que|tengo|debo|hay que|toca|me toca|necesito|voy a|vamos a|lo de|sobre|acerca de|es que|pues|oye|mira|por favor|porfa|el|la|a|,";

    // Lo que hay que recordar: la frase original sin lo ya usado (la hora, el día, el «recuérdame»), limpia por los bordes
    private static String texto(String l, String original, boolean[] fuera) {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < original.length() && i < fuera.length; i++) b.append(fuera[i] ? ' ' : original.charAt(i));
        String t = b.toString().replaceAll("[,;:.]+", " ").replaceAll("\\s+", " ").trim();
        String antes;
        do {
            antes = t;
            String ll = Parecido.llano(t);
            Matcher x = Pattern.compile("^(?:" + BORDE + ")(?: |$)").matcher(ll);
            if (x.find() && !ll.matches("^(?:el|la|a) .*") ) t = t.substring(Math.min(t.length(), x.end())).trim();
            ll = Parecido.llano(t);
            x = Pattern.compile("(?:^| )(?:que|de|para|pa|y|e|a|el|la|por favor|porfa|pues)$").matcher(ll);
            if (x.find()) t = t.substring(0, x.start()).trim();
        } while (!t.equals(antes));
        // «saque la ropa» → «sacar la ropa»
        String ll = Parecido.llano(t);
        for (String[] v : VERBOS) {
            if (ll.equals(v[0]) || ll.startsWith(v[0] + " ")) { t = v[1] + t.substring(v[0].length()); break; }
            if (v[0].equals("pague") && ll.matches("pago (?!de\\b|del\\b).+")) { t = "pagar" + t.substring(4); break; }
            if (ll.startsWith("me " + v[0] + " ")) { t = v[1] + "me" + t.substring(3 + v[0].length()); break; }
        }
        return t.length() > 200 ? t.substring(0, 200).trim() : t;
    }

    /**
     * ¿La frase entera pide guardar un recordatorio o una cita? Devuelve lo entendido, o null si no lo es.
     * `l` es la frase sin tildes ni mayúsculas y `original` la misma con ellas (mismo largo).
     */
    static Pedido pedido(String l, String original, long ahora, TimeZone tz) {
        if (l == null || original == null || l.length() != original.length()) return null;
        // Lo que tiene su propia orden: alarmas, temporizadores y mensajes para otra persona
        if (l.matches(".*\\b(?:alarma|temporizador|cronometro|timer|despiertame|levantame)\\b.*")) return null;
        if (l.matches("^(?:envia|enviale|manda|mandale|dile|digale|escribele|escribe|avisale|respondele|responde|contestale|pregunta|preguntale)\\b.*")) return null;
        if (l.matches("^(?:cancela|cancelar|borra|borrar|quita|quitar|elimina|eliminar|que|cuales|cuando|a que hora|donde|quien)\\b.*") && !l.matches("^que (?:no se me|me (?:lo )?(?:recuerd|avis|acuerd))[a-z]*\\b.*")) return null;
        boolean[] fuera = new boolean[l.length()];
        boolean pide = false, avisa = false;
        Matcher x = Pattern.compile("(?<![a-z])(?:" + PIDE + ")(?![a-z])").matcher(l);
        while (x.find()) { pide = true; tapar(fuera, x.start(), x.end()); }
        x = Pattern.compile("(?<![a-z])(?:" + AVISA + ")(?![a-z])").matcher(l);
        while (x.find()) { avisa = true; tapar(fuera, x.start(), x.end()); }
        boolean tengo = l.matches("(?:.* )?(?:tengo que|tengo (?:una? |la |mi |el )?(?:" + CITA + "|clase|examen|parcial|vuelo|partido|ensayo|almuerzo|cena|visita)|debo|me toca|hay que) .*");
        if (!pide && !avisa && !tengo) return null;
        Pedido p = new Pedido();
        Repite.leer(l, p, fuera);
        tiempos(l, p, fuera, ahora, tz);
        // «avísame…» y «tengo que…» solo son recordatorios si traen cuándo; «recuérdame…» lo es siempre
        if (!pide && !p.conTiempo() && p.repite.isEmpty()) return null;
        p.texto = texto(l, original, fuera);
        p.pago = l.matches(".*\\b(?:pag(?:o|os|ar|arle|arles|arlo|arla|ue|a)|cobran?|cobro|vence|cuota|factura|recibo|arriendo|mensualidad|suscripcion)\\b.*");
        // «este pago», «pagar eso»: así no se sabe qué es cuando suene; se pregunta
        if (!p.repite.isEmpty() && Parecido.llano(p.texto).matches(VAGO)) p.texto = "";
        // «El 24 me toca lo de Railway, acuérdame siempre»: una cuenta de cada mes se paga, aunque no digan «pagar» (lámina 10).
        // Solo con lo que de verdad es una cuenta: «lo de la abuela» se queda como lo dijeron
        if (p.repite.matches("(?:mes|anio).*") && CUENTA.matcher(Parecido.llano(p.texto)).matches()) { p.pago = true; p.texto = "pagar " + (l.contains(" del " + Parecido.llano(p.texto)) ? "el " : "") + p.texto; }
        // «recuérdame en una hora», sin nada que recordar: eso es el aviso por tiempo de siempre
        if (p.texto.isEmpty() && p.enSegundos > 0) return null;
        if (p.texto.isEmpty() && !pide && p.repite.isEmpty()) return null;
        p.cita = Parecido.llano(p.texto).matches(".*\\b(?:" + CITA + ")\\b.*");
        return p;
    }

    private static final Pattern CUENTA = Pattern.compile("(?:(?:el|la|los|las|mi|mis) )?(?:railway|netflix|spotify|youtube premium|disney(?: plus)?|hbo(?: max)?|prime video|amazon prime|paramount(?: plus)?|crunchyroll|icloud|google one|canva|chat ?gpt|vercel|hosting|dominio|servidor"
        + "|internet|wifi|luz|energia|agua|acueducto|gas|cable|parabolica|direc ?tv|directv|movistar|tigo|wom|etb|epm|enel|codensa|vanti|plan (?:del celular|de datos|del telefono)"
        + "|arriendo|alquiler|renta|hipoteca|administracion|tarjeta(?: de credito)?|credito|prestamo|cuota|seguro|soat|icetex|mensualidad|matricula|gimnasio|gym|predial|recibos?|servicios|facturas?|suscripcion)"
        + "(?: (?:de|del) .{1,40})?");
    private static final String VAGO = "(?:(?:pagar|pago|hacer|tomar|lo de|hacer el) )?(?:(?:este|ese|esta|esa|el|la|un|una|mi|estos|esos) )?(?:pago|pagos|cuenta|eso|esto|cosa|pagar|vaina|tarea esta)";

    /** 0.6.7: el tiempo dicho en la frase y, en resto[0], la frase sin él (para programar una acción a esa hora). */
    static Pedido soloTiempo(String l, String original, long ahora, TimeZone tz, String[] resto) {
        if (l == null || original == null || l.length() != original.length()) return null;
        Pedido p = new Pedido();
        boolean[] fuera = new boolean[l.length()];
        tiempos(l, p, fuera, ahora, tz);
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < original.length(); i++) b.append(fuera[i] ? ' ' : original.charAt(i));
        if (resto != null && resto.length > 0) resto[0] = b.toString().replaceAll("\\s+", " ").trim();
        return p;
    }

    /** La respuesta a «¿cuándo?» o «¿a qué hora?»: completa el pedido. false si la respuesta no trae un tiempo. */
    static boolean completar(Pedido p, String respuesta, long ahora, TimeZone tz) {
        String l = Parecido.llano(respuesta == null ? "" : respuesta).replaceAll("[¿?¡!,.]+$", "").trim();
        if (l.isEmpty()) return false;
        Pedido q = new Pedido();
        tiempos(l, q, new boolean[l.length()], ahora, tz);
        if (q.hora < 0 && q.enSegundos < 0) {
            Matcher x = HORA_SUELTA.matcher(l.replaceAll("^(?:hoy|manana|pasado manana) ", "").replaceAll("^(?:a|como a|tipo) ", ""));
            if (x.matches()) hora(x, q, false);
        }
        if (!q.conTiempo() && q.parte.isEmpty()) return false;
        if (q.hora >= 0) { p.hora = q.hora; p.minuto = q.minuto; p.duda = q.duda; p.enSegundos = -1; }
        else if (q.enSegundos > 0) { p.enSegundos = q.enSegundos; p.hora = -1; }
        if (!q.dia.isEmpty()) p.dia = q.dia;
        if (!q.parte.isEmpty()) p.parte = q.parte;
        // «por la mañana» o «por la tarde», dicho ahora o antes, resuelve la duda de la hora
        if (p.hora >= 0 && p.duda && !p.parte.isEmpty()) { if ((p.parte.equals("tarde") || p.parte.equals("noche")) && p.hora < 12) p.hora += 12; p.duda = false; }
        return true;
    }

    /** La respuesta a «¿de la mañana o de la noche?». -1 si no lo dice. */
    static int mananaOTarde(String respuesta, int hora) {
        String l = Parecido.llano(respuesta == null ? "" : respuesta);
        int h = hora % 12;
        if (l.matches(".*\\b(?:tarde|noche|pm|p m)\\b.*")) return l.matches(".*\\bnoche\\b.*") && h == 0 ? 0 : h + 12;
        if (l.matches(".*\\b(?:manana|madrugada|am|a m|dia|temprano)\\b.*")) return h;
        return -1;
    }

    /** El paso para ManosNexa, con los nombres del contrato del servidor. */
    static String paso(Pedido p) {
        StringBuilder b = new StringBuilder("{\"tipo\":\"recordatorio\",\"texto\":\"").append(p.texto.replace("\\", "\\\\").replace("\"", "\\\"")).append('"');
        if (p.enSegundos > 0) b.append(",\"en_segundos\":").append(p.enSegundos);
        else {
            if (!p.dia.isEmpty()) b.append(",\"dia\":\"").append(p.dia).append('"');
            if (p.hora >= 0) b.append(",\"hora\":").append(p.hora).append(",\"minuto\":").append(p.minuto);
            if (p.duda) b.append(",\"duda\":true");
            if (!p.parte.isEmpty() && p.hora < 0) b.append(",\"parte\":\"").append(p.parte).append('"');
        }
        if (p.cita) b.append(",\"cita\":true");
        if (!p.repite.isEmpty()) b.append(",\"repite\":\"").append(p.repite).append('"');
        if (p.pago && !p.repite.isEmpty()) b.append(",\"pago\":true");
        return b.append('}').toString();
    }

    private static final Pattern AGENDA = Pattern.compile("^(?:dime |a ver |oye |leeme |lee |muestrame |cuentame )?(?:(?:que|cuales?)(?: cosas| recordatorios| citas| pendientes| tareas| mas)? (?:tengo|hay|me toca|tengo que hacer)|tengo (?:algo|alguna cosa|algun pendiente|citas?|recordatorios?|pendientes)|(?:mis|los) (?:recordatorios|pendientes|citas)|(?:mi|la) agenda|que (?:hay|tengo) en (?:mi|la) agenda)"
        + "(?: (?:pendiente|pendientes|anotado|agendado|programado|que hacer|de recordatorios?|de citas?|de pendientes))?(?: (?:para|pa|de))?(?: (?<cuando>.+))?$");
    private static final Pattern QUITAR = Pattern.compile("^(?:cancela|cancelar|cancelame|borra|borrar|borrame|quita|quitar|quitame|elimina|eliminar|eliminame|anula|anulame)(?: (?:el|la|mi|ese|esa|aquel|aquella))?"
        + "(?: (?<que>recordatorio|aviso|cita|pendiente|reunion)(?: (?:de|del|de la|para|sobre|con))?| lo (?:de|del|de la))(?: (?<texto>.+))?$");

    /** «Deshacer», justo después de guardar o borrar uno. */
    static String deshacer(String l) {
        return l.matches("(?:deshacer|deshaz|deshazlo|deshace eso|deshaz eso|deshaga|no era ese|no era eso|restauralo|devuelvelo|recuperalo)(?: por favor)?") ? "{\"tipo\":\"recordatorio_deshacer\"}" : null;
    }

    /** «¿Qué tengo mañana?», «mis recordatorios», «¿qué tengo pendiente?»: el paso `agenda`, o null. */
    static String agenda(String l, long ahora, TimeZone tz) {
        Matcher x = AGENDA.matcher(l);
        if (!x.matches()) return null;
        String cuando = x.group("cuando");
        boolean clave = l.matches(".*\\b(?:pendientes?|recordatorios?|citas?|agenda|agendado|anotado|programado|que hacer)\\b.*");
        if (cuando == null) return clave ? "{\"tipo\":\"agenda\"}" : null;       // «¿qué tengo?» a secas es de la pantalla
        Matcher d = DIA.matcher(cuando);
        if (!d.matches()) return null;
        String dia = dia(d, ahora, tz);
        return dia.isEmpty() ? null : "{\"tipo\":\"agenda\",\"dia\":\"" + dia + "\"}";
    }

    /** «Borra el recordatorio de la tarea», «cancela lo de la tarea»: el paso `recordatorio_quitar`, o null. */
    static String quitar(String l, String original) {
        Matcher x = QUITAR.matcher(l);
        if (!x.matches()) return null;
        String t = x.group("texto") == null ? "" : original.substring(x.start("texto"), x.end("texto")).trim();
        if (t.isEmpty() && x.group("que") == null) return null;
        // «quita lo de la música» o «cancela la cita» a secas no se adivinan aquí si no dicen de qué… salvo que nombren el recordatorio
        if (x.group("que") == null && Parecido.llano(t).matches("(?:la |el )?(?:musica|cancion|alarma|temporizador|emergencia|llamada|linterna|pantalla|volumen|brillo|wifi|bluetooth|video)\\b.*")) return null;
        return "{\"tipo\":\"recordatorio_quitar\",\"texto\":\"" + t.replace("\\", "\\\\").replace("\"", "\\\"") + "\"}";
    }

    // ── La fecha ────────────────────────────────────────────────────────────────
    /**
     * Cuándo es, en milisegundos: `dia` como en el contrato (hoy, manana, pasado, lunes…domingo, AAAA-MM-DD o ""),
     * `hora` 0-23 y `minuto`. Sin día: hoy si esa hora no ha pasado; si ya pasó, mañana. -1 si la fecha no vale.
     */
    static long cuando(String dia, int hora, int minuto, long ahora, TimeZone tz) {
        if (hora < 0 || hora > 23 || minuto < 0 || minuto > 59) return -1;
        Calendar c = Calendar.getInstance(tz, new Locale("es", "CO"));
        c.setTimeInMillis(ahora);
        c.set(Calendar.HOUR_OF_DAY, hora); c.set(Calendar.MINUTE, minuto); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0);
        String d = dia == null ? "" : dia;
        if (d.isEmpty()) { if (c.getTimeInMillis() <= ahora) c.add(Calendar.DAY_OF_MONTH, 1); }
        else if (d.equals("hoy")) { /* tal cual */ }
        else if (d.equals("manana")) c.add(Calendar.DAY_OF_MONTH, 1);
        else if (d.equals("pasado")) c.add(Calendar.DAY_OF_MONTH, 2);
        else if (d.matches(DIA_SEMANA)) {
            int quiere = java.util.Arrays.asList("domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado").indexOf(d) + 1;
            int faltan = (quiere - c.get(Calendar.DAY_OF_WEEK) + 7) % 7;
            if (faltan == 0 && c.getTimeInMillis() <= ahora) faltan = 7;
            c.add(Calendar.DAY_OF_MONTH, faltan);
        } else if (d.matches("\\d{4}-\\d{2}-\\d{2}")) {
            int a = Integer.parseInt(d.substring(0, 4)), m = Integer.parseInt(d.substring(5, 7)), dd = Integer.parseInt(d.substring(8));
            if (m < 1 || m > 12 || dd < 1 || dd > 31) return -1;
            c.set(Calendar.DAY_OF_MONTH, 1); c.set(Calendar.YEAR, a); c.set(Calendar.MONTH, m - 1);
            if (dd > c.getActualMaximum(Calendar.DAY_OF_MONTH)) return -1;
            c.set(Calendar.DAY_OF_MONTH, dd);
        } else return -1;
        return c.getTimeInMillis();
    }

    /** Con una hora de reloj de 12 dicha sin mañana ni tarde: 1 a 6 es la tarde; 7 a 12 se pregunta (devuelve -1). Hoy, si solo una de las dos queda por delante, es esa. */
    static int sinDuda(String dia, int hora, int minuto, long ahora, TimeZone tz) {
        int am = hora % 12, pm = am + 12;
        if (dia == null || dia.isEmpty() || dia.equals("hoy")) {
            Calendar c = Calendar.getInstance(tz);
            c.setTimeInMillis(ahora);
            int ya = c.get(Calendar.HOUR_OF_DAY) * 60 + c.get(Calendar.MINUTE);
            boolean amQueda = am * 60 + minuto > ya, pmQueda = pm * 60 + minuto > ya;
            if (!amQueda && pmQueda) return pm;
            if ("hoy".equals(dia) && !pmQueda) return -1;
        }
        return am >= 1 && am <= 6 ? pm : -1;
    }

    private static Calendar dia0(long t, TimeZone tz) {
        Calendar c = Calendar.getInstance(tz, new Locale("es", "CO"));
        c.setTimeInMillis(t);
        c.set(Calendar.HOUR_OF_DAY, 0); c.set(Calendar.MINUTE, 0); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0);
        return c;
    }

    private static int diasEntre(long a, long b, TimeZone tz) {
        return (int) Math.round((dia0(b, tz).getTimeInMillis() - dia0(a, tz).getTimeInMillis()) / 86400000.0);
    }

    private static final String[] SEMANA = { "domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado" };
    private static final String[] MESES = { "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre" };

    /** «hoy», «mañana», «pasado mañana», «el viernes», «el 4 de enero»: el día, para decirlo. */
    /** «del 4 de diciembre», «de hoy»: nunca «de el». */
    static String de(String cuando) { return cuando.startsWith("el ") ? "del " + cuando.substring(3) : "de " + cuando; }
    static String diaDicho(long cuando, long ahora, TimeZone tz) {
        int n = diasEntre(ahora, cuando, tz);
        Calendar c = Calendar.getInstance(tz);
        c.setTimeInMillis(cuando);
        if (n == 0) return "hoy";
        if (n == 1) return "mañana";
        if (n == 2) return "pasado mañana";
        if (n == -1) return "ayer";
        if (n > 2 && n < 7) return "el " + SEMANA[c.get(Calendar.DAY_OF_WEEK) - 1];
        return "el " + c.get(Calendar.DAY_OF_MONTH) + " de " + MESES[c.get(Calendar.MONTH)];
    }

    /** Como en las piezas de la app: «9 a. m.», «8:30 p. m.», «12 m.». */
    static String horaCorta(long cuando, TimeZone tz) {
        Calendar c = Calendar.getInstance(tz); c.setTimeInMillis(cuando);
        int h = c.get(Calendar.HOUR_OF_DAY), m = c.get(Calendar.MINUTE), d = h % 12 == 0 ? 12 : h % 12;
        return d + (m == 0 ? "" : ":" + (m < 10 ? "0" : "") + m) + (h == 12 && m == 0 ? " m." : h < 12 ? " a. m." : " p. m.");
    }
    static String horaDicha(long cuando, TimeZone tz) {
        Calendar c = Calendar.getInstance(tz);
        c.setTimeInMillis(cuando);
        return Ordenes.horaDicha(c.get(Calendar.HOUR_OF_DAY), c.get(Calendar.MINUTE));
    }

    private static String mayuscula(String t) { return t.isEmpty() ? t : t.substring(0, 1).toUpperCase(new Locale("es")) + t.substring(1); }

    private static String antesDicho(int min) {
        return min == 60 ? "una hora antes" : min % 60 == 0 ? (min / 60) + " horas antes" : min + " minutos antes";
    }

    // ── Lo que Nexa dice ────────────────────────────────────────────────────────
    static String guardado(R r, long ahora, TimeZone tz, boolean seDijoHora, boolean enCalendario) {
        long falta = r.cuando - ahora;
        if (!r.repite.isEmpty()) {
            String cada = Repite.dicho(r.repite), nota = Repite.nota(r.repite);
            boolean corrido = r.repite.startsWith("min:");
            return "Listo. " + mayuscula(cada) + (corrido ? "" : (cada.contains(",") ? "," : "") + " a " + horaDicha(r.cuando, tz)) + " te recuerdo: " + r.texto + "."
                + (seDijoHora || corrido ? "" : " No me dijiste la hora, si quieres otra dímela.")
                + (corrido ? " El primero es a " + horaDicha(r.cuando, tz) + "." : r.repite.equals("dia") ? " Empiezo " + diaDicho(r.cuando, ahora, tz) + "." : " El próximo es " + diaDicho(r.cuando, ahora, tz) + ".") + (nota.isEmpty() ? "" : " " + nota);
        }
        String cuando = !seDijoHora && falta < 6 * 3600000L ? "En " + Ordenes.duracionDicha((int) Math.max(1, Math.round(falta / 1000.0))) + ", a " + horaDicha(r.cuando, tz) + ","
            : mayuscula(diaDicho(r.cuando, ahora, tz)) + " a " + horaDicha(r.cuando, tz);
        if (r.cita) return "Listo. " + mayuscula(r.texto) + ", " + diaDicho(r.cuando, ahora, tz) + " a " + horaDicha(r.cuando, tz) + ". Te aviso "
            + (r.antes > 0 && r.cuando - r.antes * 60000L > ahora ? antesDicho(r.antes) + " y a la hora" : "a la hora") + (enCalendario ? ". También quedó en tu calendario" : "") + ".";
        return "Listo. " + cuando + " te recuerdo: " + r.texto + ".";
    }

    static String suena(R r, long ahora, TimeZone tz, boolean previo) {
        if (previo) {
            int min = (int) Math.max(1, Math.round((r.cuando - ahora) / 60000.0));
            return "En " + Ordenes.duracionDicha(min * 60) + ": " + r.texto + ", a " + horaDicha(r.cuando, tz) + ".";
        }
        return (r.cita ? "Es la hora: " : "Recordatorio: ") + r.texto + ". Di «" + (r.pago && !r.repite.isEmpty() ? "ya lo pagué" : "listo") + "», o «en " + LUEGO_MIN + " minutos» para más tarde.";
    }

    static String paso(R r, long ahora, TimeZone tz) {
        return "Con el teléfono apagado se pasó un recordatorio " + de(diaDicho(r.cuando, ahora, tz)) + " a " + horaDicha(r.cuando, tz) + ": " + r.texto + ".";
    }

    /** Pantalla 3-1: lo que va bajo «¿Lo borro?»: «Mañana a las 3 de la tarde. Si lo borro, no te aviso.» */
    static String borrarNota(R r, long ahora, TimeZone tz) {
        // como en la pantalla 3-1: «Mañana a las 3 de la tarde» (en punto, sin «:00»)
        if (!r.repite.isEmpty()) return mayuscula(Repite.dicho(r.repite)) + (r.repite.startsWith("min:") ? "" : (Repite.dicho(r.repite).contains(",") ? "," : "") + " a " + horaDicha(r.cuando, tz).replaceFirst(":00 ", " ")) + ". Si lo borro, no te aviso ninguna vez más.";
        return mayuscula(diaDicho(r.cuando, ahora, tz)) + " a " + horaDicha(r.cuando, tz).replaceFirst(":00 ", " ") + ". Si lo borro, no te aviso.";
    }

    static String borrado(R r, long ahora, TimeZone tz) {
        if (!r.repite.isEmpty()) return "Borré el " + de(Repite.dicho(r.repite)) + ": " + r.texto + ". Ya no te aviso más. Di «deshacer» si no era ese.";
        return "Borré el " + de(diaDicho(r.cuando, ahora, tz)) + " a " + horaDicha(r.cuando, tz) + ": " + r.texto + ". Di «deshacer» si no era ese.";
    }

    /** Lo pendiente, dicho por días. `dia`: "" = todo; o el día pedido (como en el contrato). Como mucho seis, y dice cuántos faltan. */
    static String agendaDicha(List<R> todos, String dia, long ahora, TimeZone tz) {
        List<R> l = new ArrayList<>();
        long desde = Long.MIN_VALUE, hasta = Long.MAX_VALUE;
        String nombre = "";
        if (dia != null && !dia.isEmpty()) {
            long medio = cuando(dia, 12, 0, dia0(ahora, tz).getTimeInMillis(), tz);
            if (medio < 0) return "No entendí qué día.";
            desde = dia0(medio, tz).getTimeInMillis(); hasta = desde + 86400000L;
            nombre = diaDicho(medio, ahora, tz);
        }
        final long abre = desde, cierra = hasta;
        if (!nombre.isEmpty()) {
            List<R> con = new ArrayList<>();
            for (R r : todos) {
                con.add(r);
                if (r.repite.isEmpty() || r.repite.startsWith("min:") || r.cuando >= abre) continue;
                long t = Repite.proxima(r.repite, r.cuando, Math.max(abre - 1, r.cuando), tz);
                if (t > 0 && t < cierra) { R k = new R(); k.id = r.id; k.texto = r.texto; k.cuando = t; k.cita = r.cita; k.repite = r.repite; con.add(k); }
            }
            todos = con;
        }
        for (R r : todos) if (r.cuando >= Math.max(desde, nombre.isEmpty() ? ahora - 3600000L : desde) && r.cuando < hasta) l.add(r);
        l.sort((a, b) -> Long.compare(a.cuando, b.cuando));
        if (l.isEmpty()) return nombre.isEmpty() ? "No tienes recordatorios pendientes." : "No tienes nada anotado para " + nombre + ".";
        StringBuilder b = new StringBuilder();
        if (!nombre.isEmpty()) b.append(mayuscula(nombre)).append(l.size() == 1 ? " tienes una cosa: " : " tienes " + l.size() + " cosas: ");
        else b.append(l.size() == 1 ? "Tienes un recordatorio: " : "Tienes " + l.size() + " recordatorios: ");
        int n = Math.min(l.size(), 6);
        String antes = nombre;
        for (int i = 0; i < n; i++) {
            R r = l.get(i);
            String d = diaDicho(r.cuando, ahora, tz);
            if (i > 0) b.append(i == n - 1 && n == l.size() ? "; y " : "; ");
            b.append(d.equals(antes) ? "" : d + " ").append("a ").append(horaDicha(r.cuando, tz)).append(", ").append(r.texto).append(nombre.isEmpty() && !r.repite.isEmpty() ? " (" + Repite.dicho(r.repite) + ")" : "");
            antes = d;
        }
        if (l.size() > n) b.append("; y ").append(l.size() - n).append(" más");
        return b.append('.').toString();
    }

    /** El recordatorio que más se parece a lo que dijeron («lo de la tarea»); null si ninguno se parece, o si dos se parecen igual. */
    static R buscar(List<R> todos, String texto) {
        String q = Parecido.llano(texto == null ? "" : texto).replaceAll("^(?:lo |el |la |los |las )?(?:de |del |de la )?", "").replaceAll("\\b(?:el|la|los|las|un|una|de|del|con|para|mi|mis|que)\\b", " ").replaceAll("\\s+", " ").trim();
        if (q.isEmpty()) return todos.size() == 1 ? todos.get(0) : null;
        java.util.regex.Matcher hh = java.util.regex.Pattern.compile("(?:a )?(\\d{1,2})(?::(\\d{2}))?(?: (?:de )?(?:manana|tarde|noche|am|pm|a m|p m))*").matcher(q);
        if (hh.matches()) {      // «el de las 5»: por la hora, si hay uno solo a esa hora
            R uno = null; int n = 0, h = Integer.parseInt(hh.group(1)), min = hh.group(2) == null ? -1 : Integer.parseInt(hh.group(2)); boolean pm = q.matches(".*(?:tarde|noche|pm|p m).*"), am = q.matches(".*(?:manana|am|a m).*");
            for (R r : todos) { java.util.Calendar c = java.util.Calendar.getInstance(); c.setTimeInMillis(r.cuando); int hr = c.get(java.util.Calendar.HOUR_OF_DAY); if (hr % 12 == h % 12 && (h <= 12 || hr == h) && (min < 0 || c.get(java.util.Calendar.MINUTE) == min) && !(pm && hr < 12) && !(am && hr >= 12)) { uno = r; n++; } }
            return n == 1 ? uno : null;
        }
        R mejor = null;
        int puntos = 0, empate = 0;
        for (R r : todos) {
            String t = " " + Parecido.llano(r.texto) + " ";
            int p = 0;
            for (String w : q.split(" ")) if (w.length() >= 3 && (t.contains(" " + w + " ") || t.contains(" " + w + "s ") || (w.endsWith("s") && t.contains(" " + w.substring(0, w.length() - 1) + " ")))) p++;
            if (p > puntos) { puntos = p; mejor = r; empate = 1; }
            else if (p == puntos && p > 0) empate++;
        }
        return puntos > 0 && empate == 1 ? mejor : null;
    }

    // ── Varios a la misma hora ──────────────────────────────────────────────────
    /** «pagar la luz y pagar el arriendo»: todos, con «y» o con «o». */
    static String juntos(List<String> n, String une) { StringBuilder b = new StringBuilder(); for (int i = 0; i < n.size(); i++) b.append(i == 0 ? "" : i < n.size() - 1 ? ", " : ("y".equals(une) && Parecido.llano(n.get(i)).matches("h?i(?!e).*") ? " e " : " " + une + " ")).append(n.get(i)); return b.toString(); }
    static String nombres(List<R> l) { List<String> n = new ArrayList<>(); for (R r : l) n.add(r.texto); return juntos(n, "y"); }
    /** «pagar la luz» → «la luz», para preguntar cuál y para los botones. */
    static String corto(R r) { return r.texto.replaceFirst("(?iu)^pagar\\s+", ""); }
    static String todos(int n) { return n == 2 ? "los dos" : "todos"; }
    private static List<R> pagos(List<R> l) { List<R> p = new ArrayList<>(); for (R r : l) if (Pagos.es(r)) p.add(r); return p; }

    /** Lo que se dice cuando suenan varios a su hora: el nombre de cada uno y, una sola vez, qué contestar. */
    static String suenan(List<R> l) { return "Recordatorio: " + nombres(l) + "."; }
    static String contestar(List<R> l) { return " Di " + (l.size() == 1 || pagos(l).isEmpty() ? "«listo»" : (pagos(l).size() == l.size() ? "«ya lo pagué»" : "«listo»") + " con el nombre, «" + todos(l.size()) + "»") + ", o «en " + LUEGO_MIN + " minutos» para más tarde."; }

    /** «¿Cuál pagaste: la luz, el arriendo, o los dos?» */
    static String cual(List<R> l) {
        boolean pagan = pagos(l).size() == l.size(); StringBuilder b = new StringBuilder(pagan ? "¿Cuál pagaste: " : "¿Cuál ya hiciste: ");
        for (R r : l) b.append(pagan ? corto(r) : r.texto).append(", ");
        return b.append("o ").append(todos(l.size())).append("?").toString();
    }

    /** Lo que contestó: qué (listo, luego, cual, ninguno, otro, o "" si no era una respuesta) y a cuáles de los que suenan. */
    static final class Contesta { String que = ""; List<R> cuales = new ArrayList<>(); int min = LUEGO_MIN; }
    private static final String TODOS = "\\b(?:l[oa]s (?:dos|tres|cuatro|cinco)|ambos|ambas|todos|todas|todo)\\b", NO = "\\b(?:no|todavia|aun|falta|faltan|menos|excepto|ni)\\b";
    private static final String HIZO = "pague|pago|paga|pagado|pagada|pagados|pagadas|cancele|cancelado|consigne|hice|hecho|hecha|compre|tome|di";
    private static final String RELLENO = "\\b(?:nexa|ya|listo|lista|si|claro|bueno|" + HIZO + "|esta|quedo|estaba|fue|era|solo|solamente|nada mas|hoy|ayer|lo|la|le|el|los|las|un|una|de|del|al|a|mi|mis|que|eso|y|e|o|por|para)\\b";

    /** Uno que no nombró nunca se cierra: con varios sonando, «ya lo pagué» a secas pregunta cuál. */
    static Contesta contesta(List<R> l, String dicho) {
        Contesta c = new Contesta(); int[] min = new int[1]; String t = Parecido.llano(dicho == null ? "" : dicho).replaceAll("^(?:nexa[ ,]+)", "").trim();
        String corta = respuesta(t, min); boolean paga = t.matches(".*\\b(?:pag\\w+|cancele|cancelad\\w|consigne)\\b.*");
        if (l.isEmpty() || t.isEmpty()) return c;
        if ("luego".equals(corta)) { c.que = corta; c.min = min[0]; c.cuales.addAll(l); return c; }
        // «la luz en 10 minutos», «los dos en una hora»
        Matcher f = Pattern.compile("^(.+?) ((?:en|dentro de) .+)$").matcher(t);
        if (f.matches() && Ordenes.duracion(f.group(2).replaceFirst("^(?:en|dentro de) ", "")) > 0) {
            respuesta(f.group(2), min); List<R> n = f.group(1).matches(".*" + TODOS + ".*") ? l : nombrados(l, f.group(1));
            if (n != null && !n.isEmpty()) { c.que = "luego"; c.min = min[0]; c.cuales.addAll(n); return c; }
        }
        if (l.size() > 1 && t.matches(".*" + TODOS + ".*") && !t.matches(".*" + NO + ".*") && t.replaceAll(TODOS, " ").replaceAll(RELLENO, " ").trim().isEmpty()) { c.que = "listo"; c.cuales.addAll(l); return c; }
        List<R> n = nombrados(l, Parecido.llano(dicho.replace(",", " y ")).trim());      // la coma también separa: «la luz, el arriendo no»
        if (n == null) { c.que = "cual"; return c; }                                          // dos se llaman parecido
        if (!n.isEmpty()) { c.que = "listo"; c.cuales.addAll(n); return c; }
        if (t.matches("^(?:no|ninguno|ninguna|todavia no|aun no)\\b.{0,25}$")) { if (l.size() > 1) c.que = "ninguno"; return c; }
        if (t.matches(".*\\b(?:pague|cancele|consigne) (?:el|la|los|las|lo del?|mi) [a-z].*")) { c.que = "otro"; return c; }    // «ya pagué el agua», y el agua no es de estos
        if (!"listo".equals(corta)) return c;
        List<R> p = pagos(l);
        if (l.size() == 1 || p.isEmpty()) { c.que = "listo"; c.cuales.addAll(l); }
        else if (paga && p.size() == 1) { c.que = "listo"; c.cuales.addAll(p); }
        else c.que = "cual";
        return c;
    }
    /** Los que nombra; null si un nombre les sirve a dos. Todo lo que diga tiene que ser del nombre: «prende la luz» no es «pagar la luz». */
    private static List<R> nombrados(List<R> l, String t) {
        List<R> r = new ArrayList<>(); boolean duda = false, sinHacer = false;
        for (R x : l) if (Parecido.llano(x.texto).equals(t) || Parecido.llano(corto(x)).equals(t)) r.add(x);
        if (r.size() == 1) return r; r.clear();                                              // el nombre entero, como en su botón
        for (String parte : t.split(" y | e | pero |,")) {
            if (parte.matches(".*" + NO + ".*")) { sinHacer = true; continue; }
            String[] w = parte.replaceAll(RELLENO, " ").trim().split("\\s+"); if (w[0].isEmpty()) continue;
            List<R> van = new ArrayList<>();
            for (R x : l) { String n = " " + Parecido.llano(x.texto) + " "; boolean todas = true; for (String p : w) todas &= n.contains(" " + p + " ") || p.length() > 3 && (n.contains(" " + p + "s ") || p.endsWith("s") && n.contains(" " + p.substring(0, p.length() - 1) + " ")); if (todas) van.add(x); }
            if (van.isEmpty()) return new ArrayList<>();                                     // dijo algo más: no era solo una respuesta
            if (van.size() > 1) duda = true; else if (!r.contains(van.get(0))) r.add(van.get(0));
        }
        return duda || sinHacer && !r.isEmpty() && !t.matches(".*\\b(?:" + HIZO + ")\\b.*") ? null : r;      // «la luz y el arriendo no»: no está claro, pregunta
    }
    /** «La luz», «Tomar la pastilla»: el nombre en un botón. */
    static String boton(R r) { String t = corto(r); return t.isEmpty() ? "Listo" : Character.toUpperCase(t.charAt(0)) + t.substring(1); }

    /** Lo que responde la persona cuando suena: "listo", "luego" (con los minutos en `min[0]`) o "". */
    static String respuesta(String dicho, int[] min) {
        String l = Parecido.llano(dicho == null ? "" : dicho).replaceAll("^(?:nexa[ ,]+)", "").trim();
        min[0] = LUEGO_MIN;
        if (l.matches("^(?:si |listo |nexa )?(?:ya )?(?:lo |la |le |los |las |eso )?(?:pague|cancele|hice|consigne|compre|tome|di)(?: (?:ya|hoy|ayer|esta manana|hace rato))?$|^(?:si )?ya (?:esta|quedo|estaba) (?:pago|paga|pagado|pagada|listo|hecho|cancelado|al dia)\\b.{0,25}$|^(?:pago|pagado|cancelado)$")) return "listo";
        if (l.matches("^(?:listo|ya|ya lo hice|ya esta|hecho|ok|okay|gracias|entendido|ya voy|vale|si|bien|de acuerdo|ya lo se|ya se)\\b.{0,25}$")) return "listo";
        Matcher x = Pattern.compile("^(?:en|dentro de|recuerdame(?:lo)? en|avisame en|otra vez en|de nuevo en|posponlo|posponer|pospon|aplazalo|mas tarde|luego|despues|ahorita no|ahora no|espera)(?: (?:en|por|de))? ?(.*)$").matcher(l);
        if (x.matches()) {
            String r = x.group(1).trim();
            if (!r.isEmpty()) { int s = Ordenes.duracion(r); if (s >= 60) min[0] = Math.min(24 * 60, s / 60); else if (s > 0) min[0] = 1; }
            return "luego";
        }
        return "";
    }
}
