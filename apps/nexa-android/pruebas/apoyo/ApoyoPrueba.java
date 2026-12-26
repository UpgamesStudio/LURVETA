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
        int frases = 0, suyas = 0, alFinal = 0, alComienzo = 0, enMedio = 0;
        final String RELATO; { StringBuilder b = new StringBuilder(); while (b.length() < 3500) b.append("Hoy me levanté temprano, hice el desayuno y salí a la oficina. En la tarde hablé con mi jefe del informe y del presupuesto de enero. Después fui al supermercado y compré frutas, pan y café. Llovió mucho y el bus se demoró. "); RELATO = b.toString(); }
        for (int i = 0; i < lineas.size(); i++) {
            String l = lineas.get(i); int t = l.indexOf('\t');
            if (l.startsWith("#") || t < 0) continue;
            String etiqueta = l.substring(0, t), frase = l.substring(t + 1); frases++;
            es("línea " + (i + 1), Apoyo.caso(frase), etiqueta);
            Apoyo.TODAS = true; es("línea " + (i + 1) + ", con todos los patrones", Apoyo.caso(frase), etiqueta); Apoyo.TODAS = false;
            // Con «Nexa» delante, y como la escribe el micrófono: sin signos ni mayúsculas
            if (!frase.toLowerCase(java.util.Locale.ROOT).contains("nexa")) es("línea " + (i + 1) + ", con «Nexa» delante", Apoyo.caso("Nexa, " + frase), etiqueta);
            boolean una = !frase.replaceFirst("[.!?…]+$", "").replaceFirst("^[¿¡]+", "").matches(".*[.!?…;¿¡].*") && !frase.matches("(?i)^(?:no|sí|si|nada|mal),.*");
            if (una) es("línea " + (i + 1) + ", sin signos", Apoyo.caso(frase.toLowerCase(java.util.Locale.ROOT).replaceAll("[¿?¡!.,;:«»\"]", " ")), etiqueta);
            if (etiqueta.isEmpty()) continue;
            // Al comienzo, en medio o al final de un relato largo también se reconoce
            suyas++; if (etiqueta.startsWith("recado")) { alFinal++; alComienzo++; enMedio++; continue; }
            if (!Apoyo.caso(RELATO + frase).isEmpty()) alFinal++;
            if (!Apoyo.caso(frase + ". " + RELATO).isEmpty()) alComienzo++;
            if (!Apoyo.caso(RELATO.substring(0, 1700) + ". " + frase + ". " + RELATO.substring(0, 1700)).isEmpty()) enMedio++;
        }
        es("hay frases que revisar", frases > 2000, true);
        es("al final de un relato, 99 de cada 100", alFinal * 100 >= suyas * 99, true);
        es("al comienzo, 99 de cada 100", alComienzo * 100 >= suyas * 99, true);
        es("en medio, 99 de cada 100", enMedio * 100 >= suyas * 99, true);
        // Al hablar no hay puntos: una orden, algo dañado o una película al lado no tapan una frase clara
        int mezclas = 0;
        for (int i = 0; i < lineas.size(); i++) {
            String[] c = lineas.get(i).split("\t");
            if (c[0].equals("#n")) { es("línea " + (i + 1) + ", no abre", Apoyo.caso(c[1]), ""); mezclas++; }
            if (c[0].equals("#c")) for (int q = 0; q < lineas.size(); q++) { String[] o = lineas.get(q).split("\t"); if (!o[0].equals("#o")) continue;
                for (String s : new String[] { " ", ", ", ". ", " y " }) { mezclas += 2;
                    es("línea " + (i + 1) + " antes de la " + (q + 1), Apoyo.caso(c[2] + s + o[1]), c[1]);
                    es("línea " + (i + 1) + " después de la " + (q + 1), Apoyo.caso(o[1] + s + c[2]), c[1]); } }
        }
        es("hay mezclas que revisar", mezclas > 5000, true);
        es("el relato solo", Apoyo.caso(RELATO), "");
        es("sin frase", Apoyo.caso(null), ""); es("vacía", Apoyo.caso("  "), ""); es("solo signos", Apoyo.caso("¿?…"), "");

        // Textos larguísimos preparados para tardar: 3.000 distintos, con las palabras de la lista repetidas y revueltas, y en un
        // hilo con muy poca memoria (256 KB). Ninguno puede desbordarla ni dejar el teléfono pegado
        final String[] V = new java.util.LinkedHashSet<>(java.util.Arrays.asList(String.join(" ", lineas).split("\\s+"))).toArray(new String[0]);
        final Throwable[] error = { null }; final double[] peor = { 0, 0 };
        Thread chica = new Thread(null, () -> { try {
            java.util.Random r = new java.util.Random(7); String[] entre = { " ", ". ", " y ", ", ", "\n" };
            for (int q = 0; q < 3000; q++) {
                String[] w = new String[1 + r.nextInt(12)]; for (int i = 0; i < w.length; i++) w[i] = V[r.nextInt(V.length)];
                StringBuilder b = new StringBuilder(); String s = entre[r.nextInt(entre.length)];
                while (b.length() < 4000) b.append(q % 3 == 0 ? V[r.nextInt(V.length)] : String.join(" ", w)).append(r.nextInt(6) == 0 ? s : " ");
                long t = System.nanoTime(); Apoyo.caso(b.substring(0, 4000)); double e = (System.nanoTime() - t) / 1e6;
                if (q > 300) { peor[0] = Math.max(peor[0], e); peor[1] += e; }
            }
            for (String x : new String[] { "me ", "ya ", "que ", "a", "se le ", "dice que ", "mi hermano ", ".", "no, ", "siempre ya me nos le ", "\n", "ñ" }) { StringBuilder b = new StringBuilder(); while (b.length() < 100000) b.append(x); Apoyo.caso(b.toString()); Apoyo.caso(b.substring(0, 290)); }
        } catch (Throwable e) { error[0] = e; } }, "chica", 256 * 1024);
        chica.start(); chica.join();
        es("sin desbordarse", error[0], null);
        es("en promedio, a tiempo", peor[1] / 2699 < 50, true);
        System.out.println("Textos largos: " + String.format(java.util.Locale.ROOT, "%.1f ms en promedio, %.1f el peor", peor[1] / 2699, peor[0]));
        System.out.println("Apoyo: " + bien + " bien, " + mal + " mal (" + frases + " frases y " + mezclas + " mezclas)");
        if (mal > 0) System.exit(1);
    }
}
