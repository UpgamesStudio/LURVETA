package com.lurveta.nexa;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 0.6.9 · Lo que dice Nexa en lo de todos los días, con el tono «más tierna» que el dueño eligió (23 dic). El alma (Alma.java)
 * ya cubría la linterna, la hora o abrir una app; aquí van los mensajes (las frases de alma-mensajes-0.6.1.md, que aprobó el
 * 23 dic con «si me gusta, agrega mas», y más), las llamadas, las preguntas que hace y lo que dice cuando no oyó o se canceló
 * algo, que seguían sonando secos. Reglas puras, sin Android.
 *
 * Solo cambia cómo se dice, nunca qué: los datos (a quién, por dónde, el mensaje tal cual) se copian de la frase original, y
 * si la frase no se reconoce entera sale como estaba. Lo dictado para otra persona no se toca: va entre «» y se copia igual.
 * Ninguna forma dice que algo salió o llegó si no se comprobó, ni supone si la persona es hombre o mujer, ni le pone cariño
 * a un mensaje que puede ser serio. Emergencias, bancos y errores de verdad no pasan por aquí.
 */
final class Tono {
    private Tono() { }

    // Cada fila: la frase de siempre (entera, con grupos con nombre) y sus formas tiernas con {persona}, {app}, {texto}…
    private static final String[][] FRASES = {
        // 1. Antes de enviar (3 segundos para decir «espera»). Al grupo también
        { "^Al grupo (?<persona>.+?), por (?<app>WhatsApp|WhatsApp Business): «(?<texto>.+)»\\. Lo envío en 3 segundos\\. Di «espera» para detenerlo\\.$",
          "Para el grupo {persona}, por {app}: «{texto}». Te lo mando en tres segunditos. Si quieres que espere, dime «espera».",
          "Al grupo {persona}, por {app}: «{texto}». Lo mando en tres segundos." },
        { "^A (?<persona>.+?), por (?<app>WhatsApp|WhatsApp Business): «(?<texto>.+)»\\. Lo envío en 3 segundos\\. Di «espera» para detenerlo\\.$",
          "Para {persona}, por {app}: «{texto}». Te lo mando en tres segunditos. Si quieres que espere, dime «espera».",
          "A {persona}, por {app}: «{texto}». Lo mando en tres segundos.",
          "Para {persona}, por {app}: «{texto}». Si quieres cambiarlo, dime «espera».",
          "Le escribo a {persona} por {app}: «{texto}». Va en tres segundos.",
          "«{texto}», para {persona} por {app}. Lo envío enseguida.",
          "A {persona} le va por {app}: «{texto}». Dime «espera» si no.",
          "Listo para {persona}, por {app}: «{texto}». Sale en un momentico.",
          "«{texto}» para {persona}, por {app}. Lo mando ya, salvo que me digas «espera».",
          "Le dejo a {persona} por {app}: «{texto}». En tres segundos se va." },
        // 2. Enviado y comprobado en el chat. Casi ninguna repite el texto: ya se dijo antes de enviarlo
        { "^Le envié a (?<persona>.+?) por (?<app>WhatsApp|WhatsApp Business): «(?<texto>.+)»$",
          "Listo, ya se lo mandé a {persona}.", "Enviado a {persona}.", "Ya salió para {persona}.", "Listo, tu mensaje ya va para {persona}.",
          "Hecho. Le escribí a {persona}.", "Ya está en el chat de {persona}.", "Listo, enviado. {persona} lo verá cuando mire el chat.",
          "Se lo mandé a {persona} por {app}, listo.", "Se fue para {persona}: «{texto}»." },
        { "^Le envié a (?<persona>.+?) por (?<app>WhatsApp|WhatsApp Business): «(?<texto>.+)», (?<n>\\d) veces$",
          "Listo, se lo mandé a {persona}, {n} veces.", "Hecho: {n} veces para {persona}." },
        { "^Envié al grupo (?<persona>.+?) por (?<app>WhatsApp|WhatsApp Business): «(?<texto>.+)»$",
          "Listo, ya lo mandé al grupo {persona}.", "Ya está en el grupo {persona}.", "Enviado al grupo {persona}." },
        // 3. Tocó enviar y no pudo comprobarlo: no lo repite
        { "^Toqué enviar a (?<persona>.+?), pero no alcancé a confirmar que salió\\. No lo vuelvo a enviar, para que no le llegue dos veces$",
          "Le di enviar a {persona}. No pude comprobar que salió, así que no lo repito.",
          "A {persona} le toqué enviar. No estoy segura de que saliera; no lo vuelvo a mandar.",
          "Toqué enviar. No vi el mensaje en el chat de {persona}, así que no lo mando dos veces.",
          "Le di enviar a {persona} y no alcancé a comprobarlo. No lo repito sin que me digas." },
        // 4. No salió: sigue escrito en el campo
        { "^Lo dejé escrito a (?<persona>.+?), pero no salió: toqué enviar y el mensaje sigue en el campo$",
          "No salió: el mensaje sigue escrito en el chat de {persona}.", "Ay, no se fue. Quedó escrito para {persona}, sin enviar.",
          "Toqué enviar y no salió. El mensaje sigue en el chat de {persona}.", "No pude mandarlo a {persona}; quedó escrito ahí.",
          "No se envió a {persona}. Lo dejé escrito por si quieres intentarlo.", "El mensaje a {persona} no salió. Sigue escrito en su chat.",
          "No logré enviarlo. Quedó en el chat de {persona}, sin mandar." },
        // 5. Dos contactos parecidos (con tres o más, la lista entera)
        { "^Tengo varios contactos que coinciden con «(?<nombre>.+?)»: (?<persona>[^,]+), (?<otra>[^,]+)\\. ¿A cuál\\? Dime el nombre completo$",
          "Tengo a {persona} y a {otra}. ¿A cuál le escribo?", "Encontré dos: {persona} y {otra}. ¿Cuál es?",
          "Hay dos parecidos, {persona} y {otra}. Dime cuál, porfa.", "¿{persona} o {otra}? Tengo los dos guardados.",
          "Tengo dos con ese nombre: {persona} y {otra}. ¿A quién va?", "¿Es para {persona} o para {otra}?" },
        { "^Tengo varios contactos que coinciden con «(?<nombre>.+?)»: (?<lista>.+)\\. ¿A cuál\\? Dime el nombre completo$",
          "Tengo varios que se llaman «{nombre}»: {lista}. ¿A cuál le escribo? Dime el nombre completo." },
        { "^Tengo varios contactos que coinciden con «(?<nombre>.+?)»: (?<lista>.+)\\. Dímelo otra vez con el nombre completo$",
          "Tengo varios que se llaman «{nombre}»: {lista}. Dímelo otra vez con el nombre completo, porfa." },
        // 6. Falta lo que le escribe
        { "^¿Qué le escribo a (?<persona>.+?)\\?$",
          "¿Qué le quieres decir a {persona}?", "Cuéntame, ¿qué le digo a {persona}?", "¿Qué le mando a {persona}?",
          "¿Qué quieres decirle a {persona}?", "¿Qué le pongo a {persona}?", "Dime, ¿qué le escribo a {persona}?" },
        { "^¿Qué le escribo\\?$", "¿Qué le quieres decir?", "Cuéntame, ¿qué le digo?", "¿Qué le pongo?" },
        { "^¿Qué le pregunto a (?<persona>.+?)\\?$", "¿Qué le quieres preguntar a {persona}?", "Dime, ¿qué le pregunto a {persona}?" },
        { "^¿Qué le respondo (?<a>a|al grupo) (?<persona>.+?)\\?$", "¿Qué le quieres responder {a} {persona}?", "Dime, ¿qué le contesto {a} {persona}?" },
        { "^¿A quién se lo envío\\?$", "¿A quién se lo mando?", "¿Para quién es?" },
        { "^¿A (?<persona>.+?) le escribo por WhatsApp o por WhatsApp Business\\? Me lo dices una vez y lo recuerdo$",
          "¿A {persona} le escribo por WhatsApp o por Business? Me lo dices una vez y ya me acuerdo siempre." },
        // 7. Lo detuvo
        { "^Listo, no lo envié\\.?$", "No pasa nada, no lo mandé.", "Listo, no lo mandé.", "Ya, lo dejé sin enviar.", "Listo, me detuve. Nada enviado.", "Paré. No salió nada." },
        { "^No lo envié todavía\\. ¿Lo envío\\? Dime sí o no\\.$", "Todavía no lo he mandado. ¿Se lo mando? Dime sí o no." },
        { "^(?<antes>.+) ¿Lo envío\\? Dime sí o no\\.$", "{antes} ¿Se lo mando? Dime sí o no." },
        // 8. Leer un mensaje (uno solo; varios se leen como siempre)
        { "^(?<persona>[^:«»]{1,60}) te escribió: «(?<texto>[^«»]+)»\\.$",
          "{persona} te escribió: «{texto}».", "De {persona}: «{texto}».", "Mensaje de {persona}: «{texto}».", "{persona} dice: «{texto}».",
          "Te llegó de {persona}: «{texto}».", "{persona} te mandó: «{texto}».", "Tienes uno de {persona}: «{texto}»." },
        // 9. No hay mensajes
        { "^No tienes mensajes nuevos de (?:WhatsApp|WhatsApp Business)\\.?$",
          "No tienes mensajes nuevos.", "Todo en calma, no te ha escrito nadie.", "Nada nuevo por ahora.", "Sin mensajes nuevos, todo al día.",
          "No hay nada sin leer.", "Estás al día, no hay mensajes nuevos.", "Por ahora no te llegó nada." },
        { "^No tienes mensajes nuevos de (?<persona>.+?)\\.?$", "{persona} no te ha escrito nada nuevo.", "De {persona} no hay nada nuevo.", "Nada nuevo de {persona} por ahora." },
        { "^No encontré a «(?<persona>.+?)» en tus contactos$", "No encuentro a «{persona}» en tus contactos. ¿Me lo dices como lo tienes guardado?" },
        { "^Ya no hay más\\.?$", "Eso era todo, ya no hay más.", "Ya no hay más, estás al día." },
        // Llamadas
        { "^Estoy llamando a (?<persona>.+?) por WhatsApp$", "Ya te comunico con {persona} por WhatsApp.", "Llamando a {persona} por WhatsApp, ya casi.", "Marcándole a {persona} por WhatsApp." },
        { "^Estoy llamando a (?<persona>.+)$", "Ya te comunico con {persona}.", "Llamando a {persona}, ya casi.", "Marcándole a {persona}." },
        // Lo del panel
        { "^Cancelado\\.$", "Listo, lo dejo así.", "No pasa nada, ya no lo hago.", "Listo, cancelado." },
        { "^No te escuché\\. Cuando quieras, di nexa o toca el botón\\.$", "No alcancé a oírte. Cuando quieras, dime «nexa» y aquí estoy.", "Se me escapó lo que dijiste. Cuando quieras, dime «nexa»." },
        { "^No te escuché\\. Dime otra vez\\.$", "No te alcancé a oír. ¿Me lo repites?", "Perdón, no te oí. Dímelo otra vez." },
        { "^Sigo con lo anterior\\. Espera un momento\\.$", "Todavía estoy terminando lo anterior. Ya casi.", "Dame un momentico, termino lo anterior." },
        { "^¿Qué hago\\?$", "¿En qué te ayudo?", "Dime, ¿qué hacemos?" },
        { "^Escribe y toca Enviar\\.$", "Escríbeme y toca Enviar." },
        { "^Listo\\.$", "Listo, ya está.", "Hecho.", "Ya quedó." },
        { "^¿Qué te recuerdo\\?$", "¿Qué quieres que te recuerde?", "Dime, ¿qué te recuerdo?" },
        { "^No tienes recordatorios guardados\\.$", "No tienes recordatorios guardados. Cuando quieras, te ayudo a poner uno." },
    };
    private static final Pattern[] P = new Pattern[FRASES.length];
    private static final Pattern HUECO = Pattern.compile("\\{(\\w+)\\}");
    static { for (int i = 0; i < FRASES.length; i++) P[i] = Pattern.compile(FRASES[i][0]); }

    /** La forma tierna de esa frase, o null si no es una de las de siempre. `vez` escoge entre las formas, para no repetir. */
    static String tierno(String texto, int vez) {
        if (texto == null) return null;
        String t = texto.trim();
        for (int i = 0; i < P.length; i++) {
            Matcher m = P[i].matcher(t);
            if (!m.matches()) continue;
            String forma = FRASES[i][1 + Math.floorMod(vez, FRASES[i].length - 1)];
            Matcher h = HUECO.matcher(forma);
            StringBuffer b = new StringBuffer();
            while (h.find()) {
                String v;
                try { v = m.group(h.group(1)); } catch (IllegalArgumentException e) { v = null; }
                h.appendReplacement(b, Matcher.quoteReplacement(v == null ? "" : v));
            }
            h.appendTail(b);
            return b.toString();
        }
        return null;
    }

    /** Cuántas filas tienen forma tierna, y cuántas formas hay en total (para las pruebas y el resumen). */
    static int cuantas() { return FRASES.length; }
    static int formas() { int n = 0; for (String[] f : FRASES) n += f.length - 1; return n; }
    static int formasDe(int i) { return FRASES[i].length - 1; }
    static String forma(int i, int k) { return FRASES[i][1 + k]; }
}
