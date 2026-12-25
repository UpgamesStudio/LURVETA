package com.lurveta.nexa;

// 0.6.9: lo de todos los días con el tono «más tierna» (Tono.java). Sin Android:
//   java -cp /tmp/ordenes com.lurveta.nexa.TonoPrueba
public class TonoPrueba {
    static int bien = 0, mal = 0;
    static void ok(String que, boolean v) { if (v) bien++; else { mal++; System.out.println("  ✗ " + que); } }
    static void es(String antes, String despues) { String r = Tono.tierno(antes, 0); ok(antes + "\n      esperado: " + despues + "\n      obtenido: " + r, despues == null ? r == null : despues.equals(r)); }

    public static void main(String[] a) {
        es("A Mamita, por WhatsApp: «Te amo mucho. Buenos días y feliz Navidad». Lo envío en 3 segundos. Di «espera» para detenerlo.",
           "Para Mamita, por WhatsApp: «Te amo mucho. Buenos días y feliz Navidad». Te lo mando en tres segunditos. Si quieres que espere, dime «espera».");
        es("Le envié a Nati por WhatsApp Business: «Ya voy»", "Listo, ya se lo mandé a Nati.");
        es("Le envié a Nati por WhatsApp: «Te amo», 2 veces", "Listo, se lo mandé a Nati, 2 veces.");
        es("Envié al grupo Familia por WhatsApp: «Feliz Navidad»", "Listo, ya lo mandé al grupo Familia.");
        es("Listo, no lo envié.", "No pasa nada, no lo mandé.");
        es("No lo envié todavía. ¿Lo envío? Dime sí o no.", "Todavía no lo he mandado. ¿Se lo mando? Dime sí o no.");
        es("¿Qué le escribo a Mamita?", "¿Qué le quieres decir a Mamita?");
        es("¿A quién se lo envío?", "¿A quién se lo mando?");
        es("Estoy llamando a Mamita", "Ya te comunico con Mamita.");
        es("Estoy llamando a Juan por WhatsApp", "Ya te comunico con Juan por WhatsApp.");
        es("Cancelado.", "Listo, lo dejo así.");
        es("No te escuché. Cuando quieras, di nexa o toca el botón.", "No alcancé a oírte. Cuando quieras, dime «nexa» y aquí estoy.");
        es("Tengo varios contactos que coinciden con «Nati»: Nati Rojas, Nati Gómez. ¿A cuál? Dime el nombre completo",
           "Tengo a Nati Rojas y a Nati Gómez. ¿A cuál le escribo?");
        es("Tengo varios contactos que coinciden con «Nati»: Nati Rojas, Nati Gómez, Nati Pérez. ¿A cuál? Dime el nombre completo",
           "Tengo varios que se llaman «Nati»: Nati Rojas, Nati Gómez, Nati Pérez. ¿A cuál le escribo? Dime el nombre completo.");
        es("Al grupo Familia, por WhatsApp: «Feliz Navidad». Lo envío en 3 segundos. Di «espera» para detenerlo.",
           "Para el grupo Familia, por WhatsApp: «Feliz Navidad». Te lo mando en tres segunditos. Si quieres que espere, dime «espera».");
        es("No tienes mensajes nuevos de WhatsApp Business.", "No tienes mensajes nuevos.");
        es("No tienes mensajes nuevos de Mamita.", "Mamita no te ha escrito nada nuevo.");
        es("Mamita te escribió: «¿A qué hora llegas?».", "Mamita te escribió: «¿A qué hora llegas?».");
        es("Toqué enviar a Mamita, pero no alcancé a confirmar que salió. No lo vuelvo a enviar, para que no le llegue dos veces",
           "Le di enviar a Mamita. No pude comprobar que salió, así que no lo repito.");
        // Lo que no es de todos los días sale tal cual: emergencias, bancos, errores y lo que no se reconoce entero
        es("Llamé a emergencias", null);
        es("Me escondo mientras estás en tu banco", null);
        es("No pude responderle a Mamita desde la notificación. No se envió nada", null);
        es("Le envié a Nati por WhatsApp: «Ya voy» y algo más", null);
        // Lo dictado va igual, letra por letra, aunque traiga palabras que parecen de la frase
        String raro = "Le envié a Nati por WhatsApp: «Cancelado. Listo, no lo envié»";
        ok("lo dictado no se toca", "Listo, ya se lo mandé a Nati.".equals(Tono.tierno(raro, 0)));
        // Las formas cambian para no repetir
        ok("varias formas", !Tono.tierno("Cancelado.", 0).equals(Tono.tierno("Cancelado.", 1)));
        // Ninguna forma supone el género de la persona ni le pone cariño a un mensaje que puede ser serio, y cada forma con
        // lo dictado lo copia entero y sin cambios
        for (int i = 0; i < Tono.cuantas(); i++) for (int k = 0; k < Tono.formasDe(i); k++) {
            String f = Tono.forma(i, k).toLowerCase();
            ok("fila " + i + " forma " + k + " sin género ni cariño: " + f, !f.matches(".*\\b(?:tranquilo|tranquila|listo amigo|mi amor|quedó lindo|con cariño)\\b.*"));
        }
        ok("hay variedad: " + Tono.formas() + " formas en " + Tono.cuantas() + " frases", Tono.formas() >= 100);
        for (int v = 0; v < 4; v++) { String t = Tono.tierno("Le envié a Nati por WhatsApp: «Hola»", v); ok("no dice que le llegó: " + t, !t.toLowerCase().contains("lleg")); }
        System.out.println("Tono: " + bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
