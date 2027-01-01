package com.lurveta.nexa;

/** 0.7.2: qué texto de la segunda revisión cuenta como haberla llamado, y qué biblioteca le sirve a cada procesador. Sin Android, para probarlo. */
final class NombreOido {
    private NombreOido() { }

    // ── La regla del texto, la misma que se midió: la llaman una vez. A Whisper a veces se le pega la palabra («Nexa, nexa, nexa…») cuando
    // la frase es corta: seguida y repetida cuenta como una. Dicha dos veces con algo en medio ya es una charla sobre ella ──
    static boolean llama(String texto) {
        int n = 0; boolean antes = false;
        for (String w : Codigos.llano(texto).split(" ")) {
            if (w.isEmpty()) continue;
            boolean es = esNombre(w);
            if (es && !antes) n++;
            antes = es;
        }
        return n == 1;
    }

    /**
     * Las dos tienen que coincidir. Whisper pone por escrito lo que más se parece, y «el examen es» le suena a «Alexa, menes»: el texto solo
     * no basta. Por eso el detector, que oye el sonido y no las palabras, tiene que haber estado firme varios trozos de 80 ms del mismo rato.
     */
    static boolean suena(int firmes, float tope) { return firmes >= FIRMES && tope >= TOPE; }
    static final int FIRMES = 3; static final float FIRME = 0.9f, FIRME_V = 0.3f, TOPE = 0.94f;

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

    /**
     * Cuánto audio mira Whisper, en pasos de 20 ms (siempre le llegan 1,8 s; lo demás es silencio que solo lo demora). Con las instrucciones
     * nuevas del procesador, 384; sin ellas, 256, que tarda un tercio menos y oye un poco menos.
     */
    static int contexto(String biblioteca) { return "oido_texto_rapido".equals(biblioteca) ? 384 : 256; }

    static String elige(String abi, java.util.Set<String> tiene) {
        if (abi.equals("arm64-v8a")) return tiene.contains("asimddp") && tiene.contains("asimdhp") && tiene.contains("fphp") ? "oido_texto_rapido" : "oido_texto";
        if (abi.equals("x86_64")) return tiene.contains("avx2") && tiene.contains("fma") && tiene.contains("f16c") && tiene.contains("bmi2") ? "oido_texto_rapido" : null;      // el Android de prueba
        return null;
    }
}
