package com.lurveta.nexa;

/** Prueba de Ruido.java sin Android: javac + java. Sale con 1 si algo falla. */
public class RuidoPrueba {
    static int bien = 0, mal = 0;

    static void ruido(String dicho, boolean esperado) {
        boolean r = Ruido.parece(dicho, false);
        if (r == esperado) bien++; else { mal++; System.out.println("  ✗ «" + dicho + "» → " + (r ? "ruido" : "pedido") + " (esperaba " + (esperado ? "ruido" : "pedido") + ")"); }
    }
    static void relleno(String respuesta, String esperado) {
        String r = Ruido.sinPreguntaDeRelleno(respuesta);
        if (r.equals(esperado)) bien++; else { mal++; System.out.println("  ✗ «" + respuesta + "» → «" + r + "» (esperaba «" + esperado + "»)"); }
    }

    public static void main(String[] a) {
        // Lo que oye un micrófono sin que le hablen a ella: no se manda como pedido
        for (String d : new String[] { "", "  ", "eh", "ah", "mm", "mmm", "oh", "uh", "hm", "ay", "uy", "a", "o", "y", "e", "la", "el", "de", "en",
            "nexa", "oye", "hola", "bueno", "pues", "oye nexa", "eh nexa", "mm bueno", "ah ya oye", "cómo", "qué", "ese", "eso", "aja", "mjm", "ajá", "tal", "pum", "toc" }) {
            ruido(d, !"ah ya oye".equals(d));
        }
        // Una palabra corta que sí dice algo, y todo lo que tenga más de una palabra, va como siempre
        for (String d : new String[] { "sí", "si", "no", "ya", "otra", "otro", "más", "dale", "sigue", "para", "sube", "baja", "hora", "foto",
            "pausa", "música", "linterna", "gracias", "llama a mamita", "abre spotify", "qué hora es", "ponme una alarma", "ya voy",
            "dile que sí", "y mañana", "el otro", "a nati", "la segunda", "ese no" }) {
            ruido(d, false);
        }
        // Una orden que Nexa ya entiende nunca es ruido
        if (!Ruido.parece("bájale", true)) bien++; else { mal++; System.out.println("  ✗ orden tomada por ruido"); }

        // La pregunta de relleno del final se quita; el resto queda igual
        relleno("OPPO C PH2737. ¿Quieres que haga algo más con él?", "OPPO C PH2737.");
        relleno("Son las 5 de la tarde. ¿Te ayudo con algo más?", "Son las 5 de la tarde.");
        relleno("Listo, lo apunté. ¿Necesitas algo más?", "Listo, lo apunté.");
        relleno("El clima está soleado. ¿Hay algo más en que te pueda ayudar?", "El clima está soleado.");
        relleno("Ya está. ¿En qué más te puedo ayudar?", "Ya está.");
        relleno("Es un OPPO. ¿Algo más?", "Es un OPPO.");
        relleno("Encontré dos. ¿Quieres que te ayude con algo más sobre eso?", "Encontré dos.");
        // Una pregunta de verdad se queda
        relleno("Encontré dos contactos. ¿A cuál le escribo, a Nati o a Natalia?", "Encontré dos contactos. ¿A cuál le escribo, a Nati o a Natalia?");
        relleno("Hay una versión nueva. ¿La instalo?", "Hay una versión nueva. ¿La instalo?");
        relleno("¿Quieres que haga algo más?", "¿Quieres que haga algo más?");               // es lo único: se deja
        relleno("Está nublado. ¿Quieres que te diga el pronóstico de mañana?", "Está nublado. ¿Quieres que te diga el pronóstico de mañana?");
        relleno("Te leo el mensaje. ¿Quieres que le responda algo?", "Te leo el mensaje. ¿Quieres que le responda algo?");
        relleno("Sin pregunta al final.", "Sin pregunta al final.");
        relleno(null, "");

        System.out.println("RUIDO: " + bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
