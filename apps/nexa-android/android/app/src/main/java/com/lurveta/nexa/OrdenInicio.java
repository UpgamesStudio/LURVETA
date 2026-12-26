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
    /** Además trae «Cámara con la mano», la realidad aumentada de prueba. */
    static volatile boolean hayMano;

    // El reconocedor escribe «Urbeta OS», «Lurveta o ese», «Lurbeta os»
    private static final String OS = "(?:el )?(?:l?[uo]r[vb]e?ta|la urbeta|nurveta) ?(?:o ?s|o ?ese|ose|hos|oese|dos)";
    /** ¿Ese nombre de app es Lurveta OS? No es una app aparte: va dentro de esta. Vale para lo que ya se partió, para una rutina y para el servidor. */
    static boolean nombre(String app) { return app != null && hay && Pattern.matches("(?:(?:la )?app(?:licacion)? (?:de )?)?" + OS, llano(app)); }
    /** Lo mismo con la realidad aumentada: «la cámara con la mano» tampoco es una app aparte. */
    static boolean nombreMano(String app) { return app != null && hayMano && Pattern.matches("(?:(?:la )?app(?:licacion)? (?:de )?)?(?:la |el )?(?:modo )?(?:" + RA + "|camara (?:de |con )(?:la |las |los )?(?:manos?|dedos))", llano(app)); }
    private static String llano(String l) { return Parecido.llano(l).replaceAll("[^a-z0-9ñ ]", " ").replaceAll("\\s+", " ").trim(); }
    /** Abrirlo, dicho como sea: «ejecuta», «lanza», «ve a», «métete a» o el nombre solo. */
    private static final String ABRELO = "(?:(?:" + "ejecut[ae](?:me)?|ejecutar|lanz[ae](?:me)?|lanzar|inici[ae](?:me)?|iniciar|arranc[ae](?:me)?|arrancar|corre(?:me)?|correr|entr[ae](?: a| en)?|entrar a|ve a|vete a|ir a|vamos a|llev[ae]me a|metete (?:a|en)|abr[ea](?:me|melo)?|abrir|quiero (?:abrir|entrar a|ir a|ver)|a ver|ver|donde esta" + ") )?(?:la app (?:de )?)?";
    private static final String VOLVER = "(?:vuelve(?:me)?|volver|volvamos|regresa(?:me)?|regresar|devuelve(?:me)?|devolver|pon(?:me|le)?|poner|deja(?:me)?|dejar|quiero|dame|restaura(?:me)?|cambia(?:me)?|pasa(?:me)?|llevame)";
    private static final String VIEJO = "(?:de siempre|de antes|anterior|viejo|normal|original|de fabrica|del celular|del telefono|de(?:l| mi)? oppo|que tenia(?: antes)?|como estaba(?: antes)?|como antes)";
    private static final String RA = "(?:realidad (?:aumentada|aumentado|mixta|virtual)|realida aumentada|r ?a|modo gafas)";
    private static final String ABRE = "(?:me )?(?:puedes?|podrias?) (?:abrir|poner|mostrar|prender|activar)|abr[ea](?:me)?|abrir|pon(?:me|le)?|poner|activa(?:me)?|activar|prende(?:me)?|muestra(?:me)?|prueba|probar|probemos|quiero|usa(?:r)?|vamos a|entra a|inicia|ver|empieza|dale a|ver|a ver|(?:me )?(?:abres?|pones?|prendes?)|ponga(?:me)?|muestre(?:me)?|prenda(?:me)?|active(?:me)?";
    private static boolean m(String p, String l) { return Pattern.matches("(?:oye |ya |bueno |mejor |no me gusto )*(?:nexa )?(?:" + p + ")(?: (?:por favor|porfa|porfis|gracias|nexa|ya|otra vez|de una))*", l); }

    /** El paso, o null. `l`: sin tildes ni mayúsculas (Parecido.llano). */
    static String entender(String l) {
        if (!hay || l == null) return null;
        l = l.replaceAll("[^a-z0-9ñ ]", " ").replaceAll("\\s+", " ").trim(); if (l.isEmpty()) return null;
        if (hayMano && (m("(?:modo |la )?" + RA, l) || m("(?:" + ABRE + ")(?: a)?(?: ver| usar| probar)?(?: la| el| mi)? (?:(?:modo |camara |inicio |pantalla )?(?:de |en |con )?(?:la )?" + RA + ")(?: (?:con|de|en|por) (?:la |mi |el )?(?:camara|mano|manos|dedos|cuarto|celular|telefono))*", l)
            || m("(?:" + ABRE + ")(?: a)?(?: ver| usar| probar)?(?: la)? camara (?:de |con |para )?(?:usar )?(?:la |las |los |mi |mis )?(?:manos?|dedos?)", l) || m("(?:quiero )?(?:controlar|manejar|mover|usar|tocar)(?:lo|la)?(?: (?:el |mi |las |la )?(?:celular|telefono|cel|ventanas|pantalla|lurveta os))? (?:con (?:la |las |mi |mis )?(?:manos?|dedos?) (?:en |por |con )?(?:el aire|la camara|al aire)|en el aire)", l)
            || m("(?:muestra(?:me)?|ver|quiero ver|pon(?:me)?|saca(?:me)?|abre(?:me)?)(?: las)? ventanas (?:flotando )?(?:en|sobre|por) (?:el |mi )?(?:cuarto|aire|camara|la camara|la pieza|habitacion|la habitacion)", l))) return paso("mano");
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
            if (m(ABRELO + OS, l) || m("(?:" + ABRE + ") " + OS, l)) return paso("inicio");
            return null;
        }
        if (m("(?:pon(?:me|le)?|poner|usa(?:r)?|activa(?:me)?|activar|prende(?:me)?|quiero(?: usar| probar| ver| poner| tener)?|abre(?:me)?|abrir|muestra(?:me)?|probemos|prueba|probar|instala(?:me)?|cambia(?:me)?(?: a)?|deja(?:me)?|vamos a|pasa(?:me)? a|vuelve(?: a poner)?(?: a)?|entra a) " + OS
            + "(?: (?:de|como|para|en)(?: (?:mi|el))? (?:inicio|launcher|lanzador|pantalla de inicio|principal|celular|telefono))?", l)
            || m("(?:pon(?:me)?|poner|usa|quiero|cambia(?:me)?(?: a)?|activa(?:me)?) (?:el |mi )?(?:inicio|launcher|pantalla de inicio) (?:de |a |con |por )(?:nexa|lurveta|" + OS + ")", l) || m(ABRELO + OS, l) || m("(?:" + ABRE + ") " + OS, l)) return paso("poner");
        return null;
    }
    private static String paso(String que) { return Ordenes.paso("inicio_os", "que", que); }
}
