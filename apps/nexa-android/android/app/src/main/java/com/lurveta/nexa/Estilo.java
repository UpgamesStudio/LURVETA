package com.lurveta.nexa;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 0.7, lámina 17-1: cómo se ve la burbuja. Cuatro estilos: Órbita (la de siempre, gratis), Papel, Brasa e Hilo. Cambia el color, no lo que
 * hace: el tamaño de lo que se toca, la letra grande y la lectura clara son los mismos en todos. Java puro; los colores, en Tema.
 */
final class Estilo {
    private Estilo() { }
    static final int ORBITA = 0, PAPEL = 1, BRASA = 2, HILO = 3;
    static final String[] ID = { "orbita", "papel", "brasa", "hilo" }, NOMBRE = { "Órbita", "Papel", "Brasa", "Hilo" }, COMO = { "La de siempre", "Clara, con borde", "El aro en ámbar", "Casi no se ve" };
    static int de(String id) { for (int i = 0; i < ID.length; i++) if (ID[i].equals(id)) return i; return -1; }

    // Como lo dice la gente: el nombre, el color o cómo quiere verla
    private static final String[] PALABRAS = {
        "(?:orbita|negr[oa]|negrit[oa]|oscur[oa]|normal|como (?:siempre|antes|eras|estabas|al principio)|(?:(?:la|el) de )?(?:siempre|antes)|original|tradicional)",
        "(?:papel|blanc[oa]|blanquit[oa]|clar[oa]|clarit[oa]|crema|color crema|beige|hueso)",
        "(?:brasa|ambar|naranja|naranjad[oa]|anaranjad[oa]|naranjit[oa]|dorad[oa]|amarill[oa]|fuego|candela)",
        "(?:hilo|hilit[oa]|un hilo|un hilito|una linea|una rayita|una raya|raya|linea|lineita|finit[oa]|delgad[oa]|delgadit[oa]|flac[oa]|flaquit[oa]|discret[oa]|disimulad[oa]|chiquit[oa]|chiquitic[oa]|peque[nñ](?:it)?[oa]|(?:casi )?invisible|que casi no se (?:te )?(?:vea|note)|que no se (?:te )?note|que casi no estorbe)" };
    private static final String OTRO = "(?:azul(?:it[oa])?|verde|rosad[oa]|rosa|roj[oa]|morad[oa]|violeta|lila|fucsia|gris|cafe|celeste|turquesa|platead[oa]|transparente|de colores|arcoiris|vinotinto)",
        BURB = "(?:(?:la|tu|esa|esta) (?:burbuja|bolita|bola|circulo)|el (?:circulo|circulito|aro)|(?:tu|el) (?:color|estilo|dise[nñ]o|look|aspecto)(?: de la burbuja)?)", NEX = "(?:de |en |a |al |con |como |color |mas |bien |toda |todo |en color |de color |a color |estilo |en estilo |el estilo |la |el |modo |en modo )*";
    private static final Pattern PON = Pattern.compile("(?:ponte|vuelvete|hazte|cambiate|quedate|pintate|vistete|transformate|conviertete|te quiero(?: ver)?|quiero (?:verte|que te (?:pongas|veas|cambies|vuelvas|hagas))|te puedes poner|puedes ponerte|te pones"
        + "|(?:pon|ponme|ponle|cambia|cambiame|cambiale|vuelve|deja|dejame|pinta|haz|usa|quiero)(?: a)? " + BURB + "|" + BURB + " (?:la|lo) quiero|(?:pon|ponme|usa|quiero|dame|activa|prefiero|escojo|elijo|me gusta(?: mas)?|me quedo con) (?:el estilo|la burbuja|el color)) " + NEX + "(?<c>.+?)(?: (?:ahora|ya|otra vez|de nuevo|mejor|siempre))?"),
        PRUEBA = Pattern.compile("(?:prueba(?:te)?|pruebame|probar|dejame (?:ver|probar)|a ver(?: como te (?:ves|queda|quedaria|verias))?|como te (?:ves|verias|queda|quedaria)|quiero probar) " + NEX + "(?<c>.+?)(?: (?:un momento|un rato|un ratico|a ver))?"),
        MUESTRA = Pattern.compile("(?:muestrame|ense[nñ]ame|ver) (?:el estilo|la burbuja) " + NEX + "(?<c>.+)");

    private static String paso(String que, String cual, String dicho) { return "[" + Ordenes.paso("estilo", "que", que, "cual", cual, "dicho", dicho) + "]"; }
    static int cual(String c) { for (int i = 0; i < PALABRAS.length; i++) if (c.matches(PALABRAS[i])) return i; return -1; }

    /** La orden, o null si no habla de cómo se ve ella. */
    static String entender(String original) {
        String l = Parecido.llano(original).replaceAll("[¿?¡!.,]", " ").replaceAll("\\s+", " ").trim().replaceAll("^(?:(?:nexa|oye|hey|ey|por favor|porfa|bueno|listo|ay|mejor|ahora|y si|mira) )+", "").replaceAll(" (?:por favor|porfa|nexa|gracias|si|pues|parce)$", "");
        // La lectura clara, el modo oscuro y la pantalla son otra cosa
        if (l.matches(".*\\b(?:lectura|letra|pantalla|celular|telefono|modo oscuro|modo claro|modo noche|brillo|fondo de|tema del?|whatsapp|foto|teclado)\\b.*")) return null;
        if (l.matches("(?:esta|esa|asi) me gustas?|(?:me gustas|me gusta|quedate|dejala|te ves (?:bien|bonita|linda)|quedate siempre) asi(?: si)?|quedate con (?:esa|esta|ese|este)(?: (?:color|estilo))?|asi (?:te quedas|quedate)")) return paso("quedarse", "", "");
        if (l.matches("(?:cambia(?:te|r|me|le)?|quiero cambiar(?:te)?|puedo cambiar(?:te)?|como (?:te )?cambio|se puede cambiar|dejame cambiar(?:te)?)(?: a)?(?: (?:de|el|tu|la|los|como))* (?:color(?:es)?|estilos?|look|pinta|aspecto|apariencia|dise[nñ]o|te ves|se ve)(?: (?:de|a|en) (?:la|tu) (?:burbuja|bolita|bola))?")
            || l.matches("(?:que|cuales|cuantos|dime|muestrame|ense[nñ]ame|ver|a ver)(?: (?:tus|los|que|otros|son|mas|tienes|hay))* (?:estilos|colores|looks|dise[nñ]os)(?: (?:tienes|hay|de la burbuja|para la burbuja|tuyos|puedo ponerte))*")
            || l.matches("(?:estilos|colores) de (?:la|tu) burbuja|como (?:mas )?te puedes ver|(?:no me gusta|me aburrio|estoy aburrido de|cambia) como te ves|a tu gusto|como quieres verme|tu burbuja es (?:fea|horrible)|cambia tu burbuja")) return paso("ver", "", "");
        Matcher m = MUESTRA.matcher(l);
        if (m.matches()) { int i = cual(m.group("c")); return i >= 0 ? paso("ver", ID[i], "") : null; }
        m = PRUEBA.matcher(l);
        if (m.matches()) { int i = cual(m.group("c")); if (i >= 0 && !l.matches("a ver (?:la|el|una|un) .*|prueba (?:la|el) (?:linea|raya)")) return paso("probar", ID[i], ""); if (i < 0 && m.group("c").matches(OTRO) && l.matches(".*\\b(?:te|pruebate)\\b.*")) return paso("ver", "", m.group("c")); }
        m = PON.matcher(l);
        if (!m.matches()) return null;
        String c = m.group("c"); int i = cual(c);
        if (i < 0) return c.matches(OTRO) ? paso("ver", "", c) : null;
        // «Quédate como estabas» o «quédate quieta» no cambian nada de color; «ponte clara» sí
        return paso("poner", ID[i], "");
    }
}
