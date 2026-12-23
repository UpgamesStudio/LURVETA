package com.lurveta.nexa;

/** Prueba de Parecido.java sin Android: javac + java. Sale con 1 si algo falla. */
public class ParecidoPrueba {
    static int bien = 0, mal = 0;
    static final String[] APPS = { "TikTok", "TikTok Lite", "WhatsApp", "WA Business", "Spotify", "YouTube", "YouTube Music", "Google", "Maps", "Chrome", "Gmail", "Facebook", "Instagram", "Telegram", "Settings", "Camera", "Photos", "Clock", "Calculator", "Play Store", "Messages", "Phone", "Netflix", "Lurveta", "Nexa", "Files", "Mercado Libre", "Nequi", "Bancolombia", "Free Fire" };

    static String mejor(String pedido, String[] nombres) {
        String m = null; int nota = 0;
        for (String n : nombres) { int p = Parecido.notaConAlias(n, pedido); if (p > nota) { nota = p; m = n; } }
        return nota >= Parecido.MINIMO ? m : null;
    }
    static void app(String pedido, String esperado) {
        String m = mejor(pedido, APPS);
        boolean ok = esperado == null ? m == null : esperado.equals(m);
        if (ok) bien++; else { mal++; System.out.println("  ✗ «" + pedido + "» → " + m + " (esperaba " + esperado + ")"); }
    }
    public static void main(String[] a) {
        app("tiktok", "TikTok"); app("tik tok", "TikTok"); app("tik Tok", "TikTok"); app("Tik", "TikTok"); app("TIKTOK", "TikTok"); app("tic toc", "TikTok"); app("tiktok lite", "TikTok Lite");
        app("whatsapp", "WhatsApp"); app("wasap", "WhatsApp"); app("guasap", "WhatsApp"); app("whats app", "WhatsApp"); app("watsap", "WhatsApp"); app("whatsapp business", "WA Business");
        app("spotify", "Spotify"); app("espotifai", "Spotify"); app("spotifi", "Spotify"); app("espoti", "Spotify");
        app("youtube", "YouTube"); app("yutub", "YouTube"); app("you tube", "YouTube"); app("youtube music", "YouTube Music");
        app("google", "Google"); app("gogle", "Google"); app("mapas", "Maps"); app("maps", "Maps"); app("navegador", "Chrome"); app("correo", "Gmail");
        app("feisbuk", "Facebook"); app("face", "Facebook"); app("insta", "Instagram"); app("instagran", "Instagram"); app("telegran", "Telegram");
        app("ajustes", "Settings"); app("ajus", "Settings"); app("calcu", "Calculator"); app("configuración", "Settings"); app("cámara", "Camera"); app("calculadora", "Calculator"); app("la tienda", "Play Store"); app("play store", "Play Store");
        app("netflis", "Netflix"); app("mercado libre", "Mercado Libre"); app("mercadolibre", "Mercado Libre"); app("neki", "Nequi"); app("frifayer", "Free Fire"); app("free fire", "Free Fire"); app("fri fire", "Free Fire");
        app("lurveta", "Lurveta"); app("nexa", "Nexa");
        app("zzz", null); app("xilofono", null); app("el banco", null); app("a", null);
        String[] gente = { "Mamá ❤️", "Papá", "Juan Carlos Pérez", "Juana Gómez", "Dr. Andrés Felipe", "Tía Rosa", "Camilo (trabajo)" };
        String[][] casos = { { "mama", "Mamá ❤️" }, { "mamá", "Mamá ❤️" }, { "papa", "Papá" }, { "juan perez", "Juan Carlos Pérez" }, { "juana", "Juana Gómez" }, { "andres", "Dr. Andrés Felipe" }, { "tia rosa", "Tía Rosa" }, { "camilo", "Camilo (trabajo)" }, { "kamilo", "Camilo (trabajo)" }, { "pedro", null } };
        for (String[] c : casos) {
            String m = null; int nota = 0;
            for (String n : gente) { int p = Parecido.nota(n, c[0]); if (p > nota) { nota = p; m = n; } }
            if (nota < Parecido.MINIMO) m = null;
            boolean ok = c[1] == null ? m == null : c[1].equals(m);
            if (ok) bien++; else { mal++; System.out.println("  ✗ contacto «" + c[0] + "» → " + m + " (esperaba " + c[1] + ")"); }
        }
        String[] familia = { "Mamita", "Papi ❤", "Abuelita Rosa", "Juan" };
        String[][] f = { { "mamá", "Mamita" }, { "mami", "Mamita" }, { "papá", "Papi ❤" }, { "abuela", "Abuelita Rosa" }, { "mamita", "Mamita" }, { "tía", null } };
        for (String[] c : f) {
            String m = null; int nota = 0;
            for (String n : familia) { int p = Parecido.notaPersona(n, c[0]); if (p > nota) { nota = p; m = n; } }
            if (nota < Parecido.MINIMO) m = null;
            if (c[1] == null ? m == null : c[1].equals(m)) bien++; else { mal++; System.out.println("  ✗ familia «" + c[0] + "» → " + m + " (esperaba " + c[1] + ")"); }
        }
        System.out.println("Parecido: " + bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
