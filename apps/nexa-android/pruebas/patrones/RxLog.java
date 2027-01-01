package java.util.regex;
/** Anota cada patrón que se compila mientras corren las pruebas puras (lo llama el Pattern retocado por Haz.java). Solo en las pruebas. */
public final class RxLog {
    private static final java.util.HashSet<String> vistos = new java.util.HashSet<>();
    private static java.io.FileOutputStream f;
    static synchronized void log(String p, int banderas) {
        if (p == null || !vistos.add(p)) return;
        try {
            if (f == null) f = new java.io.FileOutputStream(System.getProperty("patrones") + "/" + ProcessHandle.current().pid() + ".txt");
            StringBuilder b = new StringBuilder();
            for (int i = 0; i < p.length(); i++) { char c = p.charAt(i); if (c < 32 || c > 126 || c == '\\') { String h = Integer.toHexString(c); b.append("\\u"); for (int k = h.length(); k < 4; k++) b.append('0'); b.append(h); } else b.append(c); }
            f.write(b.append('\t').append(banderas).append('\n').toString().getBytes("US-ASCII"));
        } catch (java.io.IOException e) { /* sin dónde anotar */ }
    }
}
