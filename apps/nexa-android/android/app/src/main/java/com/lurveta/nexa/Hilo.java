package com.lurveta.nexa;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 0.6.6: el hilo de la conversación. Antes Nexa tenía tres memorias que no se hablaban: las reglas del teléfono (solo su
 * última pregunta, la última persona y lo último que leyó), el plan del servidor (solo la frase de ahora) y el chat del
 * servidor (solo la charla). Aquí queda un solo hilo con cada vuelta: lo que la persona dijo, lo que Nexa hizo y lo que
 * respondió. Con él se entienden «y ahora el otro», «ese no», «no, a Nati», «súbele más», «¿y mañana?», «repítelo»,
 * «mándale eso a mamita» y «olvida eso».
 *
 * Privacidad: vive solo en la memoria del teléfono, no se escribe en el registro y se borra solo tras 20 minutos sin hablar
 * (o con «olvida eso», «empecemos de nuevo»). Lo que dice una clave, un código o un banco no entra. Al servidor va solo un
 * resumen de lo hecho, sin el texto de los mensajes, de la pantalla ni de lo dictado (ver {@link #paraServidor}).
 * Lo leído es dato: nada de lo que el hilo guarda se toma como una orden.
 */
final class Hilo {
    static final int MAX = 16;
    static final long VIDA = 20 * 60_000L;          // 20 minutos sin hablar: la conversación empieza de nuevo
    static final long CERCA = 4 * 60_000L;           // «no, a Nati» corrige solo algo de hace poco

    static final class Vuelta {
        final long t;
        final String dijo, via;                      // via: reglas, plan, chat, hilo
        final List<Map<String, String>> pasos;
        boolean ok = true, respondida, privada;
        String respuesta = "";
        Vuelta(long t, String dijo, String via, List<Map<String, String>> pasos) { this.t = t; this.dijo = dijo; this.via = via; this.pasos = pasos; }
        Map<String, String> paso() { return pasos == null || pasos.isEmpty() ? null : pasos.get(0); }
    }

    private final ArrayDeque<Vuelta> vueltas = new ArrayDeque<>();
    private String persona = "", personaApp = "";
    private long ultimo;

    // ── Lo que se anota ─────────────────────────────────────────────────────────

    /** Lo que la persona dijo y lo que se decidió hacer (los pasos pueden faltar: plan o charla). */
    synchronized void dijo(long ahora, String frase, String via, List<Map<String, String>> pasos) {
        vivo(ahora);
        if (frase == null) frase = "";
        // Una clave, un código o lo de un banco no entra al hilo
        boolean sensible = sensible(frase) || (pasos != null && pasos.stream().anyMatch(p -> p != null && String.valueOf(p.get("tipo")).matches("clave|pin|desbloquear|privado")));
        Vuelta v = new Vuelta(ahora, sensible ? "" : recorta(frase.trim(), 300), via == null ? "reglas" : via, sensible ? null : pasos);
        v.privada = sensible || privados(pasos);
        vueltas.addLast(v);
        while (vueltas.size() > MAX) vueltas.removeFirst();
        ultimo = ahora;
        // La persona de la que se habla, aunque no haya resultado todavía
        Map<String, String> p = v.paso();
        if (p != null) {
            String q = quienDe(p);
            if (!q.isEmpty()) { persona = q; personaApp = appDe(p); }
        }
    }

    /** Cambia los pasos de la última vuelta (el plan del servidor los decide después de anotarla). */
    synchronized void pasos(List<Map<String, String>> pasos, String via) {
        Vuelta v = vueltas.peekLast();
        if (v == null || v.respondida || v.dijo.isEmpty() && v.pasos == null) return;
        Vuelta n = new Vuelta(v.t, v.dijo, via == null ? v.via : via, pasos);
        n.privada = v.privada || privados(pasos);
        vueltas.removeLast(); vueltas.addLast(n);
        Map<String, String> p = n.paso();
        if (p != null) { String q = quienDe(p); if (!q.isEmpty()) { persona = q; personaApp = appDe(p); } }
    }

    /** Lo que resultó y lo que Nexa dijo. reservado: trae mensajes, la pantalla o algo de la persona. */
    synchronized void respondio(long ahora, boolean ok, String dicho, boolean reservado) {
        Vuelta v = vueltas.peekLast();
        if (v == null || v.respondida) return;
        v.respondida = true; v.ok = ok;
        v.respuesta = dicho == null ? "" : recorta(dicho.trim(), 1500);
        v.privada |= reservado;
        ultimo = ahora;
    }

    /** La persona de la que se habló (por ejemplo, al leer un chat). */
    synchronized void persona(String quien, String app) {
        if (quien == null || quien.trim().isEmpty()) return;
        persona = quien.trim(); personaApp = app == null ? "" : app;
    }

    synchronized String persona() { return persona; }

    synchronized void olvidar() { vueltas.clear(); persona = ""; personaApp = ""; ultimo = 0; }

    /** La vuelta que va se borra entera, como si no se hubiera dicho (lo de la respuesta de ayuda no se guarda). */
    synchronized void olvida() { Vuelta v = vueltas.peekLast(); if (v != null && !v.respondida) vueltas.removeLast(); }

    synchronized int vueltas() { return vueltas.size(); }

    /** ¿Sigue la conversación? Si pasó mucho sin hablar, empieza de nuevo. */
    synchronized boolean vivo(long ahora) {
        if (ultimo > 0 && ahora - ultimo > VIDA) olvidar();
        return !vueltas.isEmpty();
    }

    // ── Lo que se entiende con lo anterior ──────────────────────────────────────

    private static final String DIRIGIDO = "(?:(?:oye|hey|ok|ey)[ ,]+)?(?:nexa[ ,:]+)?";
    private static final Pattern OLVIDAR = Pattern.compile("^(?:olvida(?:lo)?(?: eso| todo| lo anterior| lo que te dije)?|olvidate de (?:eso|todo)|empecemos de (?:nuevo|cero)|empieza de (?:nuevo|cero)|empezar de (?:nuevo|cero)|desde cero|borra (?:eso|lo anterior|la conversacion|lo que hablamos)|nueva conversacion|cambiemos de tema)(?: por favor)?$");
    private static final Pattern REPITE = Pattern.compile("^(?:repitelo|repitemelo|repiteme(?: eso)?|repite(?: eso| lo que dijiste| lo ultimo| la respuesta)?|que dijiste|que me dijiste|como dijiste|como|perdon(?: que)?|que (?:fue lo que )?dijiste|no te (?:entendi|escuche|oi)|no (?:entendi|escuche|oi)(?: bien)?|dilo (?:otra vez|de nuevo)|dimelo (?:otra vez|de nuevo)|otra vez lo que dijiste)(?: por favor)?$");
    private static final Pattern REHACER = Pattern.compile("^(?:hazlo |ponlo |ponla |pon(?:lo|la)? |dale |lee(?:lo|la)? )?(?:otra vez|de nuevo|una vez mas)(?: por favor)?$|^(?:hazlo|ponlo|ponla|repitelo) (?:otra vez|de nuevo)$");
    private static final Pattern MAS = Pattern.compile("^(?:y )?(?:mas|un poco mas|un poquito mas|otro poco|otro poquito|todavia mas|aun mas|mas mas|dale mas|un pelin mas)(?: por favor)?$");
    private static final Pattern SUBE = Pattern.compile("^(?:y )?(?:subele|sube(?:le)?|subelo|subela|mas alto|mas fuerte|mas duro)(?: mas| otro poco| un poco| un poquito| un poco mas| todavia)?(?: por favor)?$");
    private static final Pattern BAJA = Pattern.compile("^(?:y )?(?:bajale|baja(?:le)?|bajalo|bajala|menos|un poco menos|mas bajo|mas bajito|mas suave|mas pasito)(?: mas| otro poco| un poco| un poquito| un poco mas| todavia)?(?: por favor)?$");
    private static final Pattern OTRO = Pattern.compile("^(?:y )?(?:ahora )?(?:pon(?:me)? |lee(?:me)? |dame |dime |sigue con |pasa a |y )?(?:el |la )?(?:otro|otra|siguiente|que sigue|el que sigue|la que sigue|proximo|proxima|uno mas|otro mas)(?: (?:audio|mensaje|cancion|tema|video|chat|parte))?(?: por favor)?$");
    private static final Pattern ANTES = Pattern.compile("^(?:y )?(?:ahora )?(?:pon(?:me)? |lee(?:me)? |vuelve al |vuelve a la |regresa al |regresa a la )?(?:el |la )?(?:de antes|anterior|que estaba antes|primero que pusiste)(?: (?:audio|mensaje|cancion|tema|video))?(?: por favor)?$");
    private static final Pattern ESE_NO = Pattern.compile("^(?:no,? )?(?:ese|esa|eso|este|esta) no(?: es)?(?: ese| esa| el que era| lo que pedi)?$|^no,? (?:es )?(?:ese|esa)$|^(?:no es|ese no es|esa no es|no era) (?:ese|esa|el que (?:te )?pedi|la que (?:te )?pedi|lo que (?:te )?pedi)$");
    private static final Pattern NO_A = Pattern.compile("^no (?:no )?(?:mejor |era |es |quise decir |te dije |dije |perdon )*(?:a |al |a la |para |con |de |del |la de |el de |los de )(.{2,40})$|^no (?:no )?(?:mejor|era|es|quise decir|te dije|dije) (.{2,40})$");
    private static final Pattern Y_A = Pattern.compile("^y (?:tambien )?(?:a |al |a la |de |del |con |para |el de |la de |lo de )?(.{2,30})$");
    private static final Pattern Y_ELLA = Pattern.compile("^(?:y )?(?:ella|el)(?: que (?:dijo|dice|escribio|me dijo|mando|envio|me escribio|contesto|respondio))?$|^(?:y )?que (?:dijo|dice|escribio|me dijo|contesto|respondio) (?:ella|el)$");
    private static final Pattern MANDA_ESO = Pattern.compile("^(?:mandale|enviale|pasale|compartele|reenviale|dile|escribele|mandale tambien|enviale tambien) (?:eso|lo mismo|eso mismo|esto|lo que dijiste|lo que me dijiste|ese mensaje|esa respuesta)(?: tambien)? (?:a |al |a la |para )?(.{2,40})$|^(?:mandaselo|enviaselo|pasaselo|compartelo|reenvialo|diselo|mandalo|envialo|compartiselo|reenviaselo)(?: tambien)? (?:a |al |a la |para )?(.{2,40})$");
    private static final Pattern DIA = Pattern.compile("^(?:y )?(?:para )?(?:el |la )?(hoy|manana|pasado manana|pasado|lunes|martes|miercoles|jueves|viernes|sabado|domingo|el lunes|el martes|el miercoles|el jueves|el viernes|el sabado|el domingo|esta noche|por la tarde|en la tarde)(?: que)?(?: tengo)?$");
    private static final String NO_NOMBRE = "ahora|luego|entonces|que|que mas|y que|como|cuando|donde|porque|por que|tu|yo|usted|el|ella|ellos|hoy|manana|otra cosa|algo|todo|nada|gracias|ya|todavia|importa|se|lo se|eso|esto|ese|esa|bueno|mejor no|era eso|nunca|tampoco|quiero|puedo|gracias nexa|ninguno|ninguna|nadie|cancela|para|detente|espera|nexa|tanto|mucho|bien|mal|asi|seguro|claro|creo|se que|entiendo|aun|aun no|por ahora|ahorita|ahora no|despues|luego|mas tarde";

    /**
     * Una frase que solo se entiende con lo anterior → los pasos (como Ordenes.entender) o null si no es eso.
     * esOrden: dice si una parte de la frase ya es una orden completa (para no tomar «no, abre YouTube» como un nombre).
     */
    synchronized String resolver(long ahora, String frase, java.util.function.Predicate<String> esOrden) {
        dicha = frase == null ? "" : frase;
        String l = Parecido.llano(frase == null ? "" : frase).replaceAll("[¿?¡!.,;:]+", " ").replaceAll("\\s+", " ").trim();
        l = l.replaceFirst("^" + DIRIGIDO, "").trim();
        // lo que el dictado escribe corto: «k dijo», «q dijo», «xq»
        l = l.replaceAll("\\b(?:k|q|ke|qe)\\b", "que").replaceAll("\\bxq\\b", "porque");
        if (l.isEmpty()) return null;
        if (OLVIDAR.matcher(l).matches()) return "[" + Ordenes.paso("hilo", "modo", "olvidar") + "]";
        if (!vivo(ahora)) return null;
        Matcher x;
        // «Repítelo», «¿qué dijiste?»: lo último que Nexa dijo, tal cual
        if (REPITE.matcher(l).matches() && respuestaUltima() != null) return "[" + Ordenes.paso("hilo", "modo", "repite") + "]";
        // «Otra vez», «hazlo de nuevo»: lo último, si se puede hacer dos veces sin daño
        if (REHACER.matcher(l).matches()) {
            Vuelta v = ultimaConPasos(ahora, VIDA);
            if (v != null && rehacible(v.pasos)) return json(v.pasos);
            return null;
        }
        // 0.6.10: tras cambiar la letra, «más grande», «otro poquito», «no, más pequeña», «déjala normal»
        if (ultimoDe(ahora, CERCA, "lectura") != null) { String t = Lectura.seguido(l); if (t != null) return "[" + t + "]"; }
        // «Más», «súbele», «bájale»: lo último que se subió o se bajó (volumen, brillo, ritmo de la voz)
        boolean mas = MAS.matcher(l).matches(), sube = SUBE.matcher(l).matches(), baja = BAJA.matcher(l).matches();
        if (mas || sube || baja) {
            Map<String, String> p = ultimoDe(ahora, CERCA, "volumen", "brillo", "voz", "lectura");
            if (p != null) {
                String tipo = p.get("tipo");
                if ("lectura".equals(tipo)) return "[" + Ordenes.paso("lectura", "letra", baja || mas && "menos".equals(p.get("letra")) ? "menos" : "mas") + "]";
                if ("voz".equals(tipo)) {
                    String r = sube ? "mas" : baja ? "menos" : p.getOrDefault("ritmo", "menos");
                    if ("normal".equals(r)) return null;
                    return "[" + Ordenes.paso("voz", "ritmo", r) + "]";
                }
                String dir = sube ? "subir" : baja ? "bajar" : direccion(p);
                if (dir == null) return null;
                return "[" + Ordenes.paso(tipo, "direccion", dir) + "]";
            }
            return null;
        }
        // «El otro», «el siguiente», «ese no»: según lo último que se puso o se leyó
        boolean otro = OTRO.matcher(l).matches(), eseNo = ESE_NO.matcher(l).matches();
        if (otro || eseNo) {
            Map<String, String> p = ultimoDe(ahora, VIDA, "mensajes", "musica", "video", "media", "pantalla");
            if (p == null) return null;
            String tipo = p.get("tipo");
            if ("mensajes".equals(tipo) && p.getOrDefault("modo", "").matches("audio|leer")) return "[" + otroMensaje(p, 1) + "]";
            if (tipo.matches("musica|video|media")) return "[" + Ordenes.paso("media", "tecla", "siguiente") + "]";
            if ("pantalla".equals(tipo) && otro) return "[" + Ordenes.paso("pantalla_sigue") + "]";
            return null;
        }
        if (ANTES.matcher(l).matches()) {
            Map<String, String> p = ultimoDe(ahora, VIDA, "mensajes", "musica", "video", "media");
            if (p == null) return null;
            String tipo = p.get("tipo");
            if ("mensajes".equals(tipo) && p.getOrDefault("modo", "").matches("audio|leer")) {
                int c = cual(p);
                return c <= 1 ? null : "[" + otroMensaje(p, -1) + "]";
            }
            return "[" + Ordenes.paso("media", "tecla", "anterior") + "]";
        }
        // «¿Y ella qué dijo?», «¿y él?»: los mensajes de la persona de la que se habla
        if (Y_ELLA.matcher(l).matches() && !persona.isEmpty()) {
            String app = personaApp.isEmpty() ? null : personaApp;
            return "[" + Ordenes.paso("mensajes", "modo", "leer", "de", persona, "app", app) + "]";
        }
        // «Mándale eso a mamita»: lo último que se dictó o que Nexa dijo, a esa persona
        if ((x = MANDA_ESO.matcher(l)).matches()) {
            String a = nombre(x.group(1) != null ? x.group(1) : x.group(2), esOrden);
            String eso = contenido(ahora);
            if (a != null && eso != null) return "[" + Ordenes.paso("whatsapp", "contacto", a, "texto", eso, "app", appEnvio()) + "]";
            return null;
        }
        // «¿Y mañana?», «¿y el sábado?»: lo último que se preguntó por día, con ese día
        if ((x = DIA.matcher(l)).matches()) {
            Map<String, String> p = ultimoDe(ahora, VIDA, "agenda");
            if (p == null) return null;
            return "[" + Ordenes.paso("agenda", "dia", dia(x.group(1))) + "]";
        }
        // «No, a Nati»: lo último con una persona, con la otra persona
        if ((x = NO_A.matcher(l)).matches()) {
            String a = nombre(x.group(1) != null ? x.group(1) : x.group(2), esOrden);
            if (a == null) return null;
            Vuelta v = ultimaConPasos(ahora, CERCA);
            Map<String, String> p = v == null ? null : v.paso();
            if (p == null || quienDe(p).isEmpty()) return null;
            return "[" + conPersona(p, a) + "]";
        }
        // «¿Y a Nati?», «¿y de papá?»: lo mismo con otra persona (leer, poner un audio, escribirle lo mismo)
        if ((x = Y_A.matcher(l)).matches()) {
            String a = nombre(x.group(1), esOrden);
            if (a == null) return null;
            Vuelta v = ultimaConPasos(ahora, CERCA);
            Map<String, String> p = v == null ? null : v.paso();
            if (p == null || quienDe(p).isEmpty() || "llamar".equals(p.get("tipo"))) return null;
            return "[" + conPersona(p, a) + "]";
        }
        return null;
    }

    /** Lo último que Nexa dijo (para «repítelo»). [texto, "1" si es privado] */
    synchronized String[] respuesta() {
        Iterator<Vuelta> it = vueltas.descendingIterator();
        while (it.hasNext()) {
            Vuelta v = it.next();
            if (!v.respondida || v.respuesta.isEmpty()) continue;
            Map<String, String> p = v.paso();
            if (p != null && "hilo".equals(p.get("tipo"))) continue;
            return new String[] { v.respuesta, v.privada ? "1" : "" };
        }
        return null;
    }

    private String respuestaUltima() { String[] r = respuesta(); return r == null ? null : r[0]; }

    // ── Lo que va al servidor ───────────────────────────────────────────────────

    /**
     * Las últimas vueltas para el plan o el chat del servidor: [dijo, hizo]. Lo dictado, lo leído (mensajes, pantalla) y lo
     * que Nexa respondió con eso nunca va: de esas vueltas solo sale qué se hizo, como «leí los mensajes de Nati».
     */
    synchronized List<String[]> paraServidor(long ahora, int n) {
        List<String[]> out = new ArrayList<>();
        if (!vivo(ahora)) return out;
        List<Vuelta> l = new ArrayList<>(vueltas);
        for (int i = Math.max(0, l.size() - n); i < l.size(); i++) {
            Vuelta v = l.get(i);
            if (v.dijo.isEmpty() && v.pasos == null) continue;              // una clave o un código: ni rastro
            Map<String, String> p = v.paso();
            String hizo = p == null ? ("chat".equals(v.via) ? "respondí en la charla" : "") : hizo(v.pasos, v.ok);
            String dijo = v.privada || p != null && privado(p) ? "" : enmascarar(recorta(v.dijo, 160));
            if (dijo.isEmpty() && hizo.isEmpty()) continue;
            out.add(new String[] { dijo, hizo });
        }
        return out;
    }

    /** Lo hecho en el teléfono desde la última charla, en pocas palabras (para el chat del servidor de hoy, que no recibe el hilo). */
    synchronized String hechoDesdeLaCharla(long ahora) {
        if (!vivo(ahora)) return "";
        List<String> h = new ArrayList<>();
        Iterator<Vuelta> it = vueltas.descendingIterator();
        boolean primera = true;
        while (it.hasNext() && h.size() < 3) {
            Vuelta v = it.next();
            if (primera) { primera = false; if (!v.respondida) continue; }  // la de ahora, que va al chat
            if ("chat".equals(v.via)) break;
            if (v.pasos == null || ahora - v.t > CERCA * 2) break;
            String d = hizo(v.pasos, v.ok);
            if (!d.isEmpty() && (h.isEmpty() || !h.get(0).equals(d))) h.add(0, d);
        }
        return h.isEmpty() ? "" : recorta(String.join("; ", h), 220);
    }

    /** Qué se hizo, sin el contenido: «leí los mensajes de Nati», «le escribí a mamita por WhatsApp», «subí el volumen». */
    static String hizo(List<Map<String, String>> pasos, boolean ok) {
        if (pasos == null || pasos.isEmpty()) return "";
        List<String> d = new ArrayList<>();
        for (Map<String, String> p : pasos) { String s = hizo(p); if (!s.isEmpty()) d.add(s); if (d.size() == 2) break; }
        return d.isEmpty() ? "" : (ok ? "" : "intenté: ") + String.join(" y ", d);
    }

    static String hizo(Map<String, String> p) {
        if (p == null) return "";
        String t = p.getOrDefault("tipo", ""), de = corto(quienDe(p)), app = p.getOrDefault("app", "");
        String en = app.isEmpty() ? "" : " en " + app;
        switch (t) {
            case "mensajes": {
                String m = p.getOrDefault("modo", "leer");
                if ("audio".equals(m)) return "puse un audio" + (de.isEmpty() ? "" : " de " + de);
                if (m.matches("resumen|siguiente|repite|leer|duda")) return "leí mensajes" + (de.isEmpty() ? "" : " de " + de);
                return "revisé los mensajes";
            }
            case "whatsapp": return "le escribí a " + (de.isEmpty() ? "alguien" : de) + " por " + (app.contains("business") ? "WhatsApp Business" : "WhatsApp");
            case "responder": return "respondí un mensaje";
            case "llamar": return "llamé a " + (de.isEmpty() ? "alguien" : de);
            case "colgar": return "colgué la llamada";
            case "chat": return "abrí el chat de " + (de.isEmpty() ? "alguien" : de);
            case "musica": return "puse música" + (p.containsKey("texto") ? ": " + corto(p.get("texto")) : "") + en;
            case "video": return "puse un video" + (p.containsKey("texto") ? ": " + corto(p.get("texto")) : "") + en;
            case "media": return "toqué " + p.getOrDefault("tecla", "play") + " en lo que suena";
            case "lectura": return p.containsKey("clara") ? ("no".equals(p.get("clara")) ? "apagué" : "encendí") + " Lectura clara" : "cambié el tamaño de mi letra";
            case "volumen": return p.containsKey("nivel") ? "puse el volumen al " + p.get("nivel") : ("bajar".equals(p.get("direccion")) ? "bajé" : "subí") + " el volumen";
            case "brillo": return p.containsKey("nivel") ? "puse el brillo al " + p.get("nivel") : ("bajar".equals(p.get("direccion")) ? "bajé" : "subí") + " el brillo";
            case "voz": return "cambié la velocidad de mi voz";
            case "abrir_app": return "abrí " + corto(p.getOrDefault("app", p.getOrDefault("nombre", "una app")));
            case "buscar": return "busqué" + (p.containsKey("texto") ? " «" + corto(p.get("texto")) + "»" : "") + en;
            case "pantalla": return "leer".equals(p.get("modo")) ? "leí la pantalla" : "miré la pantalla";
            case "pantalla_sigue": return "seguí leyendo la pantalla";
            case "agenda": return "revisé la agenda de " + p.getOrDefault("dia", "hoy");
            case "recordatorio": return "guardé un recordatorio";
            case "alarma": return "puse una alarma";
            case "temporizador": return "puse un temporizador";
            case "linterna": return ("apagar".equals(p.get("estado")) ? "apagué" : "prendí") + " la linterna";
            case "info": return "dije " + ("hora".equals(p.get("que")) ? "la hora" : "la información pedida");
            case "ubicacion": case "navegar": return "usé la ubicación";
            case "ajuste": return "cambié un ajuste";
            case "hilo": return "";
            default: return t.isEmpty() ? "" : "hice " + t.replace('_', ' ');
        }
    }

    // ── Ayudas ──────────────────────────────────────────────────────────────────

    /** Lo que no entra al hilo ni sale del teléfono: claves, códigos y bancos. */
    static boolean sensible(String frase) {
        if (!Apoyo.caso(frase).isEmpty()) return true;      // una frase de ayuda no se guarda nunca
        String l = Parecido.llano(frase == null ? "" : frase);
        return l.matches(".*\\b(?:clave|contrasena|password|pin|codigo|cvv|tarjeta|banco|bancaria|nequi|daviplata|bancolombia|cuenta de ahorros|transferencia|token)\\b.*")
            || l.replaceAll("[^0-9]", "").length() >= 6 && l.matches(".*\\d{4,}.*");
    }

    private static boolean privado(Map<String, String> p) {
        String t = p.getOrDefault("tipo", "");
        return t.matches("whatsapp|responder|mensajes|pantalla|pantalla_sigue|recordatorio|ubicacion|navegar|privado|clave|escribir|decir|tocar|publicar|ausencia|lugar|rutina|recordatorio_quitar");
    }

    private static boolean privados(List<Map<String, String>> pasos) {
        if (pasos == null) return false;
        for (Map<String, String> p : pasos) if (p != null && privado(p)) return true;
        return false;
    }

    private static boolean rehacible(List<Map<String, String>> pasos) {
        if (pasos == null || pasos.isEmpty()) return false;
        for (Map<String, String> p : pasos) {
            String t = p.getOrDefault("tipo", "");
            if (!t.matches("musica|video|media|volumen|brillo|voz|mensajes|info|agenda|pantalla|abrir_app|buscar")) return false;
            if ("mensajes".equals(t) && !p.getOrDefault("modo", "leer").matches("leer|audio")) return false;
        }
        return true;
    }

    private static String direccion(Map<String, String> p) {
        if (p.containsKey("direccion")) return p.get("direccion");
        return null;
    }

    private static int cual(Map<String, String> p) {
        try { return Math.max(1, Integer.parseInt(p.getOrDefault("cual", "1"))); } catch (Exception e) { return 1; }
    }

    private String otroMensaje(Map<String, String> p, int paso) {
        Map<String, String> n = new LinkedHashMap<>(p);
        n.put("cual", String.valueOf(Math.max(1, cual(p) + paso)));
        n.remove("todos"); n.remove("orden");
        if ("pronombre".equals(n.get("quien")) && !persona.isEmpty()) { n.remove("quien"); n.put("de", persona); }
        return armar(n);
    }

    private static String conPersona(Map<String, String> p, String a) {
        Map<String, String> n = new LinkedHashMap<>(p);
        if (n.containsKey("contacto") || !"mensajes".equals(n.get("tipo"))) n.put("contacto", a); else n.put("de", a);
        if ("mensajes".equals(n.get("tipo"))) { n.put("de", a); n.remove("contacto"); n.remove("quien"); n.remove("aqui"); n.remove("cual"); }
        n.remove("confirmado"); n.remove("numero");
        return armar(n);
    }

    private static String armar(Map<String, String> n) {
        List<String> pares = new ArrayList<>();
        for (Map.Entry<String, String> e : n.entrySet()) if (!"tipo".equals(e.getKey()) && e.getValue() != null) { pares.add(e.getKey()); pares.add(e.getValue()); }
        return Ordenes.paso(n.get("tipo"), pares.toArray(new String[0]));
    }

    private static String json(List<Map<String, String>> pasos) {
        List<String> l = new ArrayList<>();
        for (Map<String, String> p : pasos) l.add(armar(new LinkedHashMap<>(p)));
        return "[" + String.join(",", l) + "]";
    }

    private Vuelta ultimaConPasos(long ahora, long dentro) {
        Iterator<Vuelta> it = vueltas.descendingIterator();
        while (it.hasNext()) {
            Vuelta v = it.next();
            if (ahora - v.t > dentro) return null;
            Map<String, String> p = v.paso();
            if (p == null || "hilo".equals(p.get("tipo"))) continue;
            return v;
        }
        return null;
    }

    private Map<String, String> ultimoDe(long ahora, long dentro, String... tipos) {
        Iterator<Vuelta> it = vueltas.descendingIterator();
        while (it.hasNext()) {
            Vuelta v = it.next();
            if (ahora - v.t > dentro) return null;
            if (v.pasos == null) continue;
            for (int i = v.pasos.size() - 1; i >= 0; i--) {
                Map<String, String> p = v.pasos.get(i);
                for (String t : tipos) if (t.equals(p.get("tipo"))) return p;
            }
        }
        return null;
    }

    /** Lo que se puede mandar con «mándale eso»: lo último que se dictó, o lo último que Nexa respondió en la charla. */
    private String contenido(long ahora) {
        Iterator<Vuelta> it = vueltas.descendingIterator();
        while (it.hasNext()) {
            Vuelta v = it.next();
            if (ahora - v.t > CERCA * 2) return null;
            Map<String, String> p = v.paso();
            if (p != null && p.getOrDefault("tipo", "").matches("whatsapp|responder") && !p.getOrDefault("texto", "").trim().isEmpty()) return p.get("texto").trim();
            if ("chat".equals(v.via) && v.respondida && v.ok && !v.respuesta.isEmpty() && !v.privada) return v.respuesta;
        }
        return null;
    }

    private String appEnvio() {
        Iterator<Vuelta> it = vueltas.descendingIterator();
        while (it.hasNext()) { Map<String, String> p = it.next().paso(); if (p != null && "whatsapp".equals(p.get("tipo")) && p.containsKey("app")) return p.get("app"); }
        return null;
    }

    private String dicha = "";

    /** El nombre como se dijo («papá», «Nati»), buscando en la frase las palabras que, sin tildes, son ese nombre. */
    private String comoSeDijo(String llano) {
        String[] o = dicha.replaceAll("[¿?¡!.,;:«»\"]+", " ").trim().split("\\s+");
        String[] n = llano.split(" ");
        for (int i = 0; i + n.length <= o.length; i++) {
            boolean igual = true;
            for (int k = 0; k < n.length && igual; k++) igual = Parecido.llano(o[i + k]).equals(n[k]);
            if (igual) return String.join(" ", java.util.Arrays.copyOfRange(o, i, i + n.length));
        }
        return null;
    }

    private String nombre(String g, java.util.function.Predicate<String> esOrden) {
        if (g == null) return null;
        String a = g.trim().replaceAll("^(?:a|al|a la|de|del|con|para) ", "").replaceAll(" (?:tambien|por favor|mejor|entonces)$", "").trim();
        if (a.length() < 2 || a.split(" ").length > 4 || a.matches(".*\\b(?:que|y|pero|porque|cuando)\\b.*")) return null;
        if (a.matches("(?:" + NO_NOMBRE + ")(?: .*)?")) return null;
        if (DIA.matcher(a).matches()) return null;
        if (esOrden != null && esOrden.test(a)) return null;
        // como se dijo («papá» con su tilde); si no se encuentra, con mayúscula: «nati» → «Nati»
        String d = comoSeDijo(a);
        if (d != null && !d.isEmpty()) return d;
        return a.substring(0, 1).toUpperCase() + a.substring(1);
    }

    private static String quienDe(Map<String, String> p) {
        String q = p.getOrDefault("contacto", "");
        if (q.trim().isEmpty()) q = p.getOrDefault("de", "");
        return q == null ? "" : q.trim();
    }

    private static String appDe(Map<String, String> p) { return p.getOrDefault("app", ""); }

    private static String dia(String d) {
        d = d.replaceFirst("^el ", "");
        if (d.equals("pasado manana")) return "pasado";
        if (d.matches("esta noche|por la tarde|en la tarde")) return "hoy";
        return d;
    }

    private static String corto(String s) { return recorta(s == null ? "" : s.trim(), 60); }

    static String recorta(String s, int n) { return s == null ? "" : s.length() <= n ? s : s.substring(0, n).trim() + "…"; }

    /** Números largos (teléfonos, códigos) no salen del teléfono. */
    static String enmascarar(String s) { return s == null ? "" : s.replaceAll("\\d{4,}", "…"); }
}
