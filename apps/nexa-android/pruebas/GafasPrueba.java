package com.lurveta.nexa;

// Las órdenes con las gafas de Lurveta puestas (OrdenGafas.java) y que sin ellas nada cambia. Sin Android.
public class GafasPrueba {
    static int bien = 0, mal = 0;
    static void ok(String que, boolean v) { if (v) bien++; else { mal++; System.out.println("  ✗ " + que); } }
    static void da(String frase, String... trae) { String p = Ordenes.entender(frase); boolean b = p != null; for (String t : trae) b &= p != null && p.contains(t); ok("«" + frase + "» → " + p, b); }
    public static void main(String[] a) {
        String[][] zoom = {
            { "acércalo", "mas" }, { "Nexa, acércalo un poquito", "poco" }, { "acércame eso por favor", "mas" }, { "agranda la imagen", "mas" }, { "más cerca", "mas" }, { "haz zoom", "mas" }, { "acércalo al doble", "\"2\"" },
            { "acércalo tres veces", "\"3\"" }, { "acércalo al máximo", "\"4\"" }, { "no alcanzo a ver", "mas" }, { "está muy lejos", "mas" }, { "eso se ve muy chiquito", null }, { "se ve muy chiquito", "mas" }, { "ponme la lupa", "mas" }, { "a ver más de cerca", "mas" },
            { "aléjalo", "menos" }, { "aléjalo un poco", "menos" }, { "más lejos", "menos" }, { "está muy cerca", "menos" }, { "vista normal", "normal" }, { "quita el zoom", "normal" }, { "vuelve a la vista normal", "normal" }, { "quítale la lupa", "normal" } };
        String[][] otras = {
            { "me puse las tapas", "tapas", "\"si\":\"si\"" }, { "con las tapas", "tapas", "\"si\":\"si\"" }, { "quiero ver por la cámara", "tapas", "\"si\":\"si\"" }, { "ya me quité las tapas", "tapas", "\"si\":\"no\"" }, { "sin tapas", "tapas", "\"si\":\"no\"" }, { "quiero ver directo", "tapas", "\"si\":\"no\"" },
            { "quita la hora", "limpio", "\"si\":\"si\"" }, { "esconde el reloj de ahí", "limpio", "\"si\":\"si\"" }, { "pon la hora", "limpio", "\"si\":\"no\"" }, { "muéstrame la batería siempre", "limpio", "\"si\":\"no\"" },
            { "¿qué puedo decirte?", "ayuda" }, { "ayuda con las gafas", "ayuda" }, { "¿cómo uso estas gafas?", "ayuda" },
            { "¿qué tengo al frente?", "camara", "frente" }, { "qué hay delante de mí", "camara", "frente" }, { "descríbeme lo que veo", "camara", "frente" }, { "¿qué es eso?", "camara", "frente" }, { "mira", "camara", "frente" },
            { "lee ese letrero", "camara", "leer" }, { "¿qué dice ese cartel?", "camara", "leer" }, { "léeme lo que dice ahí", null }, { "qué dice ahí", "camara", "leer" } };
        String[] iguales = { "llama a mamá", "¿qué hora es?", "pon una alarma a las seis", "abre WhatsApp", "escríbele a Nati que ya voy", "lee mis mensajes", "sube el volumen", "enciende la linterna", "pon música", "mira mi pantalla", "¿de cuánto es este billete?", "baja el brillo", "cuéntame un chiste", "avísame si llega algo", "toma una captura" };

        OrdenGafas.abiertas = false; String[] antes = new String[iguales.length]; for (int i = 0; i < iguales.length; i++) antes[i] = Ordenes.entender(iguales[i]);
        for (String[] z : zoom) { String p = Ordenes.entender(z[0]); ok("sin gafas no hay orden de gafas: «" + z[0] + "» → " + p, p == null || !p.contains("\"gafas\"")); }
        for (String[] z : otras) { String p = Ordenes.entender(z[0]); ok("sin gafas no hay orden de gafas: «" + z[0] + "» → " + p, p == null || !p.contains("\"gafas\"")); }

        OrdenGafas.abiertas = true;
        for (String[] z : zoom) if (z[1] != null) da(z[0], "\"gafas\"", "zoom", z[1]);
        for (String[] z : otras) if (z[1] != null) { String[] t = new String[z.length - 1]; System.arraycopy(z, 1, t, 0, t.length); da(z[0], t); }
        for (int i = 0; i < iguales.length; i++) ok("con gafas «" + iguales[i] + "» sigue igual", String.valueOf(antes[i]).equals(String.valueOf(Ordenes.entender(iguales[i]))));
        OrdenGafas.abiertas = false;

        ok("acercar sube", OrdenGafas.zoomNuevo(1, "mas") == 1.5); ok("nunca pasa de 4", OrdenGafas.zoomNuevo(4, "mucho") == 4); ok("alejar desde poco vuelve a normal", OrdenGafas.zoomNuevo(1.25, "menos") == 1); ok("nunca menos de 1", OrdenGafas.zoomNuevo(1, "menos") == 1);
        ok("lo dice en veces", OrdenGafas.zoomDicho(1, 1.5).equals("Ahora a 1,5 veces") && OrdenGafas.zoomDicho(1, 2).equals("Ahora a 2 veces")); ok("dice cuando ya no da más", OrdenGafas.zoomDicho(4, 4).contains("máximo"));
        System.out.println("Gafas: " + bien + " bien, " + mal + " mal"); if (mal > 0) System.exit(1);
    }
}
