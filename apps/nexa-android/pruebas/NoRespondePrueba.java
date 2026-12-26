package com.lurveta.nexa;

// Prueba del aviso «X no responde» (NoResponde.java), sin Android: cómo lo escribe el sistema y cómo contesta la gente.
public class NoRespondePrueba {
    static int bien = 0, mal = 0;
    static void es(String que, String v, String esperado) { if (v.equals(esperado)) bien++; else { mal++; System.out.println("  ✗ " + que + "  → «" + v + "» (esperaba «" + esperado + "»)"); } }
    static void que(String esperado, String... l) { for (String x : l) es("«" + x + "»", NoResponde.que(x), esperado); }

    public static void main(String[] a) {
        es("español", NoResponde.app("WhatsApp no responde"), "WhatsApp"); es("con «la aplicación»", NoResponde.app("La aplicación Galería no responde."), "Galería"); es("no está respondiendo", NoResponde.app("Free Fire no está respondiendo"), "Free Fire");
        es("inglés", NoResponde.app("Settings isn't responding"), "Settings"); es("apóstrofo curvo", NoResponde.app("Pixel Launcher isn’t responding"), "Pixel Launcher"); es("entre comillas", NoResponde.app("«Lurveta» no responde"), "Lurveta");
        for (String x : new String[] { "", null, "Esperar", "Cerrar app", "Se detuvo", "Mi hermano no me responde los mensajes desde ayer y estoy preocupado por él" }) es("no es el aviso: " + x, NoResponde.app(x), "");
        que("cerrar", "sí", "sí, ciérrala", "ciérrala", "cierrala ya", "ciérrela", "dale", "hágale", "de una", "claro", "listo", "ok", "sí por favor", "mátala", "quítala", "sácala de ahí", "túmbala", "que se cierre", "ciérrame eso", "cierra esa vaina", "por favor ciérrala", "bueno, ciérrala", "apágala", "fuérzala a cerrar", "ya, ciérrala", "no, ciérrala", "no espero más, ciérrala", "uy, ciérrala", "obvio", "sisas", "cierre esa app", "termínala", "pues ciérrala", "sí, sí");
        que("esperar", "no", "espérala", "no, espérala", "espera", "todavía no", "no la cierres", "no me la cierres", "no la vayas a cerrar", "no cierres nada", "déjala", "dejala así", "dale tiempo", "dale un momento", "dale chance", "aguanta", "un ratico", "espérate tantico", "espera un segundo", "no, déjala", "no quiero que la cierres", "ya responde, espérala", "tranquila, espera", "dale un minutico más", "aguántala", "nada, espera");
        que("reiniciar", "reiníciala", "ciérrala y ábrela otra vez", "ciérrala y vuelve a abrirla", "sí, ciérrala y ábrela", "ciérrala y ábremela de nuevo", "reinicia esa app", "sí, reiníciala", "no, ciérrala y ábrela otra vez");
        que("", "qué hora es", "llama a mamá", "", "quién me escribió", "cuánta batería tengo");
        System.out.println("No responde: " + bien + " bien · " + mal + " mal");
        System.exit(mal == 0 ? 0 : 1);
    }
}
