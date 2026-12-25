package com.lurveta.nexa;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 0.6.9 · Lo que dice Nexa en lo de todos los días, con el tono «más tierna» que el dueño eligió (23 dic). El alma (Alma.java)
 * ya cubría la linterna, la hora o abrir una app; aquí van los mensajes, las llamadas, las preguntas que hace y lo que dice
 * cuando no oyó o se canceló algo, que seguían sonando secos. Reglas puras, sin Android.
 *
 * Solo cambia cómo se dice, nunca qué: los datos (a quién, por dónde, el mensaje tal cual) se copian de la frase original,
 * y si la frase trae algo que no se reconoce entero, sale como estaba. Lo dictado para otra persona no se toca: va entre
 * «» y se copia igual. Emergencias, bancos y errores de verdad no pasan por aquí.
 */
final class Tono {
    private Tono() { }

    // { la frase de siempre (entera), y una o más formas tiernas con $1, $2… para los datos }
    private static final String[][] FRASES = {
        // Mensajes
        { "^A (.+?), por (WhatsApp|WhatsApp Business): «(.+)»\\. Lo envío en 3 segundos\\. Di «espera» para detenerlo\\.$",
          "Para $1, por $2: «$3». Te lo mando en tres segunditos. Si quieres que espere, dime «espera».",
          "Va para $1, por $2: «$3». En tres segunditos sale. Si no, dime «espera»." },
        { "^Al grupo (.+?), por (WhatsApp|WhatsApp Business): «(.+)»\\. Lo envío en 3 segundos\\. Di «espera» para detenerlo\\.$",
          "Para el grupo $1, por $2: «$3». Te lo mando en tres segunditos. Si quieres que espere, dime «espera»." },
        { "^Le envié a (.+?) por (WhatsApp|WhatsApp Business): «(.+)»$", "Listo, ya se lo mandé a $1.", "Se lo mandé a $1 por $2, listo.", "Hecho, se lo mandé a $1." },
        { "^Le envié a (.+?) por (WhatsApp|WhatsApp Business): «(.+)», (\\d) veces$", "Listo, se lo mandé a $1, $4 veces." },
        { "^Envié al grupo (.+?) por (WhatsApp|WhatsApp Business): «(.+)»$", "Listo, ya lo mandé al grupo $1." },
        { "^Listo, no lo envié\\.?$", "Tranquilo, no lo mandé.", "Listo, no lo mandé. Aquí sigo." },
        { "^No lo envié todavía\\. ¿Lo envío\\? Dime sí o no\\.$", "Todavía no lo he mandado. ¿Se lo mando? Dime sí o no." },
        { "^(.+) ¿Lo envío\\? Dime sí o no\\.$", "$1 ¿Se lo mando? Dime sí o no." },
        { "^¿Qué le escribo a (.+?)\\?$", "¿Qué le quieres decir a $1?", "Cuéntame, ¿qué le digo a $1?" },
        { "^¿Qué le escribo\\?$", "¿Qué le quieres decir?" },
        { "^¿Qué le pregunto a (.+?)\\?$", "¿Qué le quieres preguntar a $1?" },
        { "^¿Qué le respondo (a|al grupo) (.+?)\\?$", "¿Qué le quieres responder $1 $2?" },
        { "^¿A quién se lo envío\\?$", "¿A quién se lo mando?" },
        { "^¿A (.+?) le escribo por WhatsApp o por WhatsApp Business\\? Me lo dices una vez y lo recuerdo$",
          "¿A $1 le escribo por WhatsApp o por Business? Me lo dices una vez y ya me acuerdo siempre." },
        { "^Tengo varios contactos que coinciden con «(.+?)»: (.+)\\. ¿A cuál\\? Dime el nombre completo$", "Tengo varios que se llaman «$1»: $2. ¿A cuál le escribo? Dime el nombre completo." },
        { "^Tengo varios contactos que coinciden con «(.+?)»: (.+)\\. Dímelo otra vez con el nombre completo$", "Tengo varios que se llaman «$1»: $2. Dímelo otra vez con el nombre completo, porfa." },
        { "^No encontré a «(.+?)» en tus contactos$", "No encuentro a «$1» en tus contactos. ¿Me lo dices como lo tienes guardado?" },
        { "^No tienes mensajes nuevos de (.+?)\\.?$", "$1 no te ha escrito nada nuevo." },
        { "^Ya no hay más\\.?$", "Eso era todo, ya no hay más." },
        // Llamadas
        { "^Estoy llamando a (.+?) por WhatsApp$", "Ya te comunico con $1 por WhatsApp.", "Llamando a $1 por WhatsApp, ya casi." },
        { "^Estoy llamando a (.+)$", "Ya te comunico con $1.", "Llamando a $1, ya casi." },
        // Lo del panel
        { "^Cancelado\\.$", "Listo, lo dejo así.", "Tranquilo, ya no lo hago." },
        { "^No te escuché\\. Cuando quieras, di nexa o toca el botón\\.$", "No alcancé a oírte. Cuando quieras, dime «nexa» y aquí estoy." },
        { "^No te escuché\\. Dime otra vez\\.$", "No te alcancé a oír. ¿Me lo repites?" },
        { "^Sigo con lo anterior\\. Espera un momento\\.$", "Todavía estoy terminando lo anterior. Ya casi." },
        { "^¿Qué hago\\?$", "¿En qué te ayudo?" },
        { "^Escribe y toca Enviar\\.$", "Escríbeme y toca Enviar." },
        { "^Listo\\.$", "Listo, ya está.", "Hecho." },
        { "^¿Qué te recuerdo\\?$", "¿Qué quieres que te recuerde?" },
        { "^No tienes recordatorios guardados\\.$", "No tienes recordatorios guardados. Cuando quieras, te ayudo a poner uno." },
    };
    private static final Pattern[] P = new Pattern[FRASES.length];
    static { for (int i = 0; i < FRASES.length; i++) P[i] = Pattern.compile(FRASES[i][0]); }

    /** La forma tierna de esa frase, o null si no es una de las de siempre. `vez` escoge entre las formas, para no repetir. */
    static String tierno(String texto, int vez) {
        if (texto == null) return null;
        String t = texto.trim();
        for (int i = 0; i < P.length; i++) {
            Matcher m = P[i].matcher(t);
            if (!m.matches()) continue;
            int n = FRASES[i].length - 1;
            String forma = FRASES[i][1 + Math.floorMod(vez, n)];
            StringBuilder b = new StringBuilder();
            Matcher g = Pattern.compile("\\$(\\d)").matcher(forma);
            int desde = 0;
            while (g.find()) {
                b.append(forma, desde, g.start());
                int k = Integer.parseInt(g.group(1));
                b.append(k <= m.groupCount() && m.group(k) != null ? m.group(k) : "");
                desde = g.end();
            }
            b.append(forma.substring(desde));
            return b.toString();
        }
        return null;
    }

    /** Cuántas frases de siempre tienen forma tierna (para las pruebas y el resumen). */
    static int cuantas() { return FRASES.length; }

    /** La frase de siempre de la fila i (sin datos), para las pruebas. */
    static String patron(int i) { return FRASES[i][0]; }
}
