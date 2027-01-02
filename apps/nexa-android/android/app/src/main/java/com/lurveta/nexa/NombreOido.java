package com.lurveta.nexa;

/** 0.7.2: qué texto de la segunda revisión cuenta como haberla llamado, y qué biblioteca le sirve a cada procesador. Sin Android, para probarlo. */
final class NombreOido {
    private NombreOido() { }

    // ── La regla del texto, la misma que se midió: la llaman una vez. A Whisper a veces se le pega la palabra («Nexa, nexa, nexa…») cuando
    // la frase es corta: seguida y repetida cuenta como una. Dicha dos veces con algo en medio ya es una charla sobre ella ──
    static boolean llama(String texto) {
        int n = 0; boolean antes = false;
        for (String w : Codigos.llano(texto).split("[^a-z0-9]+")) {
            if (w.isEmpty()) continue;
            boolean es = esNombre(w);
            if (es && !antes) n++;
            antes = es;
        }
        return n == 1;
    }

    /**
     * Qué tan firme estuvo el detector desde que sospechó. Whisper pone por escrito lo que más se parece, y «el examen es» le suena a «Alexa,
     * menes»: el texto solo no basta, y el detector solo tampoco. Tienen que coincidir. Se mira dos veces: a los 0,4 s, para contestar
     * rápido, y a los 0,8 s si hace falta, con más audio. Medido el 1 de enero de 2027: con dos miradas oye más llamadas que con una.
     */
    static final class Firmeza {
        private int firmes1, claros1, firmes2, claros2, clarisimos;
        /** Un trozo de 80 ms: el puntaje del detector y el del verificador. */
        void paso(float d, float v) {
            if (d >= 0.7f && v >= 0.1f) firmes1++;
            if (d >= 0.85f && v >= 0.3f) claros1++;
            if (d >= 0.5f && v >= 0.1f) firmes2++;
            if (d >= 0.9f && v >= 0.3f) claros2++;
            if (d >= 0.93f && v >= 0.5f) clarisimos++;
            if (d >= 0.85f && v >= 0.5f) fuertes++;
        }
        /** ¿Vale la pena que Whisper escuche el trozo? Si el detector apenas dudó, no: así gasta menos batería. */
        boolean vale(int mirada) { return (mirada == 1 ? firmes1 : firmes2) >= 3; }
        /** ¿Estuvo clarísimo? Hace falta cuando el nombre no va al empezar: «le dije a Nexa que…» es hablar de ella, no llamarla. */
        boolean clara(int mirada) { return (mirada == 1 ? claros1 : claros2) >= 5; }
        /**
         * ¿Tan claro que el texto ya no tiene que decir su nombre? Solo con el cuarto en calma y cinco trozos clarísimos. El texto sí se mira,
         * por si dice otra palabra: hay quien dice «un examen» igual que «Nexa».
         */
        boolean sola() { return calma && clarisimos >= 5; }
        /** Clarísimo casi todo el rato: fue su nombre aunque Whisper lo escriba mal («¿Qué dorra?» por «Hey, Nexa»), si no es una frase de verdad. */
        boolean segura() { return clarisimos >= (calma || calmaAntes ? 7 : 9); }
        /** ¿Dos trozos fuertes? Con el cuarto en calma, lo que el detector solo ya daba por bueno. */
        boolean dos() { return fuertes >= 2; }
        private int fuertes;
        private boolean calma, calmaAntes;
        boolean calma() { return calma; }
        /** Empieza una sospecha. enCalma: justo antes del nombre hubo una pausa y el cuarto estaba callado. antes: lo estaba segundo y medio antes. */
        void reiniciar(boolean enCalma, boolean antes) { calma = enCalma; calmaAntes = antes; firmes1 = claros1 = firmes2 = claros2 = clarisimos = fuertes = 0; }
    }

    static boolean despierta(String texto, boolean clara) { return llama(texto) && !EXAMEN.matcher(Codigos.llano(texto)).find() && (clara || empieza(texto)); }

    /**
     * ¿Dijo apenas unas palabras? «Nexa» dicha rápido, Whisper la escribe como puede («Mexar», «Me sa»). Si el cuarto estaba callado, el
     * detector la dio por buena y después no siguió hablando, la estaba llamando. Con una frase detrás («me sacaron un examen»), no.
     */
    static boolean breve(String texto, int tope) {
        int n = 0; for (String w : Codigos.llano(texto).split("[^a-z0-9]+")) if (!w.isEmpty()) n++;
        return n <= tope && !otra(texto);
    }

    /** Otras palabras que suenan parecido y Whisper escribe bien: «examen», «conexión», «exagera», «nexo». */
    private static final java.util.regex.Pattern OTRA = java.util.regex.Pattern.compile("(?<![a-z0-9])(?:exam|[a-z]*nexam|ana?ex|anax|conex|nexo|exag|exac|texa|inexac|alex[^a]|mexic)");
    /** «El examen es…» a veces lo escribe «Alexa, menes…». */
    private static final java.util.regex.Pattern EXAMEN = java.util.regex.Pattern.compile("lexa[^a-z0-9]+(?:menes[a-z]*|mini[sz][a-z]*|mini|mene?|min|men[ai][sz]?|mi nes)(?![a-z0-9])");
    /** «Un examen» y «el anexo», aunque salgan mal escritos («Un ex-saren», «Un Maxarin»): a ella nadie la llama con «un» delante. */
    private static final java.util.regex.Pattern ARTICULO = java.util.regex.Pattern.compile("^[^a-z0-9]*(?:un +[a-z]|(?:unos|del|al) +(?:h?ex|e[ck]s|anex))");
    static boolean otra(String texto) { String t = Codigos.llano(texto); return OTRA.matcher(t).find() || EXAMEN.matcher(t).find() || ARTICULO.matcher(t).find(); }

    /** ¿La frase empieza por ella? «Nexa…», «oye, Nexa…», «bueno, Nexa…»: antes del nombre solo va un saludo o una muletilla (los últimos son cómo escribe Whisper «hola», «oiga» y «oye»). */
    static boolean empieza(String texto) {
        for (String w : Codigos.llano(texto).split("[^a-z0-9]+")) { if (w.isEmpty() || ANTES.contains(w)) continue; return esNombre(w); }
        return false;
    }
    private static final java.util.Set<String> ANTES = new java.util.HashSet<>(java.util.Arrays.asList(("oye oiga oigan hey ey ei hola ok okay okey bueno ay uy eh mira buenos dias buenas "
        + "tardes noches a ver y pues ya este ah o e i hi jola ola hoy oi "
        + "pola bola ogan ode olie oh yeah eee voy odient").split(" ")));

    static boolean esNombre(String w) {
        if (OTRA.matcher(w).find()) return false;
        if (w.contains("nexa") || w.contains("lexa") || w.contains("nexs") || w.contains("itza") || PARECIDA.matcher(w).find()) return true;
        for (String b : new String[] { "nexa", "alexa", "nitza" }) if (lev(w, b) <= 1) return true;
        return false;
    }

    private static final java.util.regex.Pattern PARECIDA = java.util.regex.Pattern.compile("[mn][eiu]xa");      // «Mixa», «Nixar», «Mexa»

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
