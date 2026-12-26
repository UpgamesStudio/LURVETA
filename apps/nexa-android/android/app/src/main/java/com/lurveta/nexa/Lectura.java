package com.lurveta.nexa;

import java.util.regex.Pattern;

/**
 * 0.6.10 · «Lectura clara» y el tamaño de letra: las reglas y cómo se piden hablando. Java puro (pruebas/LecturaPrueba.java);
 * lo que toca Android está en LecturaNexa. Es una ayuda para poder leer: gratis y sin límite en todos los planes.
 */
final class Lectura {
    private Lectura() { }

    static final String[] TAMANOS = { "normal", "grande", "más grande", "muy grande" };
    static final float[] FACTOR = { 1f, 1.15f, 1.3f, 1.5f };
    /** Junto con la letra del teléfono nunca pasa del doble: hasta ahí está probado que nada se corta. */
    static final float TOPE = 2f;

    /** El tamaño que rige. guardado: -1 si la persona no ha elegido; Lectura clara sube sola a «grande». */
    static int tamano(boolean clara, int guardado) { return guardado < 0 ? (clara ? 1 : 0) : Math.min(guardado, TAMANOS.length - 1); }

    /** La letra del teléfono y la elegida, sumadas y con tope. Si el teléfono ya la tiene más grande, no se la achica. */
    static float total(float telefono, int tam) { return Math.max(telefono, Math.min(TOPE, telefono * FACTOR[tam])); }

    /** Hasta qué tamaño cambia algo con la letra de este teléfono. */
    static int ultimoUtil(float telefono) { int u = 0; for (int i = 1; i < FACTOR.length; i++) if (total(telefono, i) > total(telefono, u) + .01f) u = i; return u; }

    // ── Cómo lo pide la gente ─────────────────────────────────────────────────────
    private static final String LETRA = "letras?|letr(?:ic|it|ot)as?|textos?|textico|fuente";
    /** «la letra de la canción», «escribe la letra a», «el texto del mensaje»: hablan de otra cosa. */
    private static final Pattern OTRA_COSA = Pattern.compile(".*\\b(?:cancion|canciones|himno|karaoke|musica|coro|whatsapp|wasap|instagram|facebook|tiktok|word|documento|carta|mensajes?|chats?|correo|fotos?|video|teclado|dile|digale|preguntale|respond\\w+|contest\\w+|escrib\\w+|envi\\w+|mand\\w+|busc\\w+|traduc\\w+|deletre\\w+|recuerd\\w+|llam\\w+|copi\\w+|cual es|que letra (?!tan)|que dice|brillo|volumen|sonido|voz)\\b.*|^(?:lee|leeme|leelo|leemelo|dime|abre)\\b.*");
    private static final String APAGA = "apag\\w*|quit\\w*|desactiv\\w*|cancel\\w*|sac\\w*|sin|no quiero|ya no|deshabilit\\w*";
    private static final String AQUI = "(?: (?:esto|eso|aqui|ahi|aca|ya|asi|nada|la pantalla|en la pantalla|la letra|las letras|esa letra|esta letra|esas letras|estas letras|el texto|lo que dice|lo que dice ahi|lo que dice aqui|lo que sale|de cerca|de lejos|sin (?:las |mis )?(?:gafas|lentes|anteojos)))*";
    private static final Pattern NO_VEO = Pattern.compile(
        "(?:casi )?no (?:te |lo |la |los |las )?(?:veo|miro|leo|distingo)(?: muy| tan)? (?:bien|mucho|claro|la letra|las letras|lo que dice)" + AQUI
        + "|(?:casi )?no (?:lo |la )?(?:alcanzo a|logro|puedo|consigo|soy capaz de) (?:leer(?:lo|la|te)?(?: bien)?|ver(?:lo|la|te)? bien|ver (?:la letra|las letras|lo que dice)|distinguir)" + AQUI
        + "|(?:me cuesta(?: trabajo| mucho)?|se me (?:dificulta|hace dificil)|me queda dificil|batallo para|sufro para) (?:ver|leer)(?:lo|la|te)?(?: bien)?" + AQUI
        + "|(?:lo |la )?veo (?:muy |todo |bien )?(?:borros[oa]|mal|poc[oa]|poquito|nublado|doble)" + AQUI
        + "|(?:esto |eso )?(?:casi )?no se (?:lee|entiende la letra|entienden las letras|distingue|ve bien|ve claro|ve la letra|ven las letras)(?: bien| nada| la letra)?" + AQUI
        + "|(?:tengo|sufro de) (?:la )?(?:mala|poca|baja) (?:vision|vista)|tengo (?:la )?vista (?:cansada|mala)|(?:soy|estoy) (?:cort[oa] de vista|medio cieg[oa]|cegat[oa]n?|cegaton[a]?)|(?:ya )?no veo como antes"
        + "|(?:no (?:tengo|traigo|traje|cargo)|estoy sin|deje|se me (?:quedaron|olvidaron|perdieron|danaron)) (?:las |mis |los )?(?:gafas|lentes|anteojos)(?: puest[oa]s| aqui| en la casa)?");
    private static final Pattern MEJOR = Pattern.compile("(?:quiero|necesito|hazlo|haz|pon(?:lo|me|te)?|dejalo|deja)?(?: (?:que|para))?(?: (?:se|te|lo|esto|la pantalla|todo))* ?(?:(?:vea|lea|entienda|ver|leer)(?:te|lo|se)? mejor|mas (?:legible|facil de (?:leer|ver)|nitid[oa]))(?: la pantalla| esto| todo)?");

    static String limpia(String frase) {
        String l = Ordenes.llano(frase).replaceAll("[^a-z0-9 ]", " ").replaceAll("\\s+", " ").trim();
        String antes;
        do { antes = l; l = l.replaceFirst("^(?:oye|oiga|mira|mire|ay|uy|uf|es que|pues|bueno|a ver|ve|hey|nexa|por favor|porfa|porfavor|amor|mija|ya|y|yo|ahora|tu) (?=.)", "").replaceFirst("(?<=.) (?:por favor|porfa|porfavor|gracias|pues|nexa|ome|parce|si|mija|oiste)$", ""); } while (!antes.equals(l));
        return l;
    }

    /** «no veo bien», «ponme la letra más grande», «sube el contraste», «letra normal» → un paso «lectura»; null si no habla de eso. */
    static String entender(String frase) {
        String l = limpia(frase);
        if (l.isEmpty() || l.split(" ").length > 16) return null;
        // «Lectura clara», dicha por su nombre
        if (l.matches(".*\\b(?:lectura clara|modo (?:de )?(?:lectura|vista cansada|baja vision|alto contraste)|letra clara)\\b.*") && !OTRA_COSA.matcher(l).matches())
            return clara(!l.matches(".*\\b(?:" + APAGA + ")\\b.*"));
        if (l.matches(".*\\bcontrastes?\\b.*") && !OTRA_COSA.matcher(l).matches()) {
            if (l.matches(".*\\b(?:" + APAGA + "|baj\\w*|menos|reduc\\w*|disminu\\w*|normal|como (?:antes|estaba)|mucho|demasiado)\\b.*")) return clara(false);
            return l.matches("(?:el )?contraste|(?:que es|para que|cuanto|cual)\\b.*") ? null : clara(true);
        }
        if (l.matches("(?:casi )?no (?:veo|se ve) (?:muy )?bien (?:en )?la pantalla")) return null;      // la pantalla, no la letra: es la luz (sube el brillo)
        if (NO_VEO.matcher(l).matches() || MEJOR.matcher(l).matches()) return Ordenes.paso("lectura", "clara", "si", "segun", l.matches(".*\\b(?:leo|leer\\w*|lee|lea|dice)\\b.*") ? "leer" : "vista");
        boolean letra = l.matches(".*\\b(?:" + LETRA + ")\\b.*"), tamano = l.matches(".*\\b(?:grande|grandes|grandot[ea]s?|grandecit[ao]s?|grandisim[ao]s?|gigantes?|enormes?|pequen\\w*|chiqui\\w*|chic[ao]s?|diminut\\w*|tamano|agrand\\w*|engrand\\w*|achic\\w*|encog\\w*|ampli\\w*|aument\\w*|aumento|crec\\w*|crezca\\w*|sub\\w*|baj\\w*|reduc\\w*|disminu\\w*|normal\\w*|maximo|tope|gord[ao]s?|grues[ao]s?|negrita|como (?:antes|estaba)|original|clar[ao]s?|nitid[ao]s?|fuertes?|marcad[ao]s?|oscur[ao]s?|mejor|menos|mas)\\b.*");
        if (!letra || !tamano || OTRA_COSA.matcher(l).matches()) return null;
        // «la letra de…» algo que no es Nexa ni la pantalla es de otra cosa
        if (l.matches(".*\\b(?:letras?|textos?) (?:de|del|para) (?!nexa\\b|la app\\b|la aplicacion\\b|la pantalla\\b|aqui\\b|ahi\\b|esto\\b|esta app\\b|(?:mi |el |este )?(?:celular|telefono|cel)\\b|tu\\b|tus\\b|la burbuja\\b|(?:un )?tamano\\b).*")) return null;
        String queja = "(?:esta|estan|quedo|quedaron|se ve|se ven|es|son|sale|salen|veo|tan|demasiado|la tienes|la pusiste|anda)";
        String chica = "(?:pequen\\w*|chiqui\\w*|chic[ao]s?|diminut\\w*)", grande = "(?:grandes?|grandot[ea]s?|grandisim[ao]s?|gigantes?|enormes?)";
        boolean seQueja = l.matches(".*\\b" + queja + "\\b.*") && !l.matches(".*\\b(?:pon\\w*|quiero|necesito|dej\\w*|haz\\w*|cambi\\w*|agrand\\w*|achic\\w*|sub\\w*|baj\\w*|aument\\w*)\\b.*");
        if (seQueja && l.matches(".*\\b" + chica + "\\b.*")) return tam("mas");
        if (seQueja && l.matches(".*\\b" + grande + "\\b.*")) return tam("menos");
        // «agranda esa letra tan chiquita» y «achica esa letra tan grande»: manda el verbo
        if (l.matches(".*\\b(?:agrand\\w*|engrand\\w*|aument\\w*|ampli\\w*|sub\\w*|crec\\w*|crezca\\w*)\\b.*") && !l.matches(".*\\b(?:no|sin) (?:la |me |le )?(?:agrand|engrand|aument|ampli|sub|crec|crezca)\\w*.*"))
            return tam(l.matches(".*\\b(?:maximo|tope|todo lo que|lo mas)\\b.*") ? "3" : "mas");
        if (l.matches(".*\\b(?:achic\\w*|encog\\w*|reduc\\w*|disminu\\w*|baj\\w*)\\b.*")) return tam("menos");
        if (l.matches(".*\\b(?:normal\\w*|como (?:antes|estaba)|original)\\b.*")) return tam("normal");
        if (l.matches(".*\\b(?:menos (?:grande|grandes)|mas " + chica + ")\\b.*")) return tam("menos");
        if (l.matches(".*\\bmenos " + chica + "\\b.*")) return tam("mas");
        if (l.matches(".*\\b(?:muy grandes?|bien grandes?|re grandes?|super grandes?|grandot[ea]s?|grandisim[ao]s?|gigantes?|enormes?|maximo|tope|lo mas grandes?|la mas grande|las mas grandes|mas grandes? (?:que|posible).*)\\b.*")) return tam("3");
        if (l.matches(".*\\b(?:grandes?|grandecit[ao]s?)\\b.*")) return tam("mas");
        if (l.matches(".*\\b" + chica + "\\b.*")) return tam("normal");
        if (l.matches(".*\\b(?:grues[ao]s?|gord[ao]s?|negrita|clar[ao]s?|nitid[ao]s?|fuertes?|marcad[ao]s?|oscur[ao]s?|mejor)\\b.*")) return clara(!l.matches(".*\\b(?:menos|" + APAGA + ")\\b.*"));
        if (l.matches(".*\\b(?:cambi\\w*|tamano)\\b.*")) return tam("cual");
        return null;
    }

    /** Tras cambiar la letra, «más grande», «otro poquito», «así no, más pequeña», sin nombrarla. */
    static String seguido(String frase) {
        String l = limpia(frase).replaceFirst("^(?:asi no|no|todavia|aun|otro|un)(?: un)? ?", "").replaceFirst("^(?:poco|poquito|tantico) ?", "").trim();
        if (l.matches("(?:ponla |ponlo |dejala |hazla )?(?:un poco |un poquito )?mas (?:grande|grandecita)|agrandala(?: mas)?|mas todavia")) return tam("mas");
        if (l.matches("(?:ponla |ponlo |dejala |hazla )?(?:un poco |un poquito )?(?:mas (?:pequen\\w*|chiqui\\w*|chica)|menos(?: grande)?)|achicala|muy grande|(?:esta|quedo) muy grande")) return tam("menos");
        if (l.matches("(?:ponla |dejala |dejalo |vuelvela |ponlo )?(?:normal|como (?:antes|estaba))")) return tam("normal");
        return null;
    }

    private static String clara(boolean si) { return Ordenes.paso("lectura", "clara", si ? "si" : "no"); }
    private static String tam(String cual) { return Ordenes.paso("lectura", "letra", cual); }

    // ── Lo que hace cada pedido ─────────────────────────────────────────────────────
    static final class Cambio {
        final boolean clara; final int guardado; final String dicho;
        Cambio(boolean clara, int guardado, String dicho) { this.clara = clara; this.guardado = guardado; this.dicho = dicho; }
    }

    /** Encender o apagar, desde Ajustes o hablando: al encender, una letra «normal» sube a «grande»; al apagar, lo que la persona eligió se queda. */
    static int alEncender(boolean si, int guardado) { return si && guardado == 0 ? -1 : guardado; }

    /**
     * Qué queda y qué se dice. telefono: la letra del teléfono (1 = normal).
     * «No veo bien» con todo encendido sube un paso la letra: es la misma persona pidiendo un poco más.
     */
    static Cambio pide(boolean clara, int guardado, float telefono, String quiereClara, String letra, String segun) {
        int tam = tamano(clara, guardado), tope = Math.max(ultimoUtil(telefono), tam);
        if (!quiereClara.isEmpty()) {
            boolean si = "si".equals(quiereClara);
            if (si && clara) {
                if (segun.isEmpty()) return new Cambio(true, guardado, "Lectura clara ya está encendida. Si quieres, di «letra más grande».");
                if (tam >= tope) return new Cambio(true, guardado, "Ya tengo el mayor contraste y la letra más grande. Si quieres, di «lee la pantalla» y te la leo.");
                return new Cambio(true, tam + 1, "Listo, te puse la letra " + TAMANOS[tam + 1] + ".");
            }
            if (!si && !clara) return new Cambio(false, guardado, "Lectura clara ya está apagada.");
            int g = alEncender(si, guardado);
            return new Cambio(si, g, si ? "Listo, encendí Lectura clara: más contraste y letra " + TAMANOS[tamano(true, g)] + "." + ("vista".equals(segun) ? " Si es por la luz, di «sube el brillo»." : "leer".equals(segun) ? " Si quieres que te lo lea yo, di «lee la pantalla»." : "")
                : "Listo, apagué Lectura clara." + (tamano(false, g) > 0 ? " La letra sigue " + TAMANOS[tamano(false, g)] + "." : ""));
        }
        if ("cual".equals(letra)) return new Cambio(clara, guardado, "Mi letra está en tamaño " + TAMANOS[tam] + ". Dime «más grande», «más pequeña» o «normal».");
        int n = "mas".equals(letra) ? tam + 1 : "menos".equals(letra) ? tam - 1 : "normal".equals(letra) ? 0 : letra.matches("[0-3]") ? Integer.parseInt(letra) : tam;
        if (n < 0) return new Cambio(clara, guardado, "Mi letra ya está en el tamaño normal, que sigue la de tu teléfono.");
        if (n > tope) return new Cambio(clara, tam, "Ya está lo más grande que puedo.");
        if (n == tam) return new Cambio(clara, n, n == 3 ? "Ya está lo más grande que puedo." : "Mi letra ya está en tamaño " + TAMANOS[n] + ".");
        return new Cambio(clara, n, "Listo, mi letra quedó " + ("menos".equals(letra) && n > 0 ? "más pequeña" : n == 0 ? "en tamaño normal" : TAMANOS[n]) + ".");
    }
}
