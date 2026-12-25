package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Rutinas (0.5): un nombre («buenas noches», «modo clase») y una lista de pasos de los que Nexa ya sabe hacer. Java puro:
 * entiende cuándo se pide una, cómo se crea por voz y cómo se cuenta lo que hace. Se guardan en el teléfono (RutinasNexa).
 * Una rutina no envía mensajes, no llama, no publica y no toca ni escribe en otras apps.
 * Se prueba sin Android con pruebas/RutinasPrueba.java.
 */
final class Rutinas {
    private Rutinas() { }

    static final class R {
        String nombre = "", pasos = "[]";     // los pasos, como los arma Ordenes: [{"tipo":"brillo","nivel":"5"},…]
        boolean fabrica, vista;               // de fábrica (se puede restaurar) · ya se explicó y la persona dijo que sí
    }

    /** Lo único que puede ir dentro de una rutina. */
    static final String PERMITIDOS = "lectura|brillo|volumen|linterna|bloquear|ajuste|media|musica|abrir_app|alarma|temporizador|agenda|mensajes|info|ubicacion|navegar|inicio|video|buscar";
    /** Lo que nunca va en una rutina, para decirlo claro en vez de «no entendí». */
    private static final String ENVIA = "whatsapp|llamar|responder|publicar|publicar_subir|escribir|tocar|chat|emergencia|emergencia_contacto|apagar";
    static final int MAX_PASOS = 8;

    /** Las rutinas que hay ahora. Android las carga del teléfono al arrancar y cada vez que cambian (RutinasNexa). */
    static volatile List<R> cargadas = deFabrica();

    static List<R> deFabrica() {
        List<R> l = new ArrayList<>();
        l.add(nueva("buenas noches", "[{\"tipo\":\"brillo\",\"nivel\":\"5\"},{\"tipo\":\"volumen\",\"nivel\":\"0\"},{\"tipo\":\"linterna\",\"estado\":\"apagar\"},{\"tipo\":\"bloquear\"}]", true));
        l.add(nueva("buenos días", "[{\"tipo\":\"volumen\",\"nivel\":\"60\"},{\"tipo\":\"brillo\",\"nivel\":\"60\"},{\"tipo\":\"agenda\",\"dia\":\"hoy\"},{\"tipo\":\"mensajes\",\"modo\":\"resumen\"}]", true));
        return l;
    }

    static R nueva(String nombre, String pasos, boolean fabrica) { R r = new R(); r.nombre = nombre; r.pasos = pasos; r.fabrica = fabrica; return r; }

    // Otras formas de pedir las dos de fábrica
    private static final String[][] APODOS = {
        { "buenas noches", "(?:ya )?(?:me voy|voy|me fui|me toca irme) a (?:dormir|acostar|acostarme|la cama)|hora de dormir|hasta manana|a dormir|que descanses|modo noche|modo dormir" },
        { "buenos dias", "buen dia|ya me (?:desperte|levante)|ya (?:desperte|amanecio)|modo dia|modo manana" },
    };
    private static final String VERBO = "(?:activa|activar|activame|pon|ponme|poner|inicia|iniciar|ejecuta|ejecutar|haz|hazme|corre|lanza|prende|enciende|dale a|quiero|usa)";
    // Estas dos se buscan en la frase con su puntuación (solo sin tildes y en minúsculas), para no perder la coma que separa el nombre
    private static final Pattern CREA_A = Pattern.compile("^(?:cuando|siempre que|cada vez que|si)(?: yo)?(?: te)? (?:diga|digo|te diga|te digo|te hable de|pida|pido|te pida)[ ,:]+(.+)$");
    private static final Pattern CREA_B = Pattern.compile("^(?:crea|creame|crear|haz|hazme|guarda|guardame|agrega|agregame|arma|armame|quiero)(?: una)?(?: nueva)? rutina(?: nueva)?(?: (?:llamada|que se llame|con el nombre(?: de)?|de nombre|para|de))?[ ,:]+(.+)$");
    private static final Pattern BORRA = Pattern.compile("^(?:borra|borrame|elimina|eliminame|quita|quitame|olvida)(?: (?:la|el|mi))? (?:rutina|modo)(?: de)? (.+)$");
    private static final Pattern LISTA = Pattern.compile("^(?:(?:dime|cuales son|que|cuales|leeme|muestrame) )?(?:(?:mis|las|que) )?rutinas(?: (?:tengo|tienes|hay|te sabes|sabes|existen))?(?: guardadas)?$");
    private static final Pattern QUE_HACE = Pattern.compile("^(?:(?:dime|explicame|cuentame) )?(?:que hace|que es|para que sirve|como funciona|en que consiste)(?: (?:la rutina de|la rutina|el modo))? (.+)$");
    private static final Pattern AGREGA = Pattern.compile("^(?:agrega|agregale|anade|anadele|ponle|sumale|incluye|incluyele|mete|metele)(?: (?:a|en))?(?: (?:la rutina de|la rutina|el modo))?[ ,:]+(.+)$");
    private static final Pattern RESTAURA = Pattern.compile("^(?:restaura|restablece|devuelve|deja|vuelve) (?:las rutinas|la rutina|el modo|(?:a )?(?:dejar )?las rutinas)(?: de)?(?: (.+?))?(?: (?:de fabrica|como (?:estaban|estaba|venian|venia)|a como (?:estaban|venian)|originales?))?$");

    private static String json(String s) { return s.replace("\\", "\\\\").replace("\"", "\\\""); }

    // Sin tildes y en minúsculas, pero con su puntuación y del mismo largo
    private static String suave(String t) {
        return java.text.Normalizer.normalize(t == null ? "" : t, java.text.Normalizer.Form.NFD).replaceAll("\\p{M}+", "").toLowerCase(java.util.Locale.ROOT).replaceAll("[¿?¡!\"“”«»]", " ").replaceAll("\\s", " ");
    }

    static R buscar(String dicho) { return buscarEn(cargadas, dicho); }

    static R buscarEn(List<R> donde, String dicho) {
        String n = Parecido.llano(dicho).replaceAll("^(?:(?:la|el|mi) )?(?:rutina|modo)(?: de)? (?=.)", "");
        String completo = Parecido.llano(dicho);
        for (R r : donde) { String x = Parecido.llano(r.nombre); if (x.equals(completo) || x.equals(n) || x.equals("modo " + n)) return r; }
        for (String[] a : APODOS) if (completo.matches(a[1]) || n.matches(a[1]) || ("modo " + n).matches(a[1])) for (R r : donde) if (Parecido.llano(r.nombre).equals(a[0])) return r;
        return null;
    }

    // Mientras se arma una rutina, sus pasos se entienden sin mirar las rutinas (una rutina no llama a otra)
    private static final ThreadLocal<Boolean> armando = new ThreadLocal<>();

    /** La orden de rutinas que haya en la frase, como un paso en JSON, o null. `l`: la frase llana; `original`: con sus tildes. */
    static String entender(String l, String original) {
        if (Boolean.TRUE.equals(armando.get())) return null;
        if (LISTA.matcher(l).matches() && l.contains("rutinas") && !l.equals("rutinas guardadas")) return "{\"tipo\":\"rutinas\"}";
        Matcher x = RESTAURA.matcher(l);
        if (x.matches() && l.matches(".*\\b(?:fabrica|como estaban|como estaba|como venian|como venia|originales?)\\b.*")) return "{\"tipo\":\"rutinas_restaurar\"}";
        x = BORRA.matcher(l);
        if (x.matches()) {
            R r = buscar(x.group(1));
            // «quita el modo no molestar» no es una rutina: solo cuenta si existe o si dijo «rutina»
            if (r != null || l.matches(".*\\brutina\\b.*")) return "{\"tipo\":\"rutina_borrar\",\"nombre\":\"" + json(r != null ? r.nombre : x.group(1)) + "\"}";
        }
        x = QUE_HACE.matcher(l);
        if (x.matches()) { R r = buscar(x.group(1)); if (r != null) return "{\"tipo\":\"rutina_que\",\"nombre\":\"" + json(r.nombre) + "\"}"; }
        // Crear: «cuando diga modo clase, silencia y baja el brillo» · «crea una rutina modo clase que silencie y baje el brillo»
        String suave = suave(original);          // mismo largo que la original: los índices sirven en las dos
        x = CREA_A.matcher(suave);
        boolean b = false;
        if (!x.matches()) { x = CREA_B.matcher(suave); b = x.matches(); }
        if (x.matches()) {
            String resto = suave.length() == original.length() ? original.substring(x.start(1), x.end(1)) : x.group(1);
            String[] partes = partir(Parecido.llano(resto), resto);
            if (partes == null) return b ? "{\"tipo\":\"decir\",\"texto\":\"No entendí qué debe hacer la rutina. Dímelo así: «cuando diga modo clase, silencia y baja el brillo».\"}" : null;
            if (partes[1] == null) return "{\"tipo\":\"decir\",\"texto\":\"" + json(partes[2]) + "\"}";
            return "{\"tipo\":\"rutina_crear\",\"nombre\":\"" + json(partes[0]) + "\",\"pasos\":" + partes[1] + "}";
        }
        // Agregar pasos a una que ya existe: «agrégale a buenas noches una alarma a las 6»
        x = AGREGA.matcher(suave);
        if (x.matches()) {
            String restoO = suave.length() == original.length() ? original.substring(x.start(1), x.end(1)) : x.group(1), resto = Parecido.llano(restoO);
            for (R r : cargadas) {
                String n = Parecido.llano(r.nombre);
                if (!resto.startsWith(n + " ")) continue;
                // lo que sigue al nombre, con sus mayúsculas (el nombre de una app las necesita)
                String[] po = restoO.trim().split("\\s+");
                int k = n.split(" ").length;
                String que = (po.length > k ? String.join(" ", java.util.Arrays.copyOfRange(po, k, po.length)) : resto.substring(n.length() + 1)).replaceAll("(?i)^(?:(?:que|tambi[eé]n|adem[aá]s|y)[ ,]+)+", "");
                String pasos = pasosDe(que);
                if (pasos == null) pasos = pasosDe("pon " + que);
                if (pasos == null) return "{\"tipo\":\"decir\",\"texto\":\"No entendí qué agregarle a «" + json(r.nombre) + "». Dímelo así: «agrégale a " + json(r.nombre) + " que apague la linterna».\"}";
                String mal = prohibido(pasos);
                if (mal != null) return "{\"tipo\":\"decir\",\"texto\":\"" + json(mal) + "\"}";
                return "{\"tipo\":\"rutina_agregar\",\"nombre\":\"" + json(r.nombre) + "\",\"pasos\":" + pasos + "}";
            }
        }
        // Pedirla: su nombre a secas, o «activa…», «pon el modo…»
        R r = buscar(l);
        if (r == null) { x = Pattern.compile("^" + VERBO + "(?: (?:la|el|mi))?(?: (?:rutina|modo))?(?: de)? (.+)$").matcher(l); if (x.matches()) r = buscar(x.group(1)); }
        if (r == null) { x = Pattern.compile("^(?:nexa )?(.+?)(?: nexa)?$").matcher(l); if (x.matches() && !x.group(1).equals(l)) r = buscar(x.group(1)); }
        return r == null ? null : "{\"tipo\":\"rutina\",\"nombre\":\"" + json(r.nombre) + "\"}";
    }

    // «modo clase silencia y baja el brillo» → { "modo clase", pasos en JSON }. Si lo que sigue no es una orden, null;
    // si es una que no cabe en una rutina, { nombre, null, por qué }.
    private static String[] partir(String l, String original) {
        // Con coma o dos puntos, el nombre es lo de antes
        Matcher c = Pattern.compile("^(.{2,40}?)\\s*[,:]\\s*(.+)$").matcher(original);
        if (c.matches()) {
            String[] r = armar(c.group(1), c.group(2));
            if (r != null) return r;
        }
        String[] p = l.split(" ");
        String[] po = original.split("\\s+");
        for (int k = 1; k <= Math.min(5, p.length - 1); k++) {
            String nombre = String.join(" ", java.util.Arrays.copyOfRange(po.length == p.length ? po : p, 0, k));
            String resto = String.join(" ", java.util.Arrays.copyOfRange(po.length == p.length ? po : p, k, p.length));
            String[] r = armar(nombre, resto);
            if (r != null) return r;
        }
        return null;
    }

    private static String[] armar(String nombre, String resto) {
        String n = nombre.trim().replaceAll("^[«\"'“]+|[»\"'”,.:]+$", "").trim().toLowerCase(new java.util.Locale("es"));
        String r = resto.trim().replaceAll("(?i)^(?:(?:entonces|tu|tú|quiero que|que|haz|hagas|debes|vas a|para que|y que|para|haga|hace)\\s+)+", "");
        if (n.length() < 2 || Parecido.llano(n).matches("que|lo|eso|algo|nexa|la|el|rutina|modo")) return null;
        String pasos = pasosDe(r);
        if (pasos == null) return null;
        String mal = prohibido(pasos);
        return new String[] { n, mal == null ? pasos : null, mal };
    }

    /** Los pasos de una frase, como los arma Ordenes; null si no es una orden que Nexa haga sola (o si es otra rutina). */
    static String pasosDe(String frase) {
        String p;
        armando.set(true);
        try { p = Ordenes.entender(frase); } finally { armando.remove(); }
        if (p == null || !p.startsWith("[{")) return null;
        return p;
    }

    /** null si todos los pasos caben en una rutina; si no, la razón, dicha para la persona. */
    static String prohibido(String pasos) {
        List<Map<String, String>> l = leer(pasos);
        if (l.isEmpty()) return "No entendí qué debe hacer la rutina.";
        if (l.size() > MAX_PASOS) return "Eso es mucho para una sola rutina: caben hasta " + MAX_PASOS + " cosas.";
        for (Map<String, String> p : l) {
            String t = p.get("tipo");
            if (t == null) return "No entendí qué debe hacer la rutina.";
            if (t.matches(ENVIA)) return "Una rutina no envía mensajes, no llama, no publica y no apaga el celular: eso te lo hago cuando me lo pidas. Dímela otra vez sin esa parte.";
            if (!t.matches(PERMITIDOS)) return "Eso no lo puedo poner en una rutina todavía. Sirven cosas como el brillo, el volumen, la linterna, abrir una app, poner música o una alarma.";
        }
        return null;
    }

    // ── Leer los pasos (JSON plano, como lo escribe Ordenes) ────────────────────
    private static final Pattern PAR = Pattern.compile("\"([^\"]+)\"\\s*:\\s*(?:\"((?:[^\"\\\\]|\\\\.)*)\"|([^,}\\]]+))");

    static List<Map<String, String>> leer(String pasos) {
        List<Map<String, String>> l = new ArrayList<>();
        if (pasos == null) return l;
        Matcher o = Pattern.compile("\\{([^{}]*)\\}").matcher(pasos);
        while (o.find()) {
            Map<String, String> m = new LinkedHashMap<>();
            Matcher p = PAR.matcher(o.group(1));
            while (p.find()) m.put(p.group(1), p.group(2) != null ? p.group(2).replace("\\\"", "\"").replace("\\\\", "\\") : p.group(3).trim());
            if (!m.isEmpty()) l.add(m);
        }
        return l;
    }

    /** Une dos listas de pasos; «bloquear» siempre queda de último. */
    static String unir(String a, String b) {
        List<String> objetos = new ArrayList<>();
        String cierre = null;
        for (String s : new String[] { a, b }) {
            Matcher o = Pattern.compile("\\{[^{}]*\\}").matcher(s == null ? "" : s);
            while (o.find()) { if (o.group().contains("\"tipo\":\"bloquear\"")) cierre = o.group(); else objetos.add(o.group()); }
        }
        if (cierre != null) objetos.add(cierre);
        return "[" + String.join(",", objetos) + "]";
    }

    // ── Contar lo que hace ──────────────────────────────────────────────────────
    /** Un paso, dicho en infinitivo: «bajar el brillo al 5 por ciento», «bloquear el celular». */
    static String describir(Map<String, String> p) {
        String t = p.getOrDefault("tipo", ""), nivel = p.get("nivel"), dir = p.getOrDefault("direccion", "");
        switch (t) {
            case "brillo": return nivel != null ? ("0".equals(nivel) ? "poner el brillo al mínimo" : "poner el brillo al " + nivel + " por ciento") : (dir.startsWith("sub") ? "subir el brillo" : "bajar el brillo");
            case "volumen": return nivel != null ? ("0".equals(nivel) ? "dejar la música en silencio" : "poner el volumen al " + nivel + " por ciento") : (dir.startsWith("sub") ? "subir el volumen" : "bajar el volumen");
            case "linterna": return "apagar".equals(p.get("estado")) ? "apagar la linterna" : "encender la linterna";
            case "lectura": return p.containsKey("clara") ? ("no".equals(p.get("clara")) ? "apagar" : "encender") + " Lectura clara" : "cambiar el tamaño de mi letra";
            case "bloquear": return "bloquear el celular";
            case "ajuste": return ("apagar".equals(p.get("estado")) ? "apagar el " : "encender el ") + p.getOrDefault("cual", "ajuste");
            case "media": { String k = p.getOrDefault("tecla", ""); return "pausa".equals(k) ? "pausar la música" : "play".equals(k) ? "seguir la música" : "siguiente".equals(k) ? "pasar a la siguiente canción" : "volver a la canción anterior"; }
            case "musica": return p.get("texto") != null ? "poner " + p.get("texto") + (p.get("app") != null ? " en " + p.get("app") : "") : "poner música" + (p.get("app") != null ? " en " + p.get("app") : "");
            case "abrir_app": return "abrir " + p.getOrDefault("app", "una app");
            case "alarma": { int h = entero(p.get("hora"), 6), m = entero(p.get("minuto"), 0); return "poner una alarma a " + Ordenes.horaDicha(h, m); }
            case "temporizador": return "poner un temporizador de " + Ordenes.duracionDicha(entero(p.get("segundos"), 60));
            case "agenda": return "decirte qué tienes" + ("manana".equals(p.get("dia")) ? " mañana" : "hoy".equals(p.get("dia")) ? " hoy" : " pendiente");
            case "mensajes": return "decirte quién te escribió";
            case "info": { String q = p.getOrDefault("que", ""); return "decirte " + ("bateria".equals(q) ? "cuánta batería queda" : "hora".equals(q) ? "la hora" : "fecha".equals(q) ? "la fecha" : "cómo está el teléfono"); }
            case "ubicacion": return "decirte dónde estás";
            case "navegar": return "abrir la ruta a " + p.getOrDefault("destino", "tu destino");
            case "inicio": return "ir a la pantalla de inicio";
            case "video": return "poner " + p.getOrDefault("texto", "un video") + " en " + p.getOrDefault("app", "YouTube");
            case "buscar": return "buscar " + p.getOrDefault("texto", "") + (p.get("donde") != null ? " en " + p.get("donde") : "");
            default: return t;
        }
    }

    private static int entero(String s, int d) { try { return Integer.parseInt(s.trim()); } catch (Exception e) { return d; } }

    static String lista(List<String> cosas) {
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < cosas.size(); i++) s.append(i == 0 ? "" : i == cosas.size() - 1 ? " y " : ", ").append(cosas.get(i));
        return s.toString();
    }

    /** «Buenas noches» va a: poner el brillo al 5 por ciento, dejar la música en silencio, apagar la linterna y bloquear el celular. */
    static String queHace(R r) {
        List<String> c = new ArrayList<>();
        for (Map<String, String> p : leer(r.pasos)) c.add(describir(p));
        return "«" + mayuscula(r.nombre) + "» va a " + lista(c) + ".";
    }

    static String mayuscula(String s) { return s == null || s.isEmpty() ? "" : s.substring(0, 1).toUpperCase(new java.util.Locale("es")) + s.substring(1); }

    static String todas(List<R> l) {
        if (l.isEmpty()) return "No tienes rutinas. Crea una así: «cuando diga modo clase, silencia y baja el brillo».";
        List<String> n = new ArrayList<>();
        for (R r : l) n.add("«" + r.nombre + "»");
        return (l.size() == 1 ? "Tienes una rutina: " : "Tienes " + l.size() + " rutinas: ") + lista(n) + ". Pregúntame qué hace cualquiera, o crea otra así: «cuando diga modo clase, silencia y baja el brillo».";
    }

    /** Lo que se dice al terminar: cada cosa que hizo, en una sola frase. Lo que falló se dice al final. */
    static String resumen(String nombre, List<String> hechos, List<String> fallos) {
        StringBuilder s = new StringBuilder(mayuscula(nombre)).append(". ");
        for (String h : hechos) { String t = h.trim(); if (t.isEmpty()) continue; s.append(t).append(t.matches(".*[.?!»]$") ? " " : ". "); }
        if (!fallos.isEmpty()) { s.append(hechos.isEmpty() ? "No pude hacerla: " : "Esto no pude: "); for (String f : fallos) { String t = f.trim(); s.append(t).append(t.matches(".*[.?!»]$") ? " " : ". "); } }
        return s.toString().trim();
    }
}
