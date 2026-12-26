package com.lurveta.nexa;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Lo que solo tiene sentido con las gafas de Lurveta puestas: acercar lo que se ve, las tapas, la hora en la vista y mirar lo
 * que hay al frente sin preguntar por dónde. Java puro. Con las gafas cerradas no entiende nada: Nexa queda igual que siempre.
 */
final class OrdenGafas {
    private OrdenGafas() {}
    /** Las gafas están abiertas y dibujando (lo dice el puente). */
    static volatile boolean abiertas;

    private static final String VER = "(?:lo que (?:veo|estoy viendo|hay(?: al frente| delante| ahi| alla)?|tengo (?:al frente|enfrente|en frente|delante))|la (?:vista|imagen|camara)|eso|esto|aquello|ahi|alla)";
    private static Matcher m(String p, String l) { Matcher x = Pattern.compile("(?:nexa )?(?:a ver )?(?:" + p + ")(?: (?:por favor|porfa|gracias|nexa))*").matcher(l); return x.matches() ? x : null; }

    /** El paso, o null si no es de las gafas. `l`: sin tildes ni mayúsculas (Parecido.llano). `o`: como se dijo. */
    static String entender(String l, String o) {
        if (!abiertas || l == null) return null;
        l = l.replaceAll("[^a-z0-9ñ, ]", " ").replace(',', ' ').replaceAll("\\s+", " ").trim(); if (l.isEmpty()) return null;
        Matcher x;
        // Acercar y alejar
        if (m("(?:ya )?(?:no (?:lo )?acerques mas|sin acercar|(?:vuelve|volver|regresa|dejalo|ponlo|pon) (?:a )?(?:la vista |el zoom |todo )?(?:normal|como estaba)|(?:vista|zoom|tamano) normal|quita(?:le|r)? (?:el )?(?:zoom|la lupa|lupa)|aleja(?:lo|la|r|me)? (?:todo|del todo|por completo))", l) != null) return zoom("normal");
        if ((x = m("(?:(?:acerca|agranda|aumenta|amplia|arrima)(?:lo|la|me|melo|mela|r|rlo)?|(?:haz|hazlo|ponlo|ponmelo|lo quiero|quiero verlo|dejame verlo|dejame ver|ver|mira) (?:mas )?(?:de )?(?:cerca|grande)|mas (?:de )?(?:cerca|grande|zoom)|haz zoom|dale zoom|(?:pon|activa|dame)(?:me)?(?: la)? lupa|no (?:lo )?(?:alcanzo|logro) a ver(?:lo)?(?: bien)?|(?:esta|lo veo|se ve) muy (?:lejos|pequeno|chiquito|chiquitico))(?: " + VER + ")?(?: (?<cuanto>(?:un )?(?:poco|poquito|tantico|pite)(?: mas)?|mas|mucho|bastante|al maximo|a tope|todo|al doble|al triple|dos veces|tres veces|cuatro veces|por dos|por tres|por cuatro))?", l)) != null) {
            String c = x.group("cuanto") == null ? "" : x.group("cuanto");
            return zoom(c.matches("al maximo|a tope|todo|cuatro veces|por cuatro") ? "4" : c.matches("al doble|dos veces|por dos") ? "2" : c.matches("al triple|tres veces|por tres") ? "3" : c.matches("mucho|bastante") ? "mucho" : c.contains("poc") || c.contains("poq") || c.contains("tantico") || c.contains("pite") ? "poco" : "mas");
        }
        if (m("(?:(?:aleja|achica|reduce|disminuye)(?:lo|la|me|melo|r|rlo)?|mas lejos|menos (?:zoom|cerca|grande)|(?:esta|lo veo|se ve) muy (?:cerca|grande|grandote))(?: " + VER + ")?(?: (?:un )?(?:poco|poquito|tantico|mas))*", l) != null) return zoom("menos");
        // Las tapas: por la cámara o directo
        if (m("(?:ya )?(?:me )?(?:quite|quito|voy a quitar(?:me)?|saque) las (?:tapas|cubiertas)|sin (?:las )?(?:tapas|cubiertas)|(?:quiero )?(?:ver|vista|modo) (?:directo|directa|transparente)|(?:apaga|quita|cierra) (?:la )?(?:vista de (?:la |las )?camaras?|camaras? de las gafas)", l) != null) return Ordenes.paso("gafas", "que", "tapas", "si", "no");
        if (m("(?:ya )?(?:me )?(?:puse|pongo|coloque) las (?:tapas|cubiertas)|con (?:las )?(?:tapas|cubiertas)|(?:quiero )?(?:ver|vista|mostrar|muestrame|modo) (?:por |de )?(?:la |las )?camaras?(?: de las gafas)?|(?:prende|enciende|abre|activa) (?:la )?(?:vista de (?:la |las )?camaras?|camaras? de las gafas)", l) != null) return Ordenes.paso("gafas", "que", "tapas", "si", "si");
        // La hora en la vista («¿qué hora es?» sigue siendo la de siempre: se dice)
        if (m("(?:quita(?:me)?|esconde(?:me)?|oculta(?:me)?|borra(?:me)?|saca) (?:la hora|el reloj|la bateria|la barra)(?: de (?:ahi|las gafas|la vista|la pantalla))?|(?:deja|quiero) la vista limpia|vista limpia", l) != null) return Ordenes.paso("gafas", "que", "limpio", "si", "si");
        if (m("(?:pon(?:me)?|muestra(?:me)?|deja(?:me)?|vuelve a (?:poner|mostrar)) (?:la hora|el reloj|la bateria|la barra)(?: (?:ahi|en las gafas|en la vista|siempre|fija))*", l) != null) return Ordenes.paso("gafas", "que", "limpio", "si", "no");
        if (m("(?:que|cuales cosas) (?:te )?puedo (?:decir(?:te)?|hacer|pedir(?:te)?)(?: (?:con|en) las gafas)?|ayuda(?:me)?(?: con)? las gafas|como (?:uso|manejo|funcionan) (?:las|estas) gafas", l) != null) return Ordenes.paso("gafas", "que", "ayuda");
        // Con las gafas puestas, «esto» y «al frente» es lo que la persona mira: no se pregunta por dónde
        if (m("(?:mira|mire|observa)|(?:y )?(?:que es|que sera) (?:esto|eso|aquello)|(?:y )?(?:esto|eso) que es|(?:dime |describe(?:me)? |cuentame |mira )?(?:que (?:hay|tengo|ves|estoy viendo|veo)|lo que (?:hay|tengo|ves|estoy viendo|veo))(?: (?:al frente|enfrente|en frente|delante|ahi|alla|aca|aqui)(?: (?:mio|de mi))?)?|donde estoy parado", l) != null)
            return Ordenes.paso("camara", "modo", "frente", "pregunta", l.matches(".*\\b(?:que es|que sera)\\b.*") || l.endsWith("que es") ? o : "");
        if (m("(?:lee(?:me|melo|lo)?|que dice|que pone|que esta escrito)(?: (?:ahi|alla|aca|aqui|esto|eso|ese|esa|este|esta|el|la))*(?: (?:letrero|aviso|cartel|papel|hoja|etiqueta|menu|carta|recibo|empaque|caja|libro|pagina))?(?: (?:de )?(?:al frente|enfrente|en frente|delante|ahi|alla))", l) != null || m("(?:lee(?:me)?|que dice) (?:ese|esa|este|esta|el|la) (?:letrero|aviso|cartel|papel|hoja|etiqueta|menu|carta|recibo|empaque|caja|libro|pagina)", l) != null) return Ordenes.paso("camara", "modo", "leer");
        return null;
    }
    private static String zoom(String c) { return Ordenes.paso("gafas", "que", "zoom", "cuanto", c); }

    /** A cuánto queda después de «acércalo», desde lo que hay. Siempre entre 1 y 4. */
    static double zoomNuevo(double hoy, String c) {
        double z; switch (c) { case "normal": z = 1; break; case "2": z = 2; break; case "3": z = 3; break; case "4": z = 4; break; case "poco": z = hoy * 1.25; break; case "mucho": z = hoy * 2; break; case "menos": z = hoy / 1.5; break; default: z = hoy * 1.5; }
        z = Math.max(1, Math.min(4, z)); return z < 1.12 ? 1 : z;
    }
    static String zoomDicho(double antes, double z) { return z == 1 ? "Vista normal" : z == antes ? "Ya está al máximo" : "Ahora a " + String.format(java.util.Locale.ROOT, "%.1f", z).replace(".0", "").replace('.', ',') + " veces"; }
}
