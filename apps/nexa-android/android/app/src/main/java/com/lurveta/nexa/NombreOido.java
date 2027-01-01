package com.lurveta.nexa;

/** 0.7.2: qué texto de la segunda revisión cuenta como haberla llamado, y qué biblioteca le sirve a cada procesador. Sin Android, para probarlo. */
final class NombreOido {
    private NombreOido() { }

    // ── La regla del texto, la misma que se midió (opción 1: el nombre en cualquier parte, una sola vez) ──
    static boolean llama(String texto) {
        int n = 0;
        for (String w : Codigos.llano(texto).split(" ")) if (!w.isEmpty() && esNombre(w)) n++;
        return n == 1;
    }

    static boolean esNombre(String w) {
        if (w.contains("nexa") || w.contains("lexa") || w.contains("nexs") || w.contains("itza")) return true;
        for (String b : new String[] { "nexa", "alexa", "nitza" }) if (lev(w, b) <= 1) return true;
        return false;
    }

    static int lev(String a, String b) {
        int[] r = new int[b.length() + 1];
        for (int j = 0; j <= b.length(); j++) r[j] = j;
        for (int i = 1; i <= a.length(); i++) {
            int prev = r[0]; r[0] = i;
            for (int j = 1; j <= b.length(); j++) {
                int t = r[j];
                r[j] = Math.min(Math.min(r[j] + 1, r[j - 1] + 1), prev + (a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1));
                prev = t;
            }
        }
        return r[b.length()];
    }

    static String elige(String abi, java.util.Set<String> tiene) {
        if (abi.equals("arm64-v8a")) return tiene.contains("asimddp") && tiene.contains("asimdhp") && tiene.contains("fphp") ? "oido_texto_rapido" : "oido_texto";
        if (abi.equals("x86_64")) return tiene.contains("avx2") && tiene.contains("fma") && tiene.contains("f16c") && tiene.contains("bmi2") ? "oido_texto_rapido" : null;      // el Android de prueba
        return null;
    }
}
