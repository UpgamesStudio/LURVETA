package com.lurveta.nexa;

import java.util.regex.Pattern;

/**
 * Lo que se le dice a Nexa sobre Lurveta OS como inicio del celular: ponerlo, volver al de siempre y abrir sus pantallas. Java puro.
 * Solo existe en la versión de prueba: en la pública `hay` nunca se enciende y aquí no se entiende nada.
 */
final class OrdenInicio {
    private OrdenInicio() {}
    /** El inicio viene en esta app. `puesto`: además es el que abre el botón de inicio. Los mira InicioNexa. */
    static volatile boolean hay, puesto;

    // El reconocedor escribe «Urbeta OS», «Lurveta o ese», «Lurbeta os»
    private static final String OS = "(?:el )?(?:l?[uo]r[vb]e?ta|la urbeta|nurveta) ?(?:o ?s|o ?ese|ose|hos|oese|dos)";
    private static final String VOLVER = "(?:vuelve(?:me)?|volver|volvamos|regresa(?:me)?|regresar|devuelve(?:me)?|devolver|pon(?:me|le)?|poner|deja(?:me)?|dejar|quiero|dame|restaura(?:me)?|cambia(?:me)?|pasa(?:me)?|llevame)";
    private static final String VIEJO = "(?:de siempre|de antes|anterior|viejo|normal|original|de fabrica|del celular|del telefono|de(?:l| mi)? oppo|que tenia(?: antes)?|como estaba(?: antes)?|como antes)";
    private static boolean m(String p, String l) { return Pattern.matches("(?:oye |ya |bueno |mejor |no me gusto )*(?:nexa )?(?:" + p + ")(?: (?:por favor|porfa|porfis|gracias|nexa|ya|otra vez|de una))*", l); }

    /** El paso, o null. `l`: sin tildes ni mayúsculas (Parecido.llano). */
    static String entender(String l) {
        if (!hay || l == null) return null;
        l = l.replaceAll("[^a-z0-9ñ ]", " ").replaceAll("\\s+", " ").trim(); if (l.isEmpty()) return null;
        if (puesto) {
            // Volver al de siempre
            if (m(VOLVER + " (?:a |al |con |en |de nuevo |otra vez )*(?:mi |el |la )?(?:inicio|pantalla de inicio|launcher|lanzador|escritorio) " + VIEJO, l)
                || m("(?:vuelve|volver|volvamos|regresa|regresame|regresar|devuelve(?:me)?|devolver|llevame) (?:de nuevo |otra vez )?(?:a |al |con )?mi (?:inicio|pantalla de inicio|launcher|lanzador|escritorio)", l)
                || m("(?:quita(?:me|le)?|quitar|saca(?:me)?(?: de)?|sacar|desactiva(?:me)?|desactivar|apaga(?:me)?|cierra(?:me)?|elimina|desinstala|salte? de|salir de|sal de|no quiero(?: mas| usar| seguir con| tener)?|ya no quiero(?: mas| usar| seguir con| tener)?|deja de usar|no uses)(?: a)? " + OS + "(?: (?:de|como) (?:mi )?(?:inicio|launcher|pantalla de inicio))?", l)
                || m("(?:quita|quitar|cambia|cambiar|desactiva) (?:este|ese|el|esta|esa|la) (?:inicio|launcher|lanzador|pantalla de inicio)(?: (?:nuevo|nueva|de lurveta))?", l)) return paso("volver");
            // Sus pantallas
            if (m("(?:muestra(?:me)?|abre(?:me)?|ver|ensena(?:me)?|dame|quiero ver|saca)(?: la| el)?(?: lista| cajon| menu)?(?: de)?(?: todas)?(?: las| mis)? (?:apps|aplicaciones)", l)) return paso("todas");
            if (m("(?:muestra(?:me)?|abre(?:me)?|ver|ensena(?:me)?|quiero ver) (?:mi dia|lo de hoy|la pantalla de hoy|(?:mi )?hoy)", l)) return paso("hoy");
            if (m("(?:abre(?:me)?|muestra(?:me)?|cambia(?:me)?|ver|quiero cambiar)(?: los)?(?: ajustes| como se ve| la forma)?(?: de| del)? (?:mi |el )?(?:inicio|" + OS + ")", l) && !l.matches(".*(?:abre|abreme) (?:mi |el )?" + OS + ".*")) return paso("ajustes");
            if (m("(?:abre(?:me)?|ve a|vamos a|llevame a|muestra(?:me)?|entra a) " + OS, l)) return paso("inicio");
            return null;
        }
        if (m("(?:pon(?:me|le)?|poner|usa(?:r)?|activa(?:me)?|activar|prende(?:me)?|quiero(?: usar| probar| ver| poner| tener)?|abre(?:me)?|abrir|muestra(?:me)?|probemos|prueba|probar|instala(?:me)?|cambia(?:me)?(?: a)?|deja(?:me)?|vamos a|pasa(?:me)? a|vuelve(?: a poner)?(?: a)?|entra a) " + OS
            + "(?: (?:de|como|para|en)(?: (?:mi|el))? (?:inicio|launcher|lanzador|pantalla de inicio|principal|celular|telefono))?", l)
            || m("(?:pon(?:me)?|poner|usa|quiero|cambia(?:me)?(?: a)?|activa(?:me)?) (?:el |mi )?(?:inicio|launcher|pantalla de inicio) (?:de |a |con |por )(?:nexa|lurveta|" + OS + ")", l)) return paso("poner");
        return null;
    }
    private static String paso(String que) { return Ordenes.paso("inicio_os", "que", que); }
}
