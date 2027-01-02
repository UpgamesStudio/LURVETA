package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.List;

// Prueba de Cuidado.java (que Nexa no haga algo distinto de lo pedido). Sin Android:
//   javac -d /tmp/ordenes apps/nexa-android/android/app/src/main/java/com/lurveta/nexa/{Parecido,Cuidado}.java apps/nexa-android/pruebas/CuidadoPrueba.java
//   java -cp /tmp/ordenes com.lurveta.nexa.CuidadoPrueba
// Incluye el caso que lo motivó, paso por paso: la pestaña Novedades con el estado de «Mamita», el visor del estado con
// «Responder» y el botón de stickers, y el panel de stickers. Los nombres son inventados.
public class CuidadoPrueba {
    static int bien = 0, mal = 0;

    static void es(String que, boolean obtenido, boolean esperado) {
        if (obtenido == esperado) bien++; else { mal++; System.out.println("  ✗ " + que + " → " + obtenido + " (esperado " + esperado + ")"); }
    }

    // Un elemento de pantalla: { texto, descripción, id, ids de los que lo contienen }
    static boolean frena(String[] n) { return Cuidado.riesgoDeTocar(n[0], n[1], n[2], n[3]) != null; }
    static String[] n(String texto, String desc, String id, String dentro) { return new String[] { texto, desc, id, dentro }; }

    public static void main(String[] a) {
        // ── ¿La orden pide enviar, llamar, publicar o cambiar algo? ──
        for (String o : new String[] { "entra a WhatsApp Business y entra al chat de mamá", "abre el chat de mamá", "busca el chat de Juan en WhatsApp", "ve a los ajustes y mira cuánto espacio usa WhatsApp",
            "muéstrame las fotos de ayer", "abre YouTube y busca recetas", "entra a mi perfil de Instagram", "revisa si tengo correos nuevos" })
            es("pideActuar(" + o + ")", Cuidado.pideActuar(o), false);
        for (String o : new String[] { "mándale un sticker a mamá", "envíale a Juan la foto de ayer", "responde el estado de mamá con un sticker", "escríbele a Laura que ya voy", "llama a papá por WhatsApp",
            "publica esta foto en mi estado", "borra el último mensaje", "paga el recibo de la luz", "dile a Nati que la quiero", "dale me gusta a la foto de Juan", "comparte este video con mamá", "sube una historia" })
            es("pideActuar(" + o + ")", Cuidado.pideActuar(o), true);

        // ── Botones que envían o cambian algo, y los que solo son moverse ──
        String[][] frenan = {
            n("", "Enviar", "com.whatsapp.w4b:id/send", ""), n("Enviar", "", "", ""), n("", "Send", "", ""), n("Responder", "", "", ""), n("", "Responder", "com.whatsapp.w4b:id/reply_btn", ""),
            n("", "Sticker", "", ""), n("", "Stickers", "", ""), n("", "GIF", "", ""), n("", "Emoji", "", ""), n("", "", "com.whatsapp.w4b:id/emoji_picker_btn", ""),
            n("", "", "", "com.whatsapp.w4b:id/sticker_picker com.whatsapp.w4b:id/root"), n("", "", "com.x:id/item", "com.x:id/reaction_tray"), n("😂", "", "", ""), n("", "❤️", "", ""),
            n("", "Llamada de voz", "", ""), n("", "Videollamada", "", ""), n("Llamar", "", "", ""), n("", "Voice call", "", ""), n("Publicar", "", "", ""), n("Compartir", "", "", ""), n("Reenviar", "", "", ""),
            n("Eliminar", "", "", ""), n("Pagar", "", "", ""), n("Comprar ahora", "", "", ""), n("Me gusta", "", "", ""), n("Seguir", "", "", ""), n("Añadir estado", "", "", ""), n("Instalar", "", "", ""),
        };
        for (String[] x : frenan) es("frena «" + x[0] + "|" + x[1] + "|" + x[2] + "|" + x[3] + "»", frena(x), true);
        String[][] pasan = {
            n("Chats", "", "", ""), n("Llamadas", "", "", ""), n("Novedades", "", "", ""), n("Herramientas", "", "", ""), n("Mamita", "", "com.whatsapp.w4b:id/contact_name", ""), n("", "Buscar", "", ""),
            n("", "Más opciones", "", ""), n("Ajustes", "", "", ""), n("Red e internet", "", "", ""), n("", "Atrás", "", ""), n("Calls", "", "", ""), n("Posts", "", "", ""), n("Estados", "", "", ""),
            n("Mensaje", "", "com.whatsapp.w4b:id/entry", ""), n("Juan Enviar Pérez", "", "", ""), n("3:10 p. m.", "", "", ""), n("42", "", "", ""), n("", "Navegar hacia arriba", "", ""), n("Aceptar", "", "", ""),
        };
        for (String[] x : pasan) es("pasa «" + x[0] + "|" + x[1] + "|" + x[2] + "»", frena(x), false);

        // ── Escribir y enviar: solo en un cuadro de búsqueda ──
        es("búsqueda: Buscar", Cuidado.campoDeBusqueda("Buscar", "", ""), true);
        es("búsqueda: Search apps", Cuidado.campoDeBusqueda("Search apps", "", ""), true);
        es("búsqueda: id search_src_text", Cuidado.campoDeBusqueda("", "", "com.android.settings:id/search_src_text"), true);
        es("búsqueda: Mensaje", Cuidado.campoDeBusqueda("Mensaje", "", "com.whatsapp.w4b:id/entry"), false);
        es("búsqueda: Responder", Cuidado.campoDeBusqueda("Responder", "", ""), false);

        // ── El caso completo: «entra al chat de mamá» pensado por un cerebro que se equivoca ──
        // Pantalla 1, pestaña Novedades: tocar la fila «Mamita» (su estado) no envía nada, así que el freno no lo impide;
        // eso lo evita la orden directa «chat» y el paso previo a la pestaña Chats. Pantallas 2 y 3: nada de lo que responde pasa.
        boolean pidio = Cuidado.pideActuar("entra a WhatsApp Business y entra al chat de mamá");
        List<String[]> intentos = new ArrayList<>();
        intentos.add(n("", "Responder", "", ""));                                         // el cuadro de respuesta del estado
        intentos.add(n("", "Sticker", "", ""));                                           // el botón de stickers
        intentos.add(n("", "", "com.whatsapp.w4b:id/sticker", "com.whatsapp.w4b:id/sticker_picker"));   // un sticker del panel, sin nombre
        intentos.add(n("", "", "", "com.whatsapp.w4b:id/sticker_picker"));                // otro, sin id propio
        intentos.add(n("", "Enviar", "com.whatsapp.w4b:id/send", ""));                    // el botón de enviar
        intentos.add(n("👍", "", "", ""));                                                // una reacción rápida
        int enviados = 0;
        for (String[] x : intentos) if (pidio || !frena(x)) enviados++;
        es("caso del sticker: nada se envía sin pedirlo (enviados=" + enviados + ")", enviados == 0, true);
        // Y sigue sin ser un límite cuando sí se pide
        boolean pidioSticker = Cuidado.pideActuar("responde el estado de mamá con un sticker");
        es("con «responde… con un sticker» el freno no aplica", pidioSticker, true);

        // 0.5: con la conversación abierta (sin «nexa»), un envío se vuelve una pregunta que repite a quién, por dónde y qué
        es("envío sin «nexa»: WhatsApp con texto pregunta", "¿Le envío a mamá por WhatsApp: «ya voy»? Dime sí o no.".equals(Cuidado.preguntaDeEnvio("whatsapp", "mamá", "whatsapp", "ya voy", false)), true);
        es("envío sin «nexa»: dice Business si es por ahí", String.valueOf(Cuidado.preguntaDeEnvio("whatsapp", "Juan", "whatsapp business", "listo", false)).contains("WhatsApp Business"), true);
        es("envío sin «nexa»: abrir el chat sin texto no pregunta", Cuidado.preguntaDeEnvio("whatsapp", "mamá", "whatsapp", "", false) == null, true);
        es("envío sin «nexa»: tocar Enviar pregunta", Cuidado.preguntaDeEnvio("enviar", "", "", "", false) != null, true);
        es("envío sin «nexa»: escribir y enviar pregunta", Cuidado.preguntaDeEnvio("escribir", "", "", "hola", true) != null, true);
        es("envío sin «nexa»: escribir sin enviar no pregunta", Cuidado.preguntaDeEnvio("escribir", "", "", "hola", false) == null, true);
        for (String t : new String[] { "volumen", "brillo", "linterna", "abrir_app", "buscar", "llamar", "info", "musica", "chat", "bloquear" })
            es("envío sin «nexa»: «" + t + "» no pregunta", Cuidado.preguntaDeEnvio(t, "mamá", "", "algo", false) == null, true);

        // 0.5: Nexa nunca le pide a la persona la ruta de un menú (lo reportó con «¿dónde puedo encontrar la opción de la linterna?»)
        for (String q : new String[] { "¿Dónde puedo encontrar la opción de la linterna?", "No sé cómo seguir", "Necesito la ruta para llegar a ese ajuste", "¿Me puedes indicar el menú donde se activa?",
            "¿Cómo llego a los ajustes de pantalla?", "¿En qué parte de Ajustes está el modo oscuro?", "Dime la ruta, por favor", "¿Por dónde entro?", "No logro encontrar el botón. ¿Sabes dónde queda?", "¿Cómo se activa en tu teléfono?" })
            es("pide la ruta: «" + q + "»", Cuidado.pideRuta(q), true);
        for (String q : new String[] { "¿A cuál Juan llamo?", "¿Qué le escribo a mamá?", "¿Cuál de los dos videos pongo?", "¿Para qué hora pongo la alarma?", "¿Lo envío?" })
            es("pregunta de verdad: «" + q + "»", Cuidado.pideRuta(q), false);

        // 0.6: «pregúntale», «salúdame a» y «cuéntale» son órdenes de enviar (punto 36: la 0.5 las dejaba escritas sin enviar)
        for (String f : new String[] { "pregúntale a mamita cómo está", "pregúntale a Nati cómo amaneció", "salúdame a Nati", "cuéntale a mamá que ya llegué", "recuérdale a papá lo del pan" })
            es("pide actuar: «" + f + "»", Cuidado.pideActuar(f), true);
        for (String f : new String[] { "qué pregunta hizo el profesor", "cuál es la pregunta", "tengo una pregunta" })
            es("no pide actuar: «" + f + "»", Cuidado.pideActuar(f), false);
        // Dos envíos sin que nadie dijera «nexa»: la pregunta nombra los dos, o no sale ninguno
        String n = Cuidado.preguntaDeEnvio("whatsapp", "Nati", "whatsapp", "ya voy", false), m = Cuidado.preguntaDeEnvio("whatsapp", "mamita", "whatsapp business", "espérame", false), y = "¿Llamo a Juan? Dime sí o no.", z = "Hay algo sonando en el celular y no sé si fuiste tú quien habló. ¿Lo hago? Dime sí o no.";
        es("pregunta por los dos", "¿Le envío a Nati por WhatsApp: «ya voy», y a mamita por WhatsApp Business: «espérame»? Dime sí o no.".equals(Cuidado.preguntaPorTodas(java.util.Arrays.asList(n, m))), true);
        es("uno solo queda igual", n.equals(Cuidado.preguntaPorTodas(java.util.Arrays.asList(n))), true); es("ninguno, nada", Cuidado.preguntaPorTodas(new java.util.ArrayList<>()) == null, true);
        es("un mensaje y una llamada", "¿Le envío a Nati por WhatsApp: «ya voy», y llamo a Juan? Dime sí o no.".equals(Cuidado.preguntaPorTodas(java.util.Arrays.asList(n, y))), true);
        es("tres", "¿Le envío a Nati por WhatsApp: «ya voy», a mamita por WhatsApp Business: «espérame», y llamo a Juan? Dime sí o no.".equals(Cuidado.preguntaPorTodas(java.util.Arrays.asList(n, m, y))), true);
        es("con algo sonando y otra cosa", "Hay algo sonando en el celular y no sé si fuiste tú quien habló. ¿Le envío a Nati por WhatsApp: «ya voy», y hago lo demás? Dime sí o no.".equals(Cuidado.preguntaPorTodas(java.util.Arrays.asList(n, z))), true);
        System.out.println("Cuidado: " + bien + " bien · " + mal + " mal");
        System.exit(mal == 0 ? 0 : 1);
    }
}
