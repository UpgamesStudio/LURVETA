package com.lurveta.nexa;

/** Prueba de Callar.java sin Android: javac + java. Sale con 1 si algo falla. */
public class CallarPrueba {
    static int bien = 0, mal = 0;
    static void ok(boolean c, String que) { if (c) bien++; else { mal++; System.out.println("  ✗ " + que); } }

    public static void main(String[] a) {
        // Lo cierran siempre, en cualquier momento, también con una pregunta abierta
        for (String d : new String[] { "cállate", "Cállate", "callate ya", "ya cállate", "cállate nexa", "nexa cállate", "cayate", "silencio", "silencio nexa",
            "Silencio, por favor", "apágate", "apagate", "pagate", "a pagate", "ya apágate", "apágate ya", "apaga", "basta", "ya basta", "para ya", "detente",
            "gracias", "ya gracias", "muchas gracias", "muchas gracias por todo", "no gracias", "ok gracias", "listo gracias", "chao", "chao nexa", "adiós",
            "hasta luego", "ya estuvo", "déjalo así", "olvídalo", "eso es todo", "nada más", "deja de hablar", "déjame en paz", "no era contigo",
            "vete", "duérmete", "ya no", "nexa silencio por favor", "oye cállate", "bueno ya gracias" }) {
            ok(Callar.de(d) == Callar.Fuerza.FUERTE, "«" + d + "» debería callarla siempre");
            ok(Callar.cierra(d, true), "«" + d + "» debería callarla aunque haya una pregunta");
        }
        // Suaves: cierran sin pregunta abierta; con una pregunta, son la respuesta
        for (String d : new String[] { "ya", "listo", "ok", "vale", "no", "nada", "perfecto", "ya listo", "no nada", "ok nexa" }) {
            ok(Callar.cierra(d, false), "«" + d + "» debería cerrar sin pregunta abierta");
            ok(!Callar.cierra(d, true), "«" + d + "» con una pregunta abierta es la respuesta");
        }
        // Lo que lleva contenido no la calla nunca
        for (String d : new String[] { "para mañana ponme una alarma", "dile que muchas gracias por todo", "ya voy para allá", "basta con diez minutos",
            "apaga el wifi", "apaga la linterna", "apaga la pantalla", "silencia el celular", "pon el celular en silencio", "gracias a ti mamá te quiero",
            "cierra whatsapp", "para la música", "no sé qué hacer", "ya llegué", "listo para salir", "chao pescao está buena esa canción", "vete a la página de inicio",
            "olvídalo y llama a mamá", "abre youtube", "qué hora es", "" }) {
            ok(Callar.de(d) != Callar.Fuerza.FUERTE, "«" + d + "» no debería callarla");
            ok(!Callar.cierra(d, false), "«" + d + "» no debería cerrar");
        }
        // Cancelar lo pendiente: para, espera, cancela, no lo mandes; una despedida no cancela
        for (String d : new String[] { "para", "espera", "espérate", "cancela", "cancélalo", "no", "no no", "mejor no", "no lo mandes", "no lo envíes", "olvídalo",
            "déjalo", "nexa espera", "un momento", "no lo apagues", "cállate",
            "claro que no", "sí, espera", "no, así está bien", "así está bien", "déjalo así", "no gracias", "ni se te ocurra", "no, déjalo como está", "ay no, para nada" })
            ok(Callar.cancela(d), "«" + d + "» debería frenar lo pendiente");
        for (String d : new String[] { "gracias", "listo", "ok", "chao", "muchas gracias", "dile que gracias", "ya voy", "para mañana", "espera a que llegue mamá", "sí", "sí, apágalo", "claro que sí", "así está bien, mándalo", "no sé, apágalo" })
            ok(!Callar.cancela(d), "«" + d + "» no debería frenar lo pendiente");
        // Con música: «para» o «pausa» solos pausan la música
        for (String d : new String[] { "para", "pausa", "nexa para", "pausa eso", "pare por favor" }) ok(Callar.esPausa(d), "«" + d + "» es pausar");
        for (String d : new String[] { "cállate", "para la música ya", "gracias" }) ok(!Callar.esPausa(d), "«" + d + "» no es solo pausar");
        System.out.println("CALLAR: " + bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
