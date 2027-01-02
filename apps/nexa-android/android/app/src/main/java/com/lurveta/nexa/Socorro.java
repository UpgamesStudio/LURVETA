package com.lurveta.nexa;

/**
 * 0.7.0: cuando la persona nombra la policía, la ambulancia, los bomberos o el número de emergencias, eso va primero. Nunca se cambia por un
 * contacto con un nombre parecido («Carlos Policía»), y no hace fila detrás de otra cosa ni de una pregunta de Nexa.
 * Java puro, sin Android: pruebas/SocorroPrueba.java.
 */
final class Socorro {
    private Socorro() {}
    private static final String ANTES = "(?:(?:a|al|la|el|los|las|una|un|unos|de|linea|numero|ya|mismo|rapido|urgente|pronto|por favor|porfa|ahora) )*",
        SERVICIO = "(?:h?a[mn]bulan[cs]ias?|poli[cs]ias?(?: nacional)?|bo[mn]beros?|patrulla|paramedicos?|emergencias?|123|911|112|1 2 3|uno dos tres|nueve (?:uno uno|once))",
        DESPUES = "(?: (?:por favor|porfa|ya|ya mismo|rapido|urgente|pronto|aqui|de una|ahora|auxilio|ayuda|nexa))*(?:(?: que| porque| pues| y) .*)?";
    private static String llano(String t) { return Parecido.llano(t == null ? "" : t).replaceAll("[^a-z0-9ñ ]", " ").replaceAll("\\s+", " ").trim(); }

    /** ¿Ese «contacto» es en realidad la policía, la ambulancia, los bomberos o el número de emergencias? */
    static boolean servicio(String contacto) { String l = llano(contacto); return l.matches(ANTES + SERVICIO + DESPUES) || l.matches(".* y " + ANTES + SERVICIO + DESPUES); }

    private static final String CENTRO = "(?:hospital|clinica|urgencias|cruz roja|(?:medic|doctor|enfermer)[oa]?s?|centro (?:medico|de salud|de urgencias)|puesto de salud|defensa civil)(?: (?:mas )?cercan[oa]| de turno| de urgencias| de urgencia)?";
    /** ¿Pide un hospital o un médico cualquiera, sin nombre propio? «Mi médico» o «el doctor Pérez» son alguien suyo. */
    /** «No sé», «no estoy seguro», «no te oí»: empieza por «no» y no es un «no». Con eso se vuelve a preguntar; nunca se da por contestado. */
    static boolean duda(String llano) { return llano != null && llano.trim().matches("(?:(?:ay|uy|eh|mm+|pues|nexa|la verdad|ya|yo|es que) )*no (?:(?:lo |la )?se(?=$| (?:que|si|cual|como|bien|nada|pero|la verdad|nexa|por|porque|no|yo|ahora|todavia)\\b)|(?:estoy|ando) (?:muy |tan |del todo )?segur[oa]|tengo (?:ni )?(?:idea|claro)|(?:te |le |la |lo )?(?:entiendo|entendi|oigo|oi|escucho|escuche)|sabria|recuerdo|me acuerdo)\\b.*"); }
    static boolean salud(String contacto) { return llano(contacto).matches(ANTES + CENTRO + DESPUES); }
    /** Lo pedido sin sus artículos: «un médico» → «médico». */
    static String sinArticulo(String contacto) { return (contacto == null ? "" : contacto.trim()).replaceAll("(?i)^(?:(?:a|al|la|el|los|las|una|un|unos) )+", ""); }

    /** ¿Además pide ayuda («ayuda», «auxilio»)? «¿Me ayudas a llamar a la policía?» es pedir la llamada, no gritar ayuda. */
    static boolean grita(String texto) { return llano(texto).replaceAll("\\b(?:me |nos )?ayud(?:a|e|as|en|ame|eme|enme|anos) (?:a|con) .*", "").matches(".*\\b(?:ayuda|ayudame|ayudeme|ayudenme|ayudanos|auxilio|socorro)\\b.*"); }

    /** 0: no pide la línea de emergencias; 1: la pide; 2: la pide y además pide ayuda, así que también se avisa a sus contactos. `pasos`: lo que entendieron las órdenes. */
    static int cual(String texto, String pasos) {
        if (pasos == null || !pasos.startsWith("[{\"tipo\":\"emergencia\",") || pasos.indexOf("\"tipo\"", 9) > 0) return 0;
        if (pasos.contains("\"modo\":\"linea\"")) return grita(texto) ? 2 : 1;
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("\"contacto\":\"([^\"]*)\"").matcher(pasos); return m.find() && servicio(m.group(1)) ? 2 : 0;
    }
    private static final java.util.regex.Pattern NOMBRA = java.util.regex.Pattern.compile("bulan|poli[cs]ia|bo[mn]bero|patrulla|paramedic|emergencia|123|911|112|1 2 3|uno dos tres|nueve (?:uno|once)");
    /** ¿Nombra la línea o un servicio, o solo cuenta que hay peligro? */
    static boolean nombra(String texto) { return NOMBRA.matcher(llano(texto)).find(); }
    static int cual(String texto) { return NOMBRA.matcher(llano(texto)).find() || texto != null && Varias.peligro(texto) != null ? cual(texto, Ordenes.entender(texto)) : 0; }      // casi ninguna frase lo nombra: no se entiende dos veces
    // ── «Ayuda, me caí» y «ayúdame» (0.7.1) ──────────────────────────────────────────────────────────────────────
    private static final String ANTES_DE = "(?:(?:nexa|oye|ey|hey|ay|uy|dios|dios mio|por favor|porfa|porfavor|que|es que|creo que|rapido|ya|pronto|y|se) )*", TRAS = "(?: (?:nexa|por favor|porfa|porfavor|ya|ya mismo|rapido|urgente|pronto|ahora|de una|aqui|aca|ay|dios mio))*",
        CLAMA = "(?:ayuda|auxilio|socorro|emergencia)", PIDE = "(?:ayud(?:ame|eme|enme|anos|enos|emen)|(?:necesito|necesitamos) (?:tu |su )?ayuda|que alguien me ayude)",
        QUIEN = "(?:mi |el |la |un |una )(?:mama|mamita|mami|papa|papito|papi|madre|padre|hij[oa]|hijit[oa]|bebe|bebit[oa]|nin[oa]|abuel[oa]|abuelit[oa]|niet[oa]|herman[oa]|herman?it[oa]|ti[oa]|prim[oa]|sobrin[oa]|espos[oa]|marido|mujer|novi[oa]|pareja|suegr[oa]|amig[oa]|vecin[oa]|senora?|viejit[oa])",
        DONDE = "(?: (?:en|por|de|del|desde|al|a|contra) (?:(?:la|el|las|los|mi|un|una) )?(?:bano|ducha|tina|escaleras?|escalon(?:es)?|gradas?|cama|silla|mesa|cocina|sala|cuarto|pieza|patio|calle|anden|acera|casa|moto|bicicleta|bici|cicla|techo|tejado|arbol|piso|suelo|via|carretera|parque|terraza|balcon|hueco|caballo|jardin|garaje|puerta|pared))",
        DURO = "(?: (?:muy |bien |re )?(?:duro|feo|fuerte|horrible))",
        CAIDA = "(?:(?:acabo de caerme|me acabo de caer|(?:yo )?me (?:cai|resbale|desmaye|desplome|accidente|golpee|lastime|heri|fracture|atropellaron)|nos (?:caimos|accidentamos|chocamos|atropellaron)|" + QUIEN + " se (?:cayo|resbalo|desmayo|desplomo|accidento|golpeo|lastimo|hirio|fracturo)|se (?:cayo|desmayo|desplomo|accidento) " + QUIEN + "|(?:tuve|tuvimos|hubo) un accidente)" + DURO + "?" + DONDE + "{0,2}" + DURO + "?(?: (?:y )?(?:me duele(?: mucho)?|estoy sol[oa]|estoy herid[oa]))?)",
        RARO = "(?:(?:me siento|estoy) (?:muy |re |bien )?(?:mal|maread[oa]|debil|herid[oa]|atrapad[oa]|encerrad[oa]|en peligro)|me duele (?:mucho )?(?:el pecho|el corazon|la cabeza|el brazo|la pierna|la espalda|la barriga|el estomago)(?: mucho)?)";
    private static final java.util.regex.Pattern PASO_ALGO = java.util.regex.Pattern.compile("^" + ANTES_DE + "(?:(?:" + CLAMA + "|" + PIDE + ")" + TRAS + " " + ANTES_DE + ")+" + CAIDA + TRAS + "(?: " + ANTES_DE + "(?:" + CLAMA + "|" + PIDE + ")" + TRAS + ")*$|^" + ANTES_DE + CAIDA + TRAS + "(?: " + ANTES_DE + "(?:" + CLAMA + "|" + PIDE + ")" + TRAS + ")+$"),
        A_GRITOS = java.util.regex.Pattern.compile("^" + ANTES_DE + "(?:ayuda|auxilio|socorro)" + TRAS + "(?: (?:ayuda|auxilio|socorro)" + TRAS + ")+$"),
        SOLA = java.util.regex.Pattern.compile("^" + ANTES_DE + "(?:" + PIDE + TRAS + "(?: " + ANTES_DE + "(?:" + CLAMA + "|" + PIDE + ")" + TRAS + ")*(?: " + ANTES_DE + RARO + ")?|" + CLAMA + TRAS + "(?: " + ANTES_DE + PIDE + TRAS + ")+|" + CLAMA + TRAS + " " + ANTES_DE + RARO + ")" + TRAS + "$");
    /** 2: «ayuda, me caí», «ayúdenme, mi mamá se cayó»: es pedir ayuda, igual que «ayuda» a secas. 1: «ayúdame» sola, «ayuda, me siento mal»: hay que
     *  preguntar «¿Es una emergencia?». 0: «ayúdame con la tarea», «ayuda, me caí de la risa» y todo lo demás. */
    static int nivel(String texto) { String l = llano(texto); return l.length() > 160 ? 0 : A_GRITOS.matcher(l).matches() || PASO_ALGO.matcher(l).matches() ? 2 : SOLA.matcher(l).matches() ? 1 : 0; }

    /** Lo que no espera: pedir ayuda o pedir la línea de emergencias. */
    static boolean urgente(String texto) { return Ordenes.esEmergencia(texto) || cual(texto) > 0; }

    // ── Qué número es ──────────────────────────────────────────────────────────────────────────────────────────
    private static final String[][] ZONAS = {
        { "co", "Bogota" }, { "mx", "Mexico_City|Cancun|Merida|Monterrey|Chihuahua|Ciudad_Juarez|Ojinaga|Matamoros|Mazatlan|Bahia_Banderas|Hermosillo|Tijuana|Ensenada" }, { "pe", "Lima" }, { "cl", "Santiago|Punta_Arenas|Coyhaique|Easter" },
        { "ar", "Buenos_Aires|Argentina/.*|Cordoba|Mendoza" }, { "ve", "Caracas" }, { "ec", "Guayaquil|Galapagos" }, { "bo", "La_Paz" }, { "py", "Asuncion" }, { "uy", "Montevideo" }, { "pa", "Panama" }, { "cr", "Costa_Rica" }, { "do", "Santo_Domingo" },
        { "sv", "El_Salvador" }, { "hn", "Tegucigalpa" }, { "gt", "Guatemala" }, { "ni", "Managua" }, { "pr", "Puerto_Rico" }, { "br", "Sao_Paulo|Bahia|Fortaleza|Recife|Maceio|Belem|Manaus|Cuiaba|Campo_Grande|Porto_Velho|Boa_Vista|Rio_Branco|Araguaina|Santarem|Noronha|Eirunepe" },
        { "es", "Madrid|Canary|Ceuta" }, { "us", "New_York|Chicago|Denver|Phoenix|Los_Angeles|Anchorage|Honolulu|Detroit|Boise" } };
    private static String iso(String p) { return p == null || !p.trim().matches("[A-Za-z]{2}") ? "" : p.trim().toLowerCase(java.util.Locale.ROOT); }
    /** Dónde está el celular: la red a la que está pegado; sin red, la SIM; sin ninguna, la zona horaria. El idioma no dice dónde está. "" si no se sabe. */
    static String pais(String red, String sim, String zona) {
        if (!iso(red).isEmpty()) return iso(red); if (!iso(sim).isEmpty()) return iso(sim);
        for (String[] z : ZONAS) if (zona != null && zona.matches("(?:America|Europe|Pacific|Atlantic|Africa)/(?:" + z[1] + ")")) return z[0];
        return "";
    }
    private static String deTabla(String pais) {
        switch (pais) {
            case "co": return "123"; case "es": return "112"; case "pe": return "105"; case "cl": return "133"; case "br": return "190"; case "bo": return "110";
            case "mx": case "us": case "ca": case "ar": case "ec": case "ve": case "py": case "uy": case "pa": case "cr": case "do": case "sv": case "hn": case "gt": case "ni": case "pr": return "911";
            default: return "";
        }
    }
    /** `android`: lo que trae Android para ese país, { número, "p" si es la policía y "a" si es la ambulancia }. Confirma el de la tabla o, si no lo trae, escoge el de la policía o la ambulancia. */
    static String numero(String pais, java.util.List<String[]> android) {
        String t = deTabla(iso(pais)); if ("co".equals(iso(pais)) || android == null || android.isEmpty()) return t.isEmpty() ? "112" : t;
        for (String[] n : android) if (n[0].equals(t)) return t;
        for (String quiere : new String[] { "pa", "p", "a" }) for (String[] n : android) if (n[0].matches("\\d{2,6}") && (quiere.length() == 2 ? n[1].contains("p") && n[1].contains("a") : n[1].contains(quiere))) return n[0];
        return t.isEmpty() ? "112" : t;
    }
}
