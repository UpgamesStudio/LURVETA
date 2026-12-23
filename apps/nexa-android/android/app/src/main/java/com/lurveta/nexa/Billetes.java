package com.lurveta.nexa;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * De cuánto es un billete colombiano, a partir del texto que el teléfono leyó en su foto (familia vieja y nueva:
 * mil, 2 mil, 5 mil, 10 mil, 20 mil, 50 mil y 100 mil pesos). Java puro, sin Android: pruebas/BilletesPrueba.java.
 *
 * Reglas:
 * - Solo dice un valor si lo que leyó lo sostiene: las palabras («CINCUENTA MIL PESOS») o el número junto a «MIL»
 *   («50 MIL»). Un número suelto no basta: el billete trae fechas, series y firmas llenas de números.
 * - Si en la misma foto aparecen dos valores distintos, no dice ninguno.
 * - Nunca dice que un billete es auténtico: esto lee letras, no revisa marcas de seguridad.
 */
final class Billetes {
    private Billetes() {}

    static final int[] VALORES = { 1000, 2000, 5000, 10000, 20000, 50000, 100000 };

    private static final Map<String, Integer> PALABRAS = new LinkedHashMap<>();
    static {
        PALABRAS.put("cien", 100000); PALABRAS.put("cincuenta", 50000); PALABRAS.put("veinte", 20000); PALABRAS.put("diez", 10000);
        PALABRAS.put("cinco", 5000); PALABRAS.put("dos", 2000); PALABRAS.put("un", 1000);
    }
    private static final Pattern NUMERO = Pattern.compile("100|50|20|10|5|2|1");

    private static boolean numero(String t) { return t.matches("\\d+"); }

    /**
     * El valor en pesos que sostiene ese texto, 0 si no hay ninguno claro, -1 si aparecen dos distintos.
     * El texto llega como lo entregó el lector: en varias líneas, con mayúsculas y con errores.
     * Vale «CINCUENTA MIL», «50 MIL», «50.000 PESOS» y, para el de mil, «MIL PESOS». Un número sin «MIL» no vale, ni uno
     * pegado a otros números («2.50 MIL», una serie, una fecha).
     */
    static int valor(String leido) {
        if (leido == null) return 0;
        // Palabras de todo el texto, en orden. `fin[i]`: la palabra i es la última de su línea.
        java.util.List<String> p = new java.util.ArrayList<>();
        java.util.List<Boolean> fin = new java.util.ArrayList<>();
        for (String linea : leido.split("\\n")) {
            // el lector confunde O con 0 y la I con 1 justo donde más importa
            String l = Parecido.llano(linea).replaceAll("(?<=\\d)o(?=\\b|\\d)", "0").replaceAll("\\bm1l\\b", "mil").replaceAll("\\bmii\\b", "mil");
            String[] t = l.replaceAll("[^a-z0-9 ]", " ").trim().split("\\s+");
            for (int k = 0; k < t.length; k++) if (!t[k].isEmpty()) { p.add(t[k]); fin.add(false); }
            if (!fin.isEmpty()) fin.set(fin.size() - 1, true);
        }
        int hallado = 0;
        boolean soloMil = false;
        for (int i = 0; i < p.size(); i++) {
            String t = p.get(i), antes = i > 0 ? p.get(i - 1) : "", antes2 = i > 1 ? p.get(i - 2) : "", sigue = i + 1 < p.size() ? p.get(i + 1) : "";
            // otro número justo antes, en la misma línea, lo vuelve parte de una cifra más larga
            boolean pegado = i > 1 && numero(antes2) && !fin.get(i - 2);
            int v = 0;
            if (t.equals("mil")) {
                if (PALABRAS.containsKey(antes)) v = PALABRAS.get(antes);
                else if (NUMERO.matcher(antes).matches() && !pegado) v = Integer.parseInt(antes) * 1000;
                else if (sigue.equals("pesos") && !(i > 0 && numero(antes) && !fin.get(i - 1))) soloMil = true;      // un número en la línea de arriba (la serie, el año) no cuenta
            } else if (t.equals("000") && sigue.equals("pesos") && NUMERO.matcher(antes).matches() && !pegado) v = Integer.parseInt(antes) * 1000;
            else if (t.matches("(?:100|50|20|10|5|2|1)000") && sigue.equals("pesos") && !(i > 0 && numero(antes) && !fin.get(i - 1))) v = Integer.parseInt(t);
            if (v == 0) continue;
            if (hallado != 0 && hallado != v) return -1;
            hallado = v;
        }
        return hallado == 0 && soloMil ? 1000 : hallado;
    }

    /** ¿El texto parece de un billete colombiano? (para no llamar billete a un recibo que diga «50 mil pesos») */
    static boolean pareceBillete(String leido) {
        String t = Parecido.llano(leido == null ? "" : leido.replace('\n', ' '));
        return t.matches(".*\\b(?:banco de la republica|republica de colombia|colombia)\\b.*");
    }

    static String dicho(int valor) {
        switch (valor) {
            case 1000: return "mil pesos";
            case 2000: return "2 mil pesos";
            case 5000: return "5 mil pesos";
            case 10000: return "10 mil pesos";
            case 20000: return "20 mil pesos";
            case 50000: return "50 mil pesos";
            case 100000: return "100 mil pesos";
            default: return "";
        }
    }

    /**
     * Lo que Nexa dice con dos tomas seguidas del mismo billete. Solo da el valor si las dos coinciden.
     * `primeraVez`: agrega una sola vez que no revisa si es auténtico.
     */
    static String respuesta(String toma1, String toma2, boolean primeraVez) {
        int a = valor(toma1), b = valor(toma2);
        if (a <= 0 || b <= 0 || a != b) return null;
        boolean billete = pareceBillete(toma1) || pareceBillete(toma2);
        return (billete ? "Parece un billete de " : "Leo «" + dicho(a) + "», pero no alcanzo a ver que sea un billete. Si lo es, parece de ") + dicho(a) + "."
            + (primeraVez ? " Leo lo que dice el billete; no puedo saber si es auténtico." : "");
    }

    /** Qué pedirle a la persona cuando no se pudo leer: según lo poco o lo mucho que se alcanzó a ver. */
    static String guia(String leido, boolean oscuro, int intento) {
        int v = valor(leido);
        String t = leido == null ? "" : leido.trim();
        if (oscuro) return "Está oscuro. Prendo la luz; déjalo quieto.";
        if (v == -1) return "Veo más de un valor. Deja un solo billete frente a la cámara.";
        if (t.length() < 6) return intento == 1 ? "No alcanzo a leerlo. Acércalo a un palmo de la cámara y déjalo quieto." : "Sigo sin leerlo. Voltéalo por el otro lado.";
        return "Leo algo, pero no el valor. Aléjalo un poco, que se vea completo.";
    }
}
