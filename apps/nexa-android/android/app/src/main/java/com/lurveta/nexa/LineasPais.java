package com.lurveta.nexa;

/**
 * Los números de cada país para la respuesta de ayuda: el de emergencias y el de apoyo, con cómo se marca y cómo se lee. Sale de
 * modulos/nexus/numeros-por-pais.json (servidor), que trae la página oficial de cada uno. Si cambia una, cambia la otra.
 * Sin número confirmado no se muestra ninguno ni se inventa. Java puro.
 */
final class LineasPais {
    private LineasPais() {}
    /** País, emergencias (marcar, leer), apoyo (marcar, leer). */
    private static final String[][] PAISES = {
        { "CO", "123", "123", "106", "106" },
        { "PE", "106", "106", "113", "113" },
        { "CL", "131", "131", "*4141", "*4141" },
        { "BR", "192", "192", "188", "188" },
        { "AR", "911", "911", "08009990091", "0800-999-0091" },
        { "EC", "911", "911", null, null },
        { "BO", "110", "110", null, null },
        { "PY", "141", "141", "155", "155" },
        { "MX", "911", "911", "8009112000", "800 911 2000" },
        { "US", "911", "911", "988", "988" },
        { "CA", "911", "911", "988", "988" },
        { "CA-NU", null, null, "988", "988" },
        { "ES", "112", "112", "024", "024" },
        { "PR", "911", "911", "988", "988" },
        { "DO", "911", "911", null, null },
        { "UY", "911", "911", "08000767", "0800 0767" },
        { "VE", "911", "911", null, null },
        { "PA", "911", "911", null, null },
        { "CR", "911", "911", null, null },
        { "SV", "911", "911", null, null },
        { "HN", "911", "911", null, null },
        { "GT", "122", "122", null, null },
        { "NI", "128", "128", null, null },
        { "GB", "999", "999", null, null } };
    private static final String UE = " AT BE BG CY CZ DE DK EE FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK ";
    private static final String[][] ZONAS = {
        { "ES", " Europe/Madrid Atlantic/Canary Africa/Ceuta " },
        { "GB", " Europe/London Europe/Belfast " },
        { "AT", " Europe/Vienna " },
        { "BE", " Europe/Brussels " },
        { "BG", " Europe/Sofia " },
        { "CY", " Asia/Nicosia Europe/Nicosia " },
        { "CZ", " Europe/Prague " },
        { "DE", " Europe/Berlin Europe/Busingen " },
        { "DK", " Europe/Copenhagen " },
        { "EE", " Europe/Tallinn " },
        { "FI", " Europe/Helsinki " },
        { "FR", " Europe/Paris " },
        { "GR", " Europe/Athens " },
        { "HR", " Europe/Zagreb " },
        { "HU", " Europe/Budapest " },
        { "IE", " Europe/Dublin " },
        { "IT", " Europe/Rome " },
        { "LT", " Europe/Vilnius " },
        { "LU", " Europe/Luxembourg " },
        { "LV", " Europe/Riga " },
        { "MT", " Europe/Malta " },
        { "NL", " Europe/Amsterdam " },
        { "PL", " Europe/Warsaw " },
        { "PT", " Europe/Lisbon Atlantic/Madeira Atlantic/Azores " },
        { "RO", " Europe/Bucharest " },
        { "SE", " Europe/Stockholm " },
        { "SI", " Europe/Ljubljana " },
        { "SK", " Europe/Bratislava " },
        { "US", " America/New_York America/Detroit America/Kentucky/Louisville America/Kentucky/Monticello America/Indiana/Indianapolis America/Indianapolis America/Indiana/Vincennes America/Indiana/Winamac America/Indiana/Marengo America/Indiana/Petersburg America/Indiana/Vevay America/Indiana/Tell_City America/Indiana/Knox America/Chicago America/Menominee America/North_Dakota/Center America/North_Dakota/New_Salem America/North_Dakota/Beulah America/Denver America/Boise America/Phoenix America/Los_Angeles America/Anchorage America/Juneau America/Sitka America/Metlakatla America/Yakutat America/Nome America/Adak Pacific/Honolulu " },
        { "CA", " America/Toronto America/Montreal America/Vancouver America/Edmonton America/Winnipeg America/Halifax America/St_Johns America/Regina America/Moncton America/Glace_Bay America/Goose_Bay America/Swift_Current America/Whitehorse America/Dawson America/Dawson_Creek America/Fort_Nelson America/Creston America/Inuvik America/Yellowknife America/Thunder_Bay America/Nipigon America/Rainy_River America/Atikokan America/Blanc-Sablon " },
        { "CA-NU", " America/Iqaluit America/Rankin_Inlet America/Resolute America/Cambridge_Bay America/Pangnirtung " } };

    /** El país (dos letras) por la zona horaria, para los que Socorro no trae. "" si no se sabe. */
    static String deZona(String zona) {
        if (zona == null || zona.trim().isEmpty()) return "";
        for (String[] z : ZONAS) if (z[1].contains(" " + zona.trim() + " ")) return z[0];
        return "";
    }

    /** La línea que cierra todo aviso que deja sin respuesta. Sin número confirmado no se inventa ninguno. Igual en el servidor (ayuda.js, conNumero). */
    private static final java.util.regex.Pattern FINAL = java.util.regex.Pattern.compile("(?s)^(.*\\S)\\s+(Si estás en peligro, [^.]*\\.)\\s*$");
    /** 0.7.2: como la dice todavía el servidor. Oída de vuelta pedía ayuda («emergencia, llama al 123»); la de ahora, ni entera ni en pedazos. */
    private static final java.util.regex.Pattern VIEJA = java.util.regex.Pattern.compile("Si es una emergencia[^.]*, llama (?:también )?al [^.]*\\.");
    static String alDia(String t, String linea) { return t == null ? null : VIEJA.matcher(t).replaceAll(java.util.regex.Matcher.quoteReplacement(linea)); }
    /** Ese aviso con la línea al final, una sola vez. */
    static String conAviso(String t, String linea) { t = t == null ? "" : alDia(t.trim(), linea); return t.isEmpty() ? linea : t.contains("Si estás en peligro, ") ? t : (t.matches("(?s).*[.!?…]$") ? t : t + ".") + " " + linea; }
    /** En voz el número va primero: así lo último que suena no es el 123, que el micrófono al abrirse podría tomar por un pedido. */
    static String enVoz(String t) { java.util.regex.Matcher m = t == null ? null : FINAL.matcher(t); return m != null && m.matches() ? m.group(2) + " " + m.group(1) : t; }
    static String aviso(AyudaCaso.Linea l) { return l == null || l.nT == null ? "Si estás en peligro, busca el número de emergencias de tu país." : "Si estás en peligro, el número de tu país es el " + l.nT + "."; }

    /** `pais`: por la red, la SIM o la zona horaria, en ese orden; "" si no se sabe. */
    static AyudaCaso.Linea de(String pais, String zona) {
        String p = pais == null ? "" : pais.trim().toUpperCase(java.util.Locale.ROOT), z = deZona(zona); if (p.isEmpty()) p = z;
        if (p.equals("CA") && z.equals("CA-NU")) p = z;
        for (String[] f : PAISES) if (f[0].equals(p)) return new AyudaCaso.Linea(f[1], f[2], f[3], f[4], p.equals("CO"));
        return !p.isEmpty() && UE.contains(" " + p + " ") ? new AyudaCaso.Linea("112", "112", null, null, false) : new AyudaCaso.Linea(null, null, null, null, false);
    }
}
