package com.lurveta.nexa;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// Mide cuántas frases dichas «como habla la gente» (muletillas, errores del dictado, varias acciones juntas, «no, mejor…»)
// entiende la app sola, sin servidor. Cada línea del archivo: frase => tipos esperados, o «charla» / «pasos» si no es directa.
//   java -cp /tmp/ordenes com.lurveta.nexa.HablaPrueba pruebas/habla.txt 79 pruebas/habla-nuevas.txt 29
// El número tras cada archivo es el mínimo de aciertos: bajar de ahí hace fallar la prueba.
public class HablaPrueba {
    static int medir(String archivo, boolean ver) throws Exception {
        int bien = 0, total = 0;
        for (String l : Files.readAllLines(Paths.get(archivo), StandardCharsets.UTF_8)) {
            if (l.startsWith("#") || !l.contains("=>")) continue;
            String f = l.split("=>")[0].trim(), esp = l.split("=>")[1].trim(), r;
            try { r = Ordenes.entender(f); } catch (Throwable t) { r = null; }
            String tipos;
            if (r == null) tipos = Ordenes.esPregunta(f) ? "charla" : "pasos";
            else { List<String> t = new ArrayList<>(); Matcher m = Pattern.compile("\"tipo\":\"([a-z_]+)\"").matcher(r); while (m.find()) t.add(m.group(1)); tipos = String.join(",", t); }
            total++;
            if (tipos.equals(esp)) bien++; else if (ver) System.out.println("  ✗ " + f + "  → " + tipos + " (esperaba " + esp + ")");
        }
        System.out.println(archivo.replaceAll(".*/", "") + ": " + bien + " de " + total);
        return bien;
    }

    public static void main(String[] a) throws Exception {
        boolean ok = true;
        for (int i = 0; i + 1 < a.length; i += 2) ok &= medir(a[i], true) >= Integer.parseInt(a[i + 1]);
        System.exit(ok ? 0 : 1);
    }
}
