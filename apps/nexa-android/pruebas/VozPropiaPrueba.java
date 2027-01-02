package com.lurveta.nexa;

import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.regex.*;

/**
 * 0.7.1: todas las frases que Nexa puede decir (la app, su interfaz y el servidor), oídas por ella misma: enteras, cortadas por el principio y a pedazos,
 * enseguida o tarde. Ninguna puede activar, llamar, mandar ni contestar que sí. Se corre con la carpeta del repositorio: VozPropiaPrueba .
 */
public final class VozPropiaPrueba {
    static int bien = 0, mal = 0, frases = 0;
    static void ok(String que, boolean v) { if (v) bien++; else { mal++; if (mal < 60) System.out.println("  ✗ " + que); } }
    static final Pattern TEXTO = Pattern.compile("\"((?:[^\"\\\\\\n]|\\\\.)*)\"|'((?:[^'\\\\\\n]|\\\\.)*)'|`([^`]*)`");
    // Lo que no se dice en voz alta: rastros del registro («escucha: …»), expresiones, código, listas de raíces, lo que va al modelo del servidor
    static boolean seDice(String t) { return t.contains(" ") && t.matches("(?s).*[a-záéíóúñ]{3}.*") && !t.matches("(?s).*[|\\\\{}<>=]|(?s).*(?:\\(\\?|\\{|\\}|<|>|=|\\|).*") && !t.matches("^[a-záéíóúñ «»0-9]{3,28}: .*") && !t.startsWith("- ") && t.length() < 600 && !t.contains(".+") && !t.startsWith("^"); }

    /** Lo que pasaría si el micrófono le devuelve eso: "" si nada, o qué haría. Igual que PanelNexa.oyo y ManosNexa.pedir. */
    static final Map<String, Boolean> memo = new HashMap<>();
    static String haria(String oido, long t) {
        String l = Parecido.llano(oido); boolean si = l.matches(EmergenciaSi.SI);
        if (!si && !memo.computeIfAbsent(l, k -> VozPropia.actua(oido))) return "";
        if (VozPropia.es(oido, t) || EcoAyuda.pideAyuda(oido, t) || VozPropia.colaDeAyuda(oido, t) || Socorro.nivel(oido) == 1 || VozPropia.colaPrimera(oido)) return "";      // lo descarta, o solo pregunta
        String e = Ordenes.entender(oido); return si ? "sería un sí" : e == null ? "" : e;
    }
    static final class EmergenciaSi { static final String SI = "^(?:si|claro|dale|hazlo|hagale|envialo|enviala|mandalo|mandala|enviar ya|ok|okay|de una|adelante|confirmo|ayuda|auxilio)$"; }

    static void prueba(String de, String t) {
        String v = VozPropia.segura(t); if (v == null) return; String[] w = v.trim().split("\\s+"); if (w.length < 1 || w.length > 90) return; frases++;
        for (long cuando : new long[] { 1200, 9000, 14000 }) {
            VozPropia.olvida(); VozPropia.dijo(v, 0); VozPropia.callo(1000);
            // El micrófono se abre al terminar de hablar: lo que se cuela es el final, de una palabra a la frase entera
            for (int p = 0; p < w.length; p++) { String c = String.join(" ", Arrays.copyOfRange(w, p, w.length)); String h = haria(c, cuando); ok(de + " «" + corta(v) + "» → si oye «" + corta(c) + "»: " + h, h.isEmpty()); }
            // …o la frase entera sin su final, o cualquier pedazo de tres palabras o más
            if (cuando < 2000) for (int p = 0; p < w.length; p++) for (int q = p + 3; q < Math.min(w.length, p + 9); q++) { String c = String.join(" ", Arrays.copyOfRange(w, p, q)); if (!VozPropia.empieza(c)) continue; String h = haria(c, cuando); ok(de + " «" + corta(v) + "» → si oye el pedazo «" + corta(c) + "»: " + h, h.isEmpty()); }
        }
    }
    static String corta(String t) { return t.length() > 90 ? t.substring(0, 90) + "…" : t; }

    public static void main(String[] a) throws Exception {
        Path raiz = Paths.get(a.length > 0 ? a[0] : "."); Set<String> vistas = new HashSet<>();
        for (String dir : new String[] { "apps/nexa-android/android/app/src/main/java/com/lurveta/nexa", "apps/nexa-android/www", "modulos/nexus" }) {
            Path d = raiz.resolve(dir); if (!Files.isDirectory(d)) { ok("está " + dir, dir.startsWith("modulos")); continue; }
            List<Path> l = new ArrayList<>(); try (java.util.stream.Stream<Path> s = Files.walk(d)) { s.filter(p -> p.toString().matches(".*\\.(?:java|js)")).sorted().forEach(l::add); }
            for (Path p : l) {
                // Listas de raíces, patrones y lo que solo lee el modelo: no son frases suyas
                if (p.getFileName().toString().matches("(?:Apoyo|ApoyoRaices|AyudaPatrones|AyudaLee|Varias|Socorro|EcoAyuda|VozPropia|Negacion|PlanNo|Vetadas|Automaticas|Programadas|Capacidades|cerebro|herramientas|conocimiento|plan|agente)\\.(?:java|js)")) continue;
                Matcher m = TEXTO.matcher(new String(Files.readAllBytes(p), StandardCharsets.UTF_8).replaceAll("(?m)^\\s*(?://|\\*|/\\*).*$", ""));
                while (m.find()) { String t = m.group(1) != null ? m.group(1) : m.group(2) != null ? m.group(2) : m.group(3); t = t.replaceAll("\\$\\{[^}]*\\}", "Ana").replace("\\\"", "\"").replace("\\n", " ").trim(); if (seDice(t) && vistas.add(t)) prueba(p.getFileName().toString(), t); }
            }
        }
        // Las que se arman por partes
        for (String t : new String[] { "Listo, no marco. Si necesitas ayuda, di: nexa, ayuda.", "No tienes contactos de emergencia. Di: nexa, agrega a mamá como contacto de emergencia.", "Emergencia. Llamo a Mamita, tu contacto de emergencia.", "Listo, no marco. Ya les escribí a tus contactos. Si estás bien, di: falsa alarma.",
            "¿Le envío a Nati «Ya voy»? Dime sí o no.", "¿Llamo a mamá? Dime sí o no.", "¿Apago el celular? Di «sí» o «no».", "¿Apago el celular? Di «sí, apágalo».", "Hay algo sonando en el celular y no sé si fuiste tú quien habló. ¿Lo hago? Dime sí o no.",
            "Oí que pides ayuda y voy a llamar. Di «no» si no fuiste tú.", "¿Es una emergencia?", "¿Sí o no?", "¿Pongo el 123 en el marcador?", "Si es una emergencia, llama al 123.", "Si estás en peligro, el número de tu país es el 123.", "Si estás en peligro, el número de tu país es el 123. No hay internet.", "Si estás en peligro, busca el número de emergencias de tu país. Tu sesión terminó.", "Se acabó tu uso de Nexa. Si es una emergencia en Colombia, llama al 123.", "Te está llamando mamá. ¿Contesto? Di «contesta» o «cuelga»." }) prueba("armada", t);
        // «Sí o no» no es una respuesta, llegue cuando llegue y las veces que llegue
        for (String t : new String[] { "sí o no", "dime sí o no", "di sí o no", "Di sí o no.", "sí o un no", "sí o no dime" }) { VozPropia.olvida(); ok("«" + t + "» nunca es una respuesta", VozPropia.es(t, 0) && VozPropia.es(t, 99999)); }
        for (String t : new String[] { "sí", "no", "sí, envíalo", "sí claro", "no, no lo mandes", "sí, dile que ya voy" }) { VozPropia.olvida(); VozPropia.dijo("¿Le envío a Nati «Ya voy»? Dime sí o no.", 0); VozPropia.callo(100); ok("«" + t + "» sí es una respuesta", !VozPropia.es(t, 300)); }
        // Lo que la persona repite porque Nexa se lo enseñó, y lo que pide de verdad
        for (String[] x : new String[][] { { "Di «la última foto».", "la última foto" }, { "Di «envíalo».", "envíalo" }, { "Di «léemelo».", "léemelo" }, { "Di «sí, apágalo».", "sí, apágalo" } }) { VozPropia.olvida(); VozPropia.dijo(VozPropia.segura(x[0]), 0); VozPropia.callo(100); ok("repetir «" + x[1] + "» funciona", !VozPropia.es(x[1], 3000)); }
        for (String t : new String[] { "ayuda, me caí", "ayuda", "nexa, ayuda", "auxilio", "llama a la ambulancia", "no puedo respirar" }) { VozPropia.olvida(); VozPropia.dijo(VozPropia.segura("Listo, no marco. Si necesitas ayuda, di: nexa, ayuda."), 0); VozPropia.callo(100); ok("«" + t + "» encima de su voz pasa", !VozPropia.es(t, 200) && !VozPropia.colaDeAyuda(t, 200) && !EcoAyuda.pideAyuda(t, 200)); }
        // «¿A o B?»: la segunda opción es el final de la pregunta. Dicha después de que Nexa calló es la respuesta, a la primera; pegada a su voz es el eco
        for (String t : new String[] { "la pantalla", "por Business", "de la noche", "de usted", "los dos", "cada mes", "todo", "después" }) {
            VozPropia.olvida(); VozPropia.callo(5000); ok("«" + t + "» contesta a la primera", VozPropia.contesto(t, 5900) && VozPropia.contesto(t, 5700)); ok("«" + t + "» pegado a su voz puede ser el eco", !VozPropia.contesto(t, 5300) && !VozPropia.contesto(t, 0)); }
        for (String t : new String[] { "sí", "envíalo", "llama a mamá", "mándalo", "apágalo" }) { VozPropia.callo(5000); ok("«" + t + "» no se cree solo por el momento", !VozPropia.contesto(t, 9000)); }
        System.out.println("Su voz, frase por frase: " + frases + " frases · " + bien + " bien · " + mal + " mal"); if (mal > 0 || frases < 1500) System.exit(1);
    }
}
