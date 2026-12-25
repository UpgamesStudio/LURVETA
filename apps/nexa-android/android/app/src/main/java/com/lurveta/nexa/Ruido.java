package com.lurveta.nexa;

import java.util.regex.Pattern;

/**
 * 0.6.10: lo que el micrófono oye sin que sea para Nexa (ruido, la tele, alguien que habla cerca) y la pregunta de relleno
 * con que a veces termina una respuesta. Reglas puras, sin Android, para probarlas aparte.
 */
final class Ruido {
    private Ruido() {}

    // Lo que se oye cuando nadie le habla a ella: muletillas, su nombre suelto, sonidos sueltos
    private static final String RELLENO = "(?:nexa|nexo|nexus|oye|oiga|hey|ey|bueno|pues|ah+|eh+|oh+|uh+|mm+|hm+|ay|uy|hola|mira|ve|vea|y|que|a|o|e|la|el|lo|de|en|un|una)";
    private static final Pattern SOLO_RELLENO = Pattern.compile("(?:" + RELLENO + ")(?: " + RELLENO + ")*");
    // Palabras cortas que sí le dicen algo a Nexa aunque vayan solas
    private static final Pattern CORTAS_QUE_VALEN = Pattern.compile("si|no|ya|otra|otro|mas|dale|sigue|para|sube|baja|hora|foto");

    /**
     * ¿Lo oído parece ruido y no un pedido? Una palabra suelta de cuatro letras o menos, o solo muletillas. `orden` dice si
     * eso ya es una orden que Nexa entiende («pausa», «súbele»): entonces nunca es ruido.
     */
    static boolean parece(String dicho, boolean orden) {
        String l = Parecido.llano(dicho);
        if (l.isEmpty()) return true;
        if (orden) return false;
        if (SOLO_RELLENO.matcher(l).matches()) return true;
        if (l.contains(" ")) return false;
        return l.length() <= 4 && !CORTAS_QUE_VALEN.matcher(l).matches();
    }

    /**
     * La pregunta de relleno del final («¿Quieres que haga algo más con él?», «¿Te ayudo con algo más?»): se quita. Solo si
     * hay algo dicho antes; una respuesta que es solo esa pregunta se deja.
     */
    private static final Pattern RELLENO_FINAL = Pattern.compile("^(?:y )?(?:"
        + "(?:te puedo|puedo|quieres que te|quieres que|deseas que|necesitas que|te gustaria que|quieres|deseas|necesitas)\\s+"
        + "(?:ayudar(?:te)?|haga|hacer|te ayude|ayude|algo)(?:\\s+(?:en|con))?(?:\\s+(?:algo|alguna otra cosa|otra cosa))?(?:\\s+mas)?"
        + "(?:\\s+(?:con|sobre|de|por)\\s+(?:el|ella|eso|esto|ellos|ellas|ti|este|esta))?"
        + "|(?:hay\\s+)?(?:algo|alguna otra cosa|otra cosa)\\s+mas(?:\\s+(?:en que|con lo que|que)\\s+(?:te\\s+)?(?:pueda|puedo)\\s+ayudar(?:te)?)?"
        + "|en que mas (?:te )?(?:puedo )?ayud(?:o|ar|arte)(?: hoy)?"
        + "|te ayudo con algo mas"
        + ")$");

    static String sinPreguntaDeRelleno(String respuesta) {
        if (respuesta == null) return "";
        String t = respuesta.trim();
        if (!t.endsWith("?")) return t;
        int i = -1;
        for (String fin : new String[] { ". ", "! ", "? ", ".\n", "!\n", "?\n" }) i = Math.max(i, t.lastIndexOf(fin, t.length() - 2));
        if (i < 0) return t;                                          // una sola frase: se deja como está
        String cola = t.substring(i + 1).trim();
        if (!RELLENO_FINAL.matcher(Parecido.llano(cola)).matches()) return t;
        return t.substring(0, i + 1).trim();
    }
}
