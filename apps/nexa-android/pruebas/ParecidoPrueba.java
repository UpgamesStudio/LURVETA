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
        app("ajustes", "Settings"); app("los ajustes", "Settings"); app("mis ajustes", "Settings"); app("ajus", "Settings"); app("calcu", "Calculator"); app("configuración", "Settings"); app("cámara", "Camera"); app("calculadora", "Calculator"); app("la tienda", "Play Store"); app("play store", "Play Store");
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
        // El eco de su propia voz: solo el final de lo que dijo, y nunca un «no» ni un «espera»
        String[][] eco = {
            { "te lo recuerdo", "¿Cuándo te lo recuerdo?", "si" }, { "recuerdo", "¿Cuándo te lo recuerdo?", "si" }, { "¿Cuándo te lo recuerdo?", "¿Cuándo te lo recuerdo?", "si" },
            { "de la noche", "¿A las 8 de la mañana o de la noche?", "si" }, { "de la mañana", "¿A las 8 de la mañana o de la noche?", "no" }, { "de la noche", "¿A las 8 de la mañana o de la noche? Dime cuál.", "no" },
            { "no", "No lo envié todavía. ¿Lo envío? Dime sí o no.", "no" }, { "sí", "No lo envié todavía. ¿Lo envío? Dime sí o no.", "no" }, { "sí o no", "¿Lo envío? Dime sí o no.", "si" },
            { "espera", "Le respondo a Mamita por WhatsApp: «ya voy». Di «espera» si no.", "no" }, { "cancela", "Emergencia en 3 segundos. Para detenerla di «cancela».", "no" }, { "no, gracias", "¿Te los leo?", "no" },
            { "en 10 minutos", "Recordatorio: sacar la ropa. Di «listo», o «en 10 minutos» para más tarde.", "no" }, { "listo", "Recordatorio: sacar la ropa. Di «listo», o «en 10 minutos» para más tarde.", "no" },
            { "deshacer", "Borré el de mañana: entregar una tarea. Di «deshacer» si no era ese.", "no" }, { "abre WhatsApp", "Abrí YouTube", "no" }, { "", "Hola", "no" }, { "hola", "", "no" },
            { "en bus", "¿Vas caminando, en carro o en bus?", "si" }, { "en bus", "¿Vas caminando, en carro o en bus? Dime cómo.", "no" }, { "caminando", "¿Vas caminando, en carro o en bus?", "no" } };
        for (String[] c : eco) { boolean e = Parecido.eco(c[0], c[1]); if (e == "si".equals(c[2])) bien++; else { mal++; System.out.println("  ✗ eco «" + c[0] + "» tras «" + c[1] + "» → " + e); } }
        // Nunca a la persona equivocada: { pedido, guardado, ¿puede ser? }
        String[][] otra = { { "la mamá de Juan", "Mamá", "no" }, { "la mamá de Juan", "Mamita", "no" }, { "la mamá de Juan", "Juan", "no" }, { "la mamá de Juan", "Mamá Juan", "si" }, { "mamá de Juan", "Mamá de Juan", "si" }, { "la mamá de Juan", "Mamá de Juan Carlos", "si" },
            { "la mamá de Juan", "Mamita de Juan", "si" }, { "el papá de Nati", "Papi Nati", "si" }, { "el papá de Nati", "Mamá Nati", "no" }, { "la mamá de Juan", "Pedro", "no" }, { "la mamá de Juan", "", "no" }, { "el papá de Nati", "Papá", "no" }, { "la hermana de Carlos", "Carlos", "no" }, { "el esposo de mi hermana", "Hermana", "no" }, { "la tía Rosa", "Tía", "no" }, { "la tía Rosa", "Tía Rosa", "si" }, { "mi mamá linda", "Mamá", "si" },
            { "mamá", "Mamita", "si" }, { "mi mamá", "Mamá ❤️", "si" }, { "Carlos", "Carlos Policía", "si" }, { "María de los Ángeles", "Maria Angeles", "si" }, { "Ana de la Cruz", "Ana Cruz", "si" }, { "doctor Pérez", "Perez", "si" }, { "Jorge del taller", "Jorge", "no" }, { "Jorge del taller", "Jorge Taller", "si" }, { "amor de mi vida", "Amor de mi vida", "si" } };
        for (String[] c : otra) { boolean p = Parecido.notaPersona(c[1], Parecido.llano(c[0]).replaceAll("^(?:mi|a mi|el|la|al|a) ", "")) >= Parecido.MINIMO; if (p == "si".equals(c[2])) bien++; else { mal++; System.out.println("  ✗ «" + c[0] + "» con «" + c[1] + "» guardado → " + p); } }
        String[][] tal = { { "Carlos", "Carlos Policía", "no" }, { "Carlos", "Carlos", "si" }, { "mi mamá", "Mamita", "si" }, { "nati", "Nati", "si" }, { "Juan Pérez", "Juan Carlos Pérez", "no" }, { "la mamá", "Mamá", "si" } };
        for (String[] c : tal) { boolean p = Parecido.esElNombre(c[1], c[0]); if (p == "si".equals(c[2])) bien++; else { mal++; System.out.println("  ✗ tal cual: «" + c[0] + "» y «" + c[1] + "» → " + p); } }
        String[][] fin = { { "Mamá terminado en 0 1 0 3", "mama|0103" }, { "el que termina en 0103", "|0103" }, { "la que termina en cero uno cero tres", "|0103" }, { "0103", "|0103" }, { "la terminada en 44 05", "|4405" }, { "el del 4405", "|4405" }, { "la señora del 301", null }, { "mamá", null }, { "Carlos", null } };
        for (String[] c : fin) { String[] x = Parecido.termina(c[0]); String r = x == null ? null : x[0] + "|" + x[1]; if (c[1] == null ? r == null : c[1].equals(r)) bien++; else { mal++; System.out.println("  ✗ termina «" + c[0] + "» → " + r); } }
        String d = Parecido.distintos("Mamá", java.util.Arrays.asList("573005550103", "573105550103")).toString(); if (d.equals("[Mamá terminado en 0 0 5 5 5 0 1 0 3, x]") || !d.contains("0 1 0 3")) { mal++; System.out.println("  ✗ distintos " + d); } else bien++;
        if (Parecido.distintos("Mamá", java.util.Arrays.asList("573005550103", "573005554405")).toString().equals("[Mamá terminado en 0 1 0 3, Mamá terminado en 4 4 0 5]") && Parecido.mismoNumero("+57 300 555 0103", "3005550103") && !Parecido.mismoNumero("3005550103", "3105550103")) bien++; else { mal++; System.out.println("  ✗ distintos o mismo número"); }
        System.out.println("Parecido: " + bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
