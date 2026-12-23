package com.lurveta.nexa;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Lo del alma (punto 32) que no necesita Android: leer las frases, saber la situación, llenar los datos y escoger sin repetir. */
final class AlmaFrases {
    private AlmaFrases() { }

    static Map<String, List<String>> leer(InputStream in) throws java.io.IOException {
        Map<String, List<String>> m = new LinkedHashMap<>();
        BufferedReader r = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8));
        String linea; List<String> ahora = null;
        while ((linea = r.readLine()) != null) {
            linea = linea.trim();
            if (linea.isEmpty() || linea.startsWith("#")) continue;
            if (linea.startsWith("[")) {
                int f = linea.indexOf(']');
                ahora = new ArrayList<>();
                m.put(linea.substring(1, f).trim(), ahora);
            } else if (ahora != null) ahora.add(linea);
        }
        return m;
    }

    // ── Qué situación es, y con qué datos ─────────────────────────────────────────────────
    private static final Pattern VOLUMEN = Pattern.compile("^(Subí|Bajé) el volumen al (\\d{1,3}) por ciento$"),
        BRILLO = Pattern.compile("^(Subí|Bajé) el brillo al (\\d{1,3}) por ciento$"),
        ABRIR = Pattern.compile("^Abrí (.{1,40})$"),
        VIDEO = Pattern.compile("^Busqué «(.{1,60})» en (?:YouTube|TikTok) y ya está sonando el primer video$"),
        ALARMA = Pattern.compile("^Puse una alarma para las (\\d{1,2}:\\d\\d (?:de la mañana|de la tarde|de la noche|de la madrugada|del mediodía))$"),
        TEMPORIZADOR = Pattern.compile("^Puse un temporizador de (.{1,40})\\. Suena cuando se cumpla$"),
        HORA = Pattern.compile("^Son las (\\d{1,2}:\\d\\d) (de la mañana|de la tarde|de la noche|de la madrugada)$"),
        BATERIA = Pattern.compile("^La batería está al (\\d{1,3}) por ciento y no se está cargando(?:\\. Queda poca)?$"),
        BUSCAR = Pattern.compile("^Busqué «(.{1,60})» en Google$"),
        AJUSTE = Pattern.compile("^(Encendí|Apagué) el (wifi|Bluetooth)$");

    /**
     * La situación de un resultado que salió bien y sus datos ("_" es la situación), o null si el texto no es uno de los
     * conocidos: entonces se dice tal cual.
     */
    static Map<String, String> situacion(String tipo, String texto) {
        if (tipo == null || texto == null) return null;
        Map<String, String> d = new HashMap<>();
        Matcher m;
        switch (tipo) {
            case "linterna":
                if (texto.equals("Encendí la linterna")) d.put("_", "linterna_on");
                else if (texto.equals("Apagué la linterna")) d.put("_", "linterna_off");
                break;
            case "volumen":
                if ((m = VOLUMEN.matcher(texto)).matches()) { d.put("_", m.group(1).startsWith("Sub") ? "volumen_sube" : "volumen_baja"); d.put("n", m.group(2)); }
                break;
            case "brillo":
                if ((m = BRILLO.matcher(texto)).matches()) { d.put("_", m.group(1).startsWith("Sub") ? "brillo_sube" : "brillo_baja"); d.put("n", m.group(2)); }
                break;
            case "abrir_app":
                if ((m = ABRIR.matcher(texto)).matches() && !texto.contains("navegador") && !texto.contains("«")) { d.put("_", "abrir_app"); d.put("app", m.group(1)); }
                break;
            case "video":
                if ((m = VIDEO.matcher(texto)).matches()) { d.put("_", "video"); d.put("cosa", "«" + m.group(1) + "»"); }
                break;
            case "alarma":
                if ((m = ALARMA.matcher(texto)).matches()) { d.put("_", "alarma"); d.put("hora", m.group(1)); }
                break;
            case "temporizador":
                if ((m = TEMPORIZADOR.matcher(texto)).matches()) { d.put("_", "temporizador"); d.put("cosa", m.group(1)); }
                break;
            case "info":
                if ((m = HORA.matcher(texto)).matches()) {
                    String parte = m.group(2);
                    if (parte.endsWith("noche")) { d.put("_", "hora_noche"); d.put("hora", m.group(1)); }
                    else if (parte.endsWith("madrugada")) { d.put("_", "hora_madrugada"); d.put("hora", m.group(1)); }
                    else { d.put("_", "hora"); d.put("hora", m.group(1) + " " + parte); }
                } else if ((m = BATERIA.matcher(texto)).matches()) {
                    int n = Integer.parseInt(m.group(1));
                    if (n <= 15) d.put("_", "bateria_baja"); else if (n >= 50) d.put("_", "bateria_bien");
                    d.put("n", m.group(1));
                }
                break;
            case "foto":
                if (texto.equals("Listo, tomé la foto.")) d.put("_", "foto");
                break;
            case "buscar":
                if ((m = BUSCAR.matcher(texto)).matches()) { d.put("_", "buscar"); d.put("cosa", "«" + m.group(1) + "»"); }
                break;
            case "ajuste":
                if ((m = AJUSTE.matcher(texto)).matches()) { d.put("_", "ajuste"); d.put("cosa", m.group(2) + (m.group(1).startsWith("Enc") ? " encendido" : " apagado")); }
                break;
            case "bloquear":
                if (texto.equals("Bloqueé el teléfono")) d.put("_", "bloquear");
                break;
            default: break;
        }
        return d.containsKey("_") ? d : null;
    }

    /** La frase con sus datos puestos, o null si le falta alguno o no va con la hora (las «de la noche», solo de noche). */
    static String llenar(String frase, Map<String, String> d, boolean deNoche) {
        String s = frase;
        String l = s.toLowerCase(java.util.Locale.ROOT);
        String tag = d.get("_");
        if (!deNoche && (l.contains("noche") || l.contains("madrugada")) && !"hora_noche".equals(tag) && !"hora_madrugada".equals(tag) && !"saludo_noche".equals(tag)) return null;
        for (String k : new String[] { "n", "app", "cosa", "hora" }) {
            if (!s.contains("{" + k + "}")) continue;
            String v = d.get(k);
            if (v == null || v.isEmpty()) return null;
            s = s.replace("{" + k + "}", v);
        }
        if (s.contains("{")) return null;
        return Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }

    /** Escoge sin repetir: las ya dichas en esa situación quedan fuera hasta agotar las demás (y nunca la misma seguida). */
    static int escoger(int total, List<Integer> dichas, Random r) {
        List<Integer> libres = new ArrayList<>();
        for (int i = 0; i < total; i++) if (!dichas.contains(i)) libres.add(i);
        if (libres.isEmpty()) {
            int ultima = dichas.isEmpty() ? -1 : dichas.get(dichas.size() - 1);
            dichas.clear();
            if (ultima >= 0) dichas.add(ultima);
            for (int i = 0; i < total; i++) if (i != ultima) libres.add(i);
            if (libres.isEmpty()) libres.add(0);
        }
        return libres.get(r.nextInt(libres.size()));
    }

}
