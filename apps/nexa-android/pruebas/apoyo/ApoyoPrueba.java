package com.lurveta.nexa;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.List;

/**
 * 0.7: el reconocimiento de la respuesta de ayuda, con las mismas frases del servidor (apoyo-frases.txt: etiqueta, tabulador,
 * frase). Si algo falla dice la línea y no la frase: el registro de las pruebas es público.
 */
public class ApoyoPrueba {
    static int bien = 0, mal = 0;
    static void es(String que, Object obtenido, Object esperado) {
        if (String.valueOf(esperado).equals(String.valueOf(obtenido))) { bien++; return; }
        mal++;
        System.out.println("  ✗ " + que + "\n      esperado: " + esperado + "\n      obtenido: " + obtenido);
    }

    public static void main(String[] a) throws Exception {
        List<String> lineas = Files.readAllLines(Paths.get(a.length > 0 ? a[0] : "apps/nexa-android/pruebas/apoyo/apoyo-frases.txt"), StandardCharsets.UTF_8);
        int frases = 0;
        for (int i = 0; i < lineas.size(); i++) {
            String l = lineas.get(i); int t = l.indexOf('\t');
            if (l.startsWith("#") || t < 0) continue;
            String etiqueta = l.substring(0, t), frase = l.substring(t + 1); frases++;
            es("línea " + (i + 1), Apoyo.caso(frase), etiqueta);
            // Como la escribe el micrófono: sin signos ni mayúsculas, y con «Nexa» delante
            if (!frase.toLowerCase(java.util.Locale.ROOT).contains("nexa")) es("línea " + (i + 1) + ", con «Nexa» delante", Apoyo.caso("Nexa, " + frase), etiqueta);
            es("línea " + (i + 1) + ", sin signos", Apoyo.caso(frase.toLowerCase(java.util.Locale.ROOT).replaceAll("[¿?¡!.,;:«»\"]", " ")), etiqueta);
        }
        es("hay frases que revisar", frases > 1500, true);
        es("sin frase", Apoyo.caso(null), ""); es("vacía", Apoyo.caso("  "), ""); es("solo signos", Apoyo.caso("¿?…"), "");

        // Un texto larguísimo no puede dejar el teléfono pegado
        String[] trozos = { "mi ", "me quiero ", "mi hermano dice que ", "se tomo ", "me corte y ", "ya no quiero mi vida ", "a " };
        for (String x : trozos) {
            StringBuilder b = new StringBuilder(); while (b.length() < 3900) b.append(x);
            long t = System.nanoTime(); Apoyo.caso(b.toString());
            es("texto largo a tiempo", (System.nanoTime() - t) / 1000000 < 3000, true);
        }
        System.out.println("Apoyo: " + bien + " bien, " + mal + " mal (" + frases + " frases)");
        if (mal > 0) System.exit(1);
    }
}
