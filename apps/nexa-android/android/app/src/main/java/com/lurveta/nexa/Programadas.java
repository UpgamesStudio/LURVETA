package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TimeZone;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 0.6.7: acciones programadas por voz para una hora. Su pedido del 24 de diciembre: «que se puedan programar acciones
 * como decirle "nexa a las 11:50 llamar a mamita" o "nexa mañana al medio día escribirle a Nati si ya llegó"».
 *
 * Aquí se entiende la frase: el tiempo lo saca Recordatorios (el mismo de la 0.5) y lo que queda es la acción, que
 * entiende Ordenes como si se dijera ahora («llamar a mamita» → «llama a mamita»). Solo las acciones que se pueden
 * hacer solas sin daño: pagos, bancos, borrar, apagar el celular, publicar y lo privado no se programan.
 * Guardar, poner la alarma y hacerla a su hora es de RecordatoriosNexa y ManosNexa. Java puro: pruebas/ProgramadasPrueba.
 */
final class Programadas {
    private Programadas() {}

    /** Lo que sí se puede dejar programado. */
    static final String NUNCA = "apagar|publicar|publicar_subir|privado|clave|recordatorio_quitar|rutina_borrar|rutinas_restaurar|lugar_quitar|emergencia|bloquear|responder|escribir|tocar";
        static final String SE_PUEDE = "llamar|whatsapp|chat|abrir_app|musica|video|media|linterna|volumen|brillo|buscar|ajuste|mensajes|info|navegar";

    // «llamar a mamita» → «llama a mamita»: lo programado se dice en infinitivo
    private static final String[][] VERBOS = {
        { "llamar", "llama" }, { "llamarle", "llámale" }, { "llamarla", "llámala" }, { "llamarlo", "llámalo" },
        { "escribir", "escribe" }, { "escribirle", "escríbele" }, { "escribirles", "escríbeles" },
        { "mandar", "manda" }, { "mandarle", "mándale" }, { "enviar", "envía" }, { "enviarle", "envíale" },
        { "preguntar", "pregunta" }, { "preguntarle", "pregúntale" }, { "decirle", "dile" }, { "decir", "di" },
        { "avisarle", "avísale" }, { "poner", "pon" }, { "ponerme", "ponme" }, { "ponerle", "ponle" },
        { "abrir", "abre" }, { "abrirme", "ábreme" }, { "apagar", "apaga" }, { "prender", "prende" }, { "encender", "enciende" },
        { "subir", "sube" }, { "subirle", "súbele" }, { "bajar", "baja" }, { "bajarle", "bájale" }, { "buscar", "busca" },
        { "leer", "lee" }, { "leerme", "léeme" }, { "reproducir", "reproduce" }, { "pausar", "pausa" }, { "silenciar", "silencia" },
        { "activar", "activa" }, { "desactivar", "desactiva" }, { "quitar", "quita" },
    };
    private static final String PIDE_PROGRAMAR = "(?:programa(?:me)?|programale|agenda(?:me)?|deja programado|dejame programado|quiero que|necesito que|acuerdate de|no te olvides de|tienes que)";

    /** El verbo de un recado y a quién va; el mensaje empieza en su «que», su «si» o los dos puntos. */
    private static final Pattern RECADO = Pattern.compile("^(.*?\\b(?:dile|diles|digale|digales|le digas|les digas|decirle|decirles|escrib[aei]\\w*|contest(?:ale|ales|arle|arles)|respond(?:ele|eles|erle|erles)|envi[ae]\\w*|mand[ae]\\w*|pregunt(?:ale|ales|arle|arles)|avis(?:ale|ales|arle|arles)|ponle|ponles|cuent(?:ale|ales))\\b[^:]{0,60}?)(?= (?:que|si|cuando|donde|como|cuanto|cuantos|cual) |: )");

    /**
     * ¿La frase pide hacer algo a una hora? → el paso «programar» (con la acción como texto JSON), o null si no lo es.
     * l: la frase sin tildes (mismo largo que original).
     */
    static String entender(String l, String original, long ahora, TimeZone tz) {
        if (l == null || original == null) return null;
        String o = original.replaceAll("\\b(\\d{1,2}):(\\d{2})\\b", "$1 y $2").replaceAll("(?i)\\balas\\b", "a las").replaceAll("(?i)\\bala\\b(?= (?:una|1)\\b)", "a la")
            .replaceAll("(?i)\\bmedio d[ií]a\\b", "mediodía").replaceAll("(?i)\\bal mediodia\\b", "al mediodía");
        String ll = Parecido.llano(o);
        if (ll.length() != o.length()) return null;
        // En un recado, la hora de enviarlo va antes del mensaje. Lo que sigue al «que» es lo que la persona quiere decir y llega tal cual: «escríbele a Nati que
        // mañana no voy» perdía el «mañana», y «que nos vemos a las siete» se volvía otra hora
        String mensaje = "";
        Matcher rec = RECADO.matcher(ll);
        if (rec.find()) { mensaje = o.substring(rec.end(1)).trim(); o = o.substring(0, rec.end(1)); ll = ll.substring(0, rec.end(1)); }
        // Lo que tiene su propia orden con hora: alarmas, temporizadores y recordatorios
        if (ll.matches(".*\\b(?:alarma|temporizador|cronometro|timer|despiertame|levantame|recuerdame|recuerdamelo|recordarme|recordame|avisame|avisarme)\\b.*")) return null;
        String[] resto = new String[1];
        Recordatorios.Pedido p = Recordatorios.soloTiempo(ll, o, ahora, tz, resto);
        if (p == null || (p.hora < 0 && p.enSegundos <= 0 && p.parte.isEmpty()) ) return null;
        // La hora dentro del mensaje («dile a Nati que llego en diez minutos», «contéstale que la llamo a las 3») es del
        // mensaje, no de cuándo enviarlo: si la hora va después del «que» del recado, no es una acción programada
        int ini = 0;
        while (ini < resto[0].length() && ini < o.length() && resto[0].charAt(ini) == o.charAt(ini)) ini++;
        String antesDeLaHora = ll.substring(0, Math.min(ini, ll.length()));
        if (antesDeLaHora.matches(".*\\b(?:dile|digale|decirle|escribele|escribirle|escribale|contestale|contestarle|respondele|responderle|enviale|enviarle|mandale|mandarle|preguntale|preguntarle|avisale|avisarle|ponle|cuentale)\\b.* que .*")) return null;
        String accion = limpiar(resto[0]);
        if (accion.isEmpty()) return null;
        if (!mensaje.isEmpty()) accion += " " + mensaje;
        if (accion.matches("(?i)^(?:cancela|quita|borra|elimina|anula|olvida|cambia|mueve|pasa)\\w* .*\\brecordatorios?\\b.*")) return null;      // «borra el recordatorio de las 5»: la hora dice cuál
        String pasos = Ordenes.entender(accion);
        if (pasos == null) return null;
        List<Map<String, String>> l2 = mapas(pasos);
        if (l2.isEmpty() || l2.size() > 3) return null;
        // Apagar el celular, publicar, borrar o lo privado a una hora: se dice que no, en vez de hacerlo ya
        for (Map<String, String> m : l2) if (m.getOrDefault("tipo", "").matches(NUNCA)) return Ordenes.paso("programar", "modo", "no", "accion", accion);
        // Los mensajes de Lurveta todavía no se programan: se dice, en vez de mandarlo ya con la hora por delante
        for (Map<String, String> m : l2) if (m.getOrDefault("tipo", "").equals("lurveta") && m.getOrDefault("que", "").equals("escribir")) return Ordenes.paso("programar", "modo", "no", "accion", accion, "por", "lurveta");
        for (Map<String, String> m : l2) if (!m.getOrDefault("tipo", "").matches(SE_PUEDE)) return null;
        // Una persona que se quedó pegada a la hora («mamita a las») no es una persona
        for (Map<String, String> m : l2) { String c = m.getOrDefault("contacto", ""); if (Parecido.llano(c).matches(".*\\b(?:a las|a la|manana|hoy|tarde|noche)\\b.*")) return null; }
        List<String> pares = new ArrayList<>();
        pares.add("modo"); pares.add("guardar");
        pares.add("pasos"); pares.add(pasos);
        pares.add("accion"); pares.add(accion);
        if (p.enSegundos > 0) { pares.add("en_segundos"); pares.add(String.valueOf(p.enSegundos)); }
        else {
            if (!p.dia.isEmpty()) { pares.add("dia"); pares.add(p.dia); }
            int hora = p.hora, minuto = p.minuto;
            if (hora < 0) { hora = porDefecto(p.parte); minuto = 0; }
            else if (p.duda && !p.parte.isEmpty()) { if ((p.parte.equals("tarde") || p.parte.equals("noche")) && hora < 12) hora += 12; }
            pares.add("hora"); pares.add(String.valueOf(hora));
            pares.add("minuto"); pares.add(String.valueOf(minuto));
            if (p.duda && p.parte.isEmpty() && p.hora >= 0) { pares.add("duda"); pares.add("1"); }
        }
        return Ordenes.paso("programar", pares.toArray(new String[0]));
    }

    /** «¿Qué tienes programado?», «cancela la llamada a mamita», «mejor a la 1». null si no es eso. */
    static String sobreLoProgramado(String l, String original, long ahora, TimeZone tz) {
        String t = l.replaceAll("[¿?¡!.,]+", " ").replaceAll("\\s+", " ").trim();
        String b = bateria(t, original);
        if (b != null) return "[" + b + "]";
        // «cancela el aviso de la batería», «ya no me avises de la pila»
        if (t.matches("^(?:cancela|cancelar|quita|quitale|borra|anula|olvida|ya no)(?: me)?(?: (?:el|los|la|lo))? ?(?:aviso|avisos|avises|avisas|alerta|alertas)?(?: (?:de|del|sobre|por))?(?: (?:la|mi|el))? ?(?:bateria|pila|carga)(?: del (?:celular|telefono))?$"))
            return "[" + Ordenes.paso("programar", "modo", "quitar", "texto", "bateria") + "]";
        if (t.matches("^(?:y )?(?:que|cuales|cuantas)(?: cosas| acciones| tareas| llamadas| mensajes)? (?:tienes|tenes|hay|dejaste|quedaron|vas a hacer|has) (?:programad[ao]s?|pendientes? por hacer|para hacer)(?: (?:hoy|manana|para hoy|para manana))?$")
            || t.matches("^(?:que|cuales) (?:acciones|cosas|llamadas|mensajes) (?:programaste|me programaste|tienes programad[ao]s)$")
            || t.matches("^(?:dime|leeme|muestrame) (?:lo|las acciones|las cosas|que tienes) programad[ao]s?$"))
            return "[" + Ordenes.paso("programar", "modo", "lista") + "]";
        Matcher x = Pattern.compile("^(?:cancela|cancelar|cancelame|quita|quitale|borra|anula|olvida)(?: la| el| lo| las| los)? (?:accion |llamada |mensaje |programad[ao] )?(?:(?:de|a|al|para) )?(.{2,60})$").matcher(t);
        if (x.matches() && !t.matches(".*\\brecordatorios?\\b.*") && t.matches(".*\\b(?:programad[ao]s?|llamada|llamar|llames|mensaje|escribir|escribas|escribirle|accion)\\b.*")) {
            String q = x.group(1).replaceAll("^(?:programad[ao]s? )?(?:de |a |al |para )?", "").trim();
            if (t.matches("^(?:cancela|quita|borra|anula)(?: (?:todo|todas|todos))? (?:lo|las|los)? ?programad[ao]s?$")) q = "todo";
            return "[" + Ordenes.paso("programar", "modo", "quitar", "texto", q) + "]";
        }
        if (t.matches("^ya no (?:llames|escribas|le escribas|le mandes|le envies|me pongas|abras) (?:a )?.{2,40}$")) {
            String q = t.replaceFirst("^ya no (?:llames|escribas|le escribas|le mandes|le envies|me pongas|abras) (?:a )?", "");
            return "[" + Ordenes.paso("programar", "modo", "quitar", "texto", q) + "]";
        }
        // «Mejor a la 1», «cámbialo para las 3», «mejor mañana a las 8»: lo último que se programó, a otra hora
        x = Pattern.compile("^(?:mejor|no mejor|no,? mejor|cambialo|cambiala|muevelo|muevela|pasalo|pasala|ponlo|ponla|que sea)(?: (?:para|a))? (.+)$").matcher(t);
        if (x.matches()) {
            String o2 = x.group(1).replaceAll("\\b(\\d{1,2}) (\\d{2})\\b", "$1 y $2");
            String[] resto = new String[1];
            String lo = Parecido.llano(o2);
            Recordatorios.Pedido p = Recordatorios.soloTiempo(lo, lo, ahora, tz, resto);
            if (p != null && (p.hora >= 0 || p.enSegundos > 0) && limpiar(resto[0]).isEmpty()) {
                List<String> pares = new ArrayList<>();
                pares.add("modo"); pares.add("mover");
                if (p.enSegundos > 0) { pares.add("en_segundos"); pares.add(String.valueOf(p.enSegundos)); }
                else {
                    if (!p.dia.isEmpty()) { pares.add("dia"); pares.add(p.dia); }
                    pares.add("hora"); pares.add(String.valueOf(p.hora)); pares.add("minuto"); pares.add(String.valueOf(p.minuto));
                    if (p.duda) { pares.add("duda"); pares.add("1"); }
                }
                return "[" + Ordenes.paso("programar", pares.toArray(new String[0])) + "]";
            }
        }
        return null;
    }

    /** A qué hora, con una hora dicha sin «mañana» ni «tarde»: la próxima que llegue (o -1 si hay dos de verdad posibles). */
    static long cuando(String dia, int hora, int minuto, boolean duda, long enSegundos, long ahora, TimeZone tz) {
        if (enSegundos > 0) return ahora + enSegundos * 1000L;
        if (!duda || hora >= 12) return Recordatorios.cuando(dia, hora, minuto, ahora, tz);
        int h = Recordatorios.sinDuda(dia, hora, minuto, ahora, tz);
        if (h >= 0) return Recordatorios.cuando(dia, h, minuto, ahora, tz);
        // Sin día: la que llegue primero de las dos (11:50 de la mañana o de la noche)
        if (dia == null || dia.isEmpty()) {
            long am = Recordatorios.cuando("", hora % 12, minuto, ahora, tz), pm = Recordatorios.cuando("", hora % 12 + 12, minuto, ahora, tz);
            if (am < 0) return pm;
            if (pm < 0) return am;
            return Math.min(am, pm);
        }
        return -1;
    }

    /** «Mañana a las 12 del mediodía le escribo a Nati por WhatsApp: «¿Ya llegaste?»». */
    static String queHara(Map<String, String> paso, String texto, long cuando, long ahora, TimeZone tz) {
        String d = Recordatorios.diaDicho(cuando, ahora, tz), h = horaConA(cuando, tz);
        String c = cuando - ahora < 60 * 60000L && cuando - ahora > 0 ? "En " + minutos(cuando - ahora) + "," : mayuscula(d) + " " + h + ",";
        return c + " " + accionDicha(paso, texto) + ".";
    }

    /** Qué hará, en primera persona: «llamo a mamita», «le escribo a Nati por WhatsApp: «Ya voy»», «pongo música». */
    static String accionDicha(Map<String, String> p, String texto) {
        String t = p.getOrDefault("tipo", ""), de = p.getOrDefault("contacto", p.getOrDefault("de", "")).trim(), app = p.getOrDefault("app", "");
        String por = app.contains("business") ? "WhatsApp Business" : "WhatsApp";
        switch (t) {
            case "llamar": return "llamo a " + de + (app.contains("whatsapp") ? " por " + por : "");
            case "whatsapp": return "le escribo a " + de + " por " + por + (texto == null || texto.isEmpty() ? "" : ": «" + texto + "»");
            case "chat": return "abro el chat de " + de;
            case "abrir_app": return "abro " + p.getOrDefault("app", p.getOrDefault("nombre", "la app"));
            case "musica": return "pongo música" + (p.containsKey("texto") ? ": " + p.get("texto") : "") + (app.isEmpty() ? "" : " en " + app);
            case "video": return "pongo un video" + (p.containsKey("texto") ? ": " + p.get("texto") : "");
            case "media": return "toco " + p.getOrDefault("tecla", "play");
            case "linterna": return ("apagar".equals(p.get("estado")) ? "apago" : "prendo") + " la linterna";
            case "volumen": return p.containsKey("nivel") ? "pongo el volumen al " + p.get("nivel") : ("bajar".equals(p.get("direccion")) ? "bajo" : "subo") + " el volumen";
            case "brillo": return p.containsKey("nivel") ? "pongo el brillo al " + p.get("nivel") : ("bajar".equals(p.get("direccion")) ? "bajo" : "subo") + " el brillo";
            case "buscar": return "busco «" + p.getOrDefault("texto", "") + "»";
            case "mensajes": return "audio".equals(p.get("modo")) ? "te pongo el audio" + (de.isEmpty() ? "" : " de " + de) : "te leo los mensajes" + (de.isEmpty() ? "" : " de " + de);
            case "info": return "te digo " + ("hora".equals(p.get("que")) ? "la hora" : "lo que pediste");
            case "navegar": return "te doy la ruta";
            default: return "hago lo que pediste";
        }
    }

    /** ¿Lo programado habla de esto? («la llamada a mamita», «lo de Nati», «el mensaje a papá») */
    static boolean coincide(String accion, String pedido) {
        String a = Parecido.llano(accion == null ? "" : accion), q = Parecido.llano(pedido == null ? "" : pedido);
        if (q.equals("todo") || q.isEmpty()) return true;
        q = q.replaceAll("^(?:la |el |lo |los |las )?(?:llamada|mensaje|whatsapp|accion|cosa)?(?: (?:a|al|de|del|para|con))? ?", "").trim();
        if (q.isEmpty()) return true;
        for (String w : q.split(" ")) if (w.length() >= 3 && !a.matches(".*\\b" + Pattern.quote(w) + ".*")) return false;
        return true;
    }

    // ── 0.6.7: avisos por la batería ───────────────────────────────────────────
    private static final Pattern BAT = Pattern.compile("^(?:nexa )?(?:por favor )?(?:avisame|avisarme|me avisas|me avisa|avisa|dime|me dices|me dice|decirme|recuerdame|alertame|me alertas|quiero que me avises|puedes avisarme|podrias avisarme|necesito que me avises)"
        + " (?:cuando|apenas|en cuanto|si)(?: la| mi| el)? ?(.*)$");
    private static final String QUE = "(?:(?:bateria|pila|carga)(?: del (?:celular|telefono|cel))?|celular|telefono|cel|movil)";
    private static final String NUM = "(\\d{1,3}|" + Ordenes.N.substring(3, Ordenes.N.length() - 1) + ")";

    /**
     * «avísame cuando la batería llegue a 30 %», «dime cuando mi celular esté en 20 %», «cuando se esté descargando y
     * llegue a treinta por ciento», «cuando me quede poca pila», «cuando esté cargado», «al 80 mientras carga».
     * Sale un paso programar modo bateria con nivel y sentido (baja, sube o el que diga el nivel de ahora), y si detrás
     * viene una acción que se puede programar («…a 20 %, baja el brillo»), sus pasos. null si no es eso.
     */
    static String bateria(String t, String original) {
        Matcher m = BAT.matcher(t);
        if (!m.matches()) return null;
        String r = m.group(1).replaceAll("%", " por ciento ").replaceAll("\\s+", " ").trim();
        if (!r.matches(".*\\b(?:bateria|pila|carga|cargad[oa]|cargando|descargando|descargue|descarga|celular|telefono|movil)\\b.*")) return null;
        String sentido = "";
        if (r.matches(".*\\b(?:se (?:este |vaya )?descargando|descargandose|se descargue|baje|bajando|se baje|quede|me quede|queden|vaya en)\\b.*")) sentido = "baja";
        if (r.matches(".*\\b(?:cargando|se cargue|suba|subiendo|mientras carga|este cargad[oa]|termine de cargar|se llene|este llen[oa]|complete)\\b.*") && !r.matches(".*\\bdescarg.*")) sentido = "sube";
        int nivel = -1;
        Matcher n = Pattern.compile("\\b(?:a|al|en|de|del|con|tenga|marque)? ?" + NUM + "(?: (?:por ciento|porciento|porcientos|%))?\\b").matcher(r);
        while (n.find()) {
            int v = Ordenes.numero(n.group(1));
            boolean pc = n.group(0).contains("ciento");
            if (v >= 1 && v <= 100 && (pc || r.matches(".*\\b(?:llegue|llege|este|quede|baje|suba|tenga|vaya|marque|ponga)\\b.*"))) { nivel = v; break; }
        }
        String resto = "";
        if (nivel < 0) {
            if (r.matches(".*\\b(?:este|quede|termine de cargar|se llene|ya este)\\b ?(?:bien |completamente |toda |todo )?(?:cargad[oa]|llen[oa]|al (?:cien|100)|full|completa)\\b.*|.*\\btermine de cargar.*|.*\\bse llene\\b.*")) { nivel = 100; sentido = "sube"; }
            else if (r.matches(".*\\b(?:poca|poquita|poquito|baja|bajita) (?:bateria|pila|carga)\\b.*|.*\\b(?:bateria|pila|carga) (?:baja|bajita)\\b.*|.*\\b(?:se (?:este )?acabando|se vaya a (?:acabar|apagar)|se este muriendo)\\b.*")) { nivel = 15; sentido = "baja"; }
            else return null;
        } else {
            // Lo que va después del número, con coma o «y», es una acción para ese momento («…a 20 %, baja el brillo»)
            Matcher d = Pattern.compile("\\b" + Pattern.quote(n.group(0).trim()) + "\\b(?: (?:por ciento|porciento))?(.*)$").matcher(r);
            if (d.find()) resto = d.group(1).replaceFirst("^(?:\\s*(?:y|entonces|,|que)\\s+)", "").trim();
        }
        if (!r.matches(".*\\b" + QUE + "\\b.*") && !r.matches(".*\\b(?:cargad[oa]|cargando|descargando|se cargue|se descargue)\\b.*")) return null;
        String pasos = "";
        if (!resto.isEmpty() && !resto.matches("^(?:mientras (?:carga|se carga|este cargando)|cargando|descargando|de (?:bateria|pila|carga)|en (?:el|mi) (?:celular|telefono))$")) {
            String o = Ordenes.entender(resto);
            if (o != null) {
                List<Map<String, String>> l2 = mapas(o);
                boolean vale = !l2.isEmpty() && l2.size() <= 3;
                for (Map<String, String> x : l2) if (!x.getOrDefault("tipo", "").matches(SE_PUEDE)) vale = false;
                if (vale) pasos = o;
            }
        }
        return pasos.isEmpty() ? Ordenes.paso("programar", "modo", "bateria", "nivel", String.valueOf(nivel), "sentido", sentido)
            : Ordenes.paso("programar", "modo", "bateria", "nivel", String.valueOf(nivel), "sentido", sentido, "pasos", pasos);
    }

    /** El sentido que vale: el dicho, o el que da el nivel de ahora (por debajo baja; por encima sube). «» si ya está ahí. */
    static String sentidoBateria(String dicho, int nivel, int ahora, boolean cargando) {
        if (nivel == ahora && !(nivel == 100 && cargando)) return "";
        if ("baja".equals(dicho) || "sube".equals(dicho)) {
            if ("baja".equals(dicho) && ahora < nivel) return "";
            if ("sube".equals(dicho) && ahora > nivel) return "";
            return dicho;
        }
        return nivel < ahora ? "baja" : "sube";
    }

    /** ¿Ya toca el aviso? Si el nivel salta (de 31 a 29) también cuenta. */
    static boolean suenaBateria(String sentido, int nivel, int pct) {
        return "baja".equals(sentido) ? pct <= nivel : pct >= nivel;
    }

    /** Lo que repite al dejarlo: «Te aviso cuando baje a 30 %; vas en 64.» */
    static String queHaraBateria(String sentido, int nivel, int ahora, boolean cargando, Map<String, String> accion) {
        String cuando = nivel == 100 && "sube".equals(sentido) ? "cuando esté cargado del todo" : "cuando " + ("baja".equals(sentido) ? "baje" : "suba") + " a " + nivel + " %";
        String que = accion == null ? "Te aviso " + cuando : mayuscula(cuando) + ", " + accionDicha(accion, "");
        String extra = "sube".equals(sentido) && !cargando ? "; vas en " + ahora + " y no está cargando" : "; vas en " + ahora;
        return que + extra + ".";
    }

    // ── Ayudas ──────────────────────────────────────────────────────────────────
    /** «llamo a mamita» → «llamar a mamita»: lo que hará, dicho para «voy a …» y para la lista. */
    static String infinitivo(String hace) {
        return hace.replaceFirst("^llamo a ", "llamar a ").replaceFirst("^le escribo a ", "escribirle a ").replaceFirst("^abro ", "abrir ").replaceFirst("^pongo ", "poner ")
            .replaceFirst("^prendo ", "prender ").replaceFirst("^apago ", "apagar ").replaceFirst("^subo ", "subir ").replaceFirst("^bajo ", "bajar ").replaceFirst("^busco ", "buscar ")
            .replaceFirst("^te leo ", "leerte ").replaceFirst("^te pongo ", "ponerte ").replaceFirst("^toco ", "tocar ").replaceFirst("^te digo ", "decirte ").replaceFirst("^te doy ", "darte ");
    }


    static String limpiar(String r) {
        String t = (r == null ? "" : r).replaceAll("[,;:.]+", " ").replaceAll("\\s+", " ").trim();
        String antes;
        do {
            antes = t;
            String ll = Parecido.llano(t);
            Matcher x = Pattern.compile("^(?:" + PIDE_PROGRAMAR + "|por favor|porfa|y|e|que|a|para|de|el|la)(?: |$)").matcher(ll);
            if (x.find()) t = t.substring(Math.min(t.length(), x.end())).trim();
            ll = Parecido.llano(t);
            x = Pattern.compile("(?:^| )(?:por favor|porfa|porfis|pues|y|e|de|para|a)$").matcher(ll);
            if (x.find()) t = t.substring(0, x.start()).trim();
        } while (!t.equals(antes));
        String ll = Parecido.llano(t);
        for (String[] v : VERBOS) {
            if (ll.equals(v[0]) || ll.startsWith(v[0] + " ")) { t = v[1] + t.substring(v[0].length()); break; }
        }
        // «que me llames a…», «que le escribas a…»: lo que quiere es la acción
        t = t.replaceFirst("(?i)^(?:me |le )?(llames|escribas|mandes|envies|envíes|pongas|abras|prendas|apagues|subas|bajes|busques|leas)\\b",
            "$1").replaceFirst("(?i)^llames\\b", "llama").replaceFirst("(?i)^escribas\\b", "escríbele").replaceFirst("(?i)^(?:mandes|envies|envíes)\\b", "envíale")
            .replaceFirst("(?i)^pongas\\b", "pon").replaceFirst("(?i)^abras\\b", "abre").replaceFirst("(?i)^prendas\\b", "prende").replaceFirst("(?i)^apagues\\b", "apaga")
            .replaceFirst("(?i)^subas\\b", "sube").replaceFirst("(?i)^bajes\\b", "baja").replaceFirst("(?i)^busques\\b", "busca").replaceFirst("(?i)^leas\\b", "lee");
        return t.trim();
    }

    /** «a las 3:00 de la tarde», «a la 1:00» */
    static String horaConA(long cuando, TimeZone tz) { String h = Recordatorios.horaDicha(cuando, tz); return h.startsWith("a ") ? h : "a " + h; }

    private static int porDefecto(String parte) {
        switch (parte) {
            case "madrugada": return 5;
            case "manana": return 8;
            case "tarde": return 15;
            case "noche": return 20;
            default: return 12;
        }
    }

    private static String minutos(long ms) {
        long m = Math.max(1, Math.round(ms / 60000.0));
        return m == 1 ? "un minuto" : m + " minutos";
    }

    private static String mayuscula(String t) { return t.isEmpty() ? t : t.substring(0, 1).toUpperCase() + t.substring(1); }

    /** Los pasos planos de Ordenes como mapas. */
    static List<Map<String, String>> mapas(String json) {
        List<Map<String, String>> l = new ArrayList<>();
        if (json == null) return l;
        Matcher o = Pattern.compile("\\{([^{}]*)\\}").matcher(json);
        while (o.find()) {
            Map<String, String> m = new LinkedHashMap<>();
            Matcher kv = Pattern.compile("\"([^\"]+)\":(?:\"((?:[^\"\\\\]|\\\\.)*)\"|([0-9.]+|true|false))").matcher(o.group(1));
            while (kv.find()) m.put(kv.group(1), kv.group(2) != null ? kv.group(2).replace("\\\"", "\"").replace("\\\\", "\\") : kv.group(3));
            l.add(m);
        }
        return l;
    }
}
