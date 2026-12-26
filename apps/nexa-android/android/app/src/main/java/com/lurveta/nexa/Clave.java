package com.lurveta.nexa;

import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// La palabra que despierta a Nexa, vista como la escribe el reconocedor de voz del teléfono, que no conoce «nexa» y
// a veces la vuelve otra palabra. Reglas puras (sin Android) para poder probarlas una por una.
//  · Exacta: «nexa» o una de sus formas de siempre, en cualquier parte de la frase. Vale como hasta ahora.
//  · Parecida: una palabra que suena casi igual («next», «nexo», «anexa», «alexa»…), SOLO al empezar la frase o tras
//    «oye / hey / hola». Despierta, pero con cuidado: lo que envíe o llame pide un «sí», porque pudo no ser para ella.
// El reconocedor entrega varias versiones de lo que oyó: se miran todas, no solo la primera.
final class Clave {
    private Clave() {}

    static final class Oida {
        /** Lo que viene después de la palabra ("" si solo se dijo «nexa»). */
        final String orden;
        /** No fue «nexa» tal cual, sino una palabra parecida al empezar. */
        final boolean parecida;
        Oida(String o, boolean p) { orden = o; parecida = p; }
    }

    private static final Pattern EXACTA = Pattern.compile("(?:^|\\s)(?:nexa|nexas|nexsa|neksa|necsa|nexia|neza|next a|nex a)(?=$|[\\s,.!?])");
    private static final String SALUDO = "(?:(?:oye|oiga|hey|ey|ei|hola|ok|okay|okey|a ver|hello|hi) )?";
    private static final Pattern PARECIDA = Pattern.compile("^" + SALUDO + "(?:nitza|nitsa|nitsha|netza|netsa|nekza|nicsa|next ha|next ah|nex ah|en exa|ne xa|nek sa|neck sa|nec sa|nexos|nexo|nexta|nexus|next|nexi|nexe|nexy|nexar|nexxa|nexada|nex|neexa|mexa|lexa|hexa|texa|anexa|anexo|alexa|nessa|nesa|necesa|neca)(?=$|[\\s,.!?])");

    /** Si lo dicho trae «nexa», la orden que viene después ("" si solo se dijo «nexa»); si no, null. */
    static String exacta(String dicho) {
        String o = tras(EXACTA, dicho);
        if (o == null) return null;
        // 0.6.11: llamarla no es nombrarla. «ayer nexa me apagó la tele» o «le dije a nexa que…» la nombran en una charla:
        // no la despiertan. Vale al empezar (con hasta dos palabras antes: «bueno nexa», «ay oye nexa») o al final de una
        // frase corta dicha a ella («¿qué hora es, nexa?»), que se toma como una orden dicha con un nombre parecido: solo
        // vale si es una orden clara.
        String l = Ordenes.llano(dicho).replaceAll("[¿¡]", "").trim();
        Matcher m = EXACTA.matcher(l);
        if (!m.find()) return o;
        String antes = l.substring(0, m.start()).replaceAll("[,.:;!?]", " ").trim();
        int n = antes.isEmpty() ? 0 : antes.split("\\s+").length;
        // lo de antes solo puede ser un saludo o una muletilla, no el comienzo de otra frase
        if (n <= 3 && (antes.isEmpty() || antes.matches("^(?:(?:buenos dias|buenas tardes|buenas noches|buenas|buen dia|oye|oiga|hey|ey|ei|hola|ok|okay|okey|a ver|bueno|ay|uy|eh|mira|este|pues|ya|disculpa|perdon|ome|parce|che|y)\\s*)+$"))) return o;
        return null;
    }

    /** 0.6.11: «nexa» al final de una frase corta («pon música, nexa»): lo de antes, o null. */
    static String alFinal(String dicho) {
        if (dicho == null) return null;
        String l = Ordenes.llano(dicho).replaceAll("[¿¡?!.,]", " ").replaceAll("\\s+", " ").trim();
        Matcher m = Pattern.compile("^(.+?)\\s+(?:nexa|nexas|nexsa|neksa|necsa|nexia|neza)$").matcher(l);
        if (!m.find()) return null;
        String antes = m.group(1).trim();
        int n = antes.split("\\s+").length;
        return n >= 2 && n <= 7 ? antes : null;
    }

    /** Lo mismo para una palabra parecida a «nexa», que solo cuenta al empezar la frase. */
    static String parecida(String dicho) { return tras(PARECIDA, dicho); }

    private static String tras(Pattern p, String dicho) {
        if (dicho == null) return null;
        String l = Ordenes.llano(dicho).replaceAll("[¿¡]", "");
        Matcher m = p.matcher(l);
        if (!m.find()) return null;
        String resto = l.length() == dicho.length() ? dicho.substring(m.end()) : l.substring(m.end());
        return resto.replaceAll("^[\\s,.:;!?]+", "").trim();
    }

    /** De todas las versiones que entregó el reconocedor: primero una con «nexa» exacta; si no hay, una parecida. */
    static Oida entender(List<String> versiones) {
        if (versiones == null) return null;
        for (String v : versiones) { String o = exacta(v); if (o != null) return new Oida(o, false); }
        for (String v : versiones) { String o = alFinal(v); if (o != null) return new Oida(o, true); }
        for (String v : versiones) { String o = parecida(v); if (o != null) return new Oida(o, true); }
        return null;
    }

    /**
     * La palabra de lo oído que más se parece a «nexa», si alguna se parece (a dos letras o menos); si no, "".
     * Es solo esa palabra suelta, nunca la frase: sirve para saber en un teléfono concreto cómo escribe «nexa» su reconocedor.
     */
    static String casi(List<String> versiones) {
        if (versiones == null) return "";
        String mejor = ""; int nota = 3;
        for (String v : versiones) {
            if (v == null) continue;
            for (String t : Ordenes.llano(v).replaceAll("[^a-z0-9ñ ]", " ").trim().split("\\s+")) {
                if (t.length() < 3 || t.length() > 6) continue;
                int d = distancia(t.replace("ks", "x").replace("cs", "x"), "nexa");
                if (d < nota) { nota = d; mejor = t; }
            }
        }
        return mejor;
    }

    private static int distancia(String a, String b) {
        int[][] d = new int[a.length() + 1][b.length() + 1];
        for (int i = 0; i <= a.length(); i++) d[i][0] = i;
        for (int j = 0; j <= b.length(); j++) d[0][j] = j;
        for (int i = 1; i <= a.length(); i++)
            for (int j = 1; j <= b.length(); j++)
                d[i][j] = Math.min(Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1), d[i - 1][j - 1] + (a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1));
        return d[a.length()][b.length()];
    }
}
