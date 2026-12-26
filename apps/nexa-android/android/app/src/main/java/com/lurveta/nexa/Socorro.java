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

    /** ¿Además pide ayuda («ayuda», «auxilio»)? «¿Me ayudas a llamar a la policía?» es pedir la llamada, no gritar ayuda. */
    static boolean grita(String texto) { return llano(texto).replaceAll("\\b(?:me |nos )?ayud(?:a|e|as|en|ame|eme|enme|anos) (?:a|con) .*", "").matches(".*\\b(?:ayuda|ayudame|ayudeme|ayudenme|ayudanos|auxilio|socorro)\\b.*"); }

    /** 0: no pide la línea de emergencias; 1: la pide; 2: la pide y además pide ayuda, así que también se avisa a sus contactos. `pasos`: lo que entendieron las órdenes. */
    static int cual(String texto, String pasos) {
        if (pasos == null || !pasos.startsWith("[{\"tipo\":\"emergencia\",") || pasos.indexOf("\"tipo\"", 9) > 0) return 0;
        if (pasos.contains("\"modo\":\"linea\"")) return grita(texto) ? 2 : 1;
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("\"contacto\":\"([^\"]*)\"").matcher(pasos); return m.find() && servicio(m.group(1)) ? 2 : 0;
    }
    private static final java.util.regex.Pattern NOMBRA = java.util.regex.Pattern.compile("bulan|poli[cs]ia|bo[mn]bero|patrulla|paramedic|emergencia|123|911|112|1 2 3|uno dos tres|nueve (?:uno|once)");
    static int cual(String texto) { return NOMBRA.matcher(llano(texto)).find() ? cual(texto, Ordenes.entender(texto)) : 0; }      // casi ninguna frase lo nombra: no se entiende dos veces
    /** Lo que no espera: pedir ayuda o pedir la línea de emergencias. */
    static boolean urgente(String texto) { return Ordenes.esEmergencia(texto) || cual(texto) > 0; }
}
