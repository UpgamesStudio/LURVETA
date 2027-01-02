package com.lurveta.nexa;

// Prueba de lo que Nexa entiende de Lurveta (EnLurveta.java), con frases como las diría la gente: cortas, al revés y con errores.
public class EnLurvetaPrueba {
    static int bien = 0, mal = 0;
    static void ok(String que, boolean v, Object d) { if (v) bien++; else { mal++; System.out.println("  ✗ " + que + "  → " + d); } }
    static void es(String que, String... frases) { for (String f : frases) { String r = Ordenes.entender(f); ok(f, r != null && r.contains("\"tipo\":\"lurveta\",\"que\":\"" + que + "\""), r); } }
    static void con(String frase, String que, String... trae) { String r = Ordenes.entender(frase); boolean v = r != null && r.contains("\"que\":\"" + que + "\""); for (String t : trae) v &= r != null && r.contains(t); ok(frase + " " + java.util.Arrays.toString(trae), v, r); }
    static void no(String... frases) { for (String f : frases) { String r = Ordenes.entender(f); ok("no: " + f, r == null || !r.contains("\"tipo\":\"lurveta\""), r); } }
    static void sigue(String frase, String tema, String trae) { String r = EnLurveta.sigue(frase, tema); ok(tema + ": " + frase, trae == null ? r == null : r != null && r.contains(trae), r); }

    public static void main(String[] a) {
        es("numeros", "cómo va mi última publicación", "¿cómo le va a mi última publicación?", "léeme los números de mi última publicación", "nexa los números de mi publicación", "cuántas descargas tiene mi última publicación", "cuántas descargas lleva mi publicación", "qué tal va lo que subí", "cuántas vistas tiene mi última publicación",
            "dime las estadísticas de mi última publicación", "mi última publicación cómo va", "cómo va la publicación", "cómo le va a mi última app", "cuántos favoritos tiene mi publicación", "cuántas descargas tiene mi última app", "cuántos me gusta tiene mi última publicación", "qué estrellas tiene mi última publicación", "los números de lo último que publiqué", "cuánto lleva mi última publicación", "cómo está mi publicación");
        con("cómo va Musicor en Lurveta", "numeros", "\"titulo\":\"Musicor\""); con("cuántas descargas tiene Musicor en Lurveta", "numeros", "\"titulo\":\"Musicor\""); con("cuántas descargas lleva la publicación de Carros Locos", "numeros", "\"titulo\":\"Carros Locos\""); con("cómo va mi última publicación", "numeros");
        { String r = Ordenes.entender("cómo va mi última publicación"); ok("la última va sin título", !r.contains("titulo"), r); }
        con("cómo va mi última publicación frente a la anterior", "numeros", "\"modo\":\"comparar\"");
        // 0.7, lámina 13: comparar es ya una hoja propia. «La anterior» no es un título
        for (String f : new String[] { "a mi última publicación le va mejor que a la anterior o peor, compárala con la anterior", "compara mi última publicación con la anterior", "mi publicación va mejor o peor que la otra", "compárame mi última publicación con la pasada" }) { String r = Ordenes.entender(f); ok(f, r != null && r.contains("\"tipo\":\"creador\",\"que\":\"comparar\"") && !r.contains("\"b\":"), r); }

        es("comentarios", "léeme los comentarios de mi última publicación", "qué me comentaron", "me han comentado algo", "qué dicen de mi última publicación", "léeme mis comentarios", "tengo comentarios nuevos en Lurveta", "hay comentarios sin responder", "qué comentarios tengo sin responder", "quién comentó mi publicación", "qué opinan de mi última app en Lurveta", "léeme los comentarios de Lurveta", "qué comentaron en mi publicación");
        con("hay comentarios sin responder", "comentarios", "pendientes"); con("cuáles comentarios me faltan por responder en Lurveta", "comentarios", "pendientes");
        es("mensajes", "léeme los mensajes de Lurveta", "tengo mensajes en Lurveta", "quién me escribió en Lurveta", "me han escrito en Lurveta", "en Lurveta quién me escribió", "revisa los mensajes de Lurveta", "hay mensajes nuevos en Lurveta");
        con("cómo me fue hoy en Lurveta", "dia"); es("resumen", "cómo voy en Lurveta", "dame el resumen de Lurveta", "resumen del día en Lurveta", "ponme al día con Lurveta", "qué ha pasado en Lurveta", "cuántas descargas llevo hoy", "cuántas descargas tuve ayer", "tengo seguidores nuevos", "cuántos seguidores nuevos tengo", "qué me perdí en Lurveta", "cómo va Lurveta hoy", "quién me empezó a seguir", "qué pasó en Lurveta");
        es("novedades", "qué hay de nuevo en Lurveta", "qué hay nuevo en Lurveta", "novedades de Lurveta", "qué han publicado los que sigo", "lo último de Lurveta", "qué salió nuevo en Lurveta", "qué hay en Lurveta", "qué publicaron quienes sigo", "hay algo nuevo de los que sigo", "cuéntame qué hay de nuevo en Lurveta");
        es("recomendar", "recomiéndame algo de Lurveta", "qué me recomiendas de Lurveta", "recomiéndame un juego en Lurveta", "qué puedo descargar en Lurveta", "sugiéreme algo de Lurveta", "algo bueno en Lurveta", "qué puedo jugar en Lurveta");
        con("recomiéndame un juego en Lurveta", "recomendar", "\"categoria\":\"juego\"");
        con("busca juegos ligeros en Lurveta", "buscar", "\"texto\":\"juegos ligeros\""); con("en Lurveta busca un editor de fotos", "buscar", "\"texto\":\"editor de fotos\""); con("búscame en Lurveta mods de carros", "buscar", "\"texto\":\"mods de carros\""); con("hay emuladores en Lurveta", "buscar", "emuladores"); con("quiero juegos de carros de Lurveta", "buscar", "juegos de carros"); con("mira si hay apps de música en Lurveta", "buscar", "apps de música");
        for (String f : new String[] { "avísame si comentan mi publicación", "avísame cuando me comenten en Lurveta", "avísame lo de Lurveta", "avísame si pasa algo en Lurveta", "avísame cuando me escriban en Lurveta", "avísame si llega algo de Lurveta", "dime cuando alguien comente mi publicación", "activa los avisos de Lurveta", "avísame cada vez que descarguen mi publicación", "avísame cuando tenga un seguidor nuevo" }) con(f, "avisos", "\"modo\":\"prender\"");
        for (String f : new String[] { "ya no me avises de Lurveta", "no me avises de los comentarios", "deja de avisarme de Lurveta", "apaga los avisos de Lurveta" }) con(f, "avisos", "\"modo\":\"apagar\"");
        con("qué avisos tengo en Lurveta", "avisos", "leer"); con("léeme las notificaciones de Lurveta", "avisos", "leer");
        es("guia", "ayúdame a publicar en Lurveta", "ayúdame a publicar", "quiero publicar algo en Lurveta", "guíame para publicar", "quiero publicar un juego en Lurveta", "me ayudas a publicar una app", "hagamos una publicación nueva", "quiero publicar algo", "cómo publico en Lurveta", "voy a subir una app en Lurveta", "nueva publicación");
        con("responde el comentario de beto que muchas gracias", "responder", "\"a\":\"beto\"", "\"texto\":\"muchas gracias\""); con("respóndele al último comentario que ya lo arreglé", "responder", "\"cual\":\"ultimo\"", "ya lo arreglé"); con("contesta el comentario de ana_99 en Lurveta diciendo que sale mañana", "responder", "ana_99");
        con("escríbele a beto en Lurveta que ya subí la versión nueva", "escribir", "\"a\":\"beto\"", "\"texto\":\"ya subí la versión nueva\""); con("dile a carla por Lurveta que gracias por seguirme", "escribir", "\"a\":\"carla\""); con("en Lurveta escríbele a beto23 que hola", "escribir", "beto23", "hola");
        con("abre mi última publicación", "abrir"); con("muéstrame mi publicación de Musicor", "abrir", "Musicor");

        // ── Lo que sigue siendo de otra parte ──
        no("abre Lurveta", "léeme los mensajes", "quién me escribió", "léeme los comentarios", "avísame si llega alguna notificación", "avísame si me escribe mamita", "publica musica.apk en Lurveta", "sube musica.apk a Lurveta", "dile a mamá que mi publicación quedó bonita", "recuérdame revisar los comentarios de Lurveta mañana a las 8", "busca comentarios de futbol en Google", "cuánto cuesta el plan premium de Lurveta", "qué es Lurveta", "cómo retiro mi plata de Lurveta",
            "publica un estado en WhatsApp", "qué hay de nuevo", "cómo va el partido", "cuántas descargas tiene WhatsApp", "abre la publicación de Facebook", "pon música", "cómo va la batería", "ayúdame", "quiero publicar una foto en Instagram", "responde los mensajes");

        // ── Lo que sigue de lo que se acaba de decir ──
        sigue("ábreme el segundo", "resultados", "\"cual\":\"2\""); sigue("la tercera", "resultados", "\"cual\":\"3\""); sigue("abre la última", "resultados", "\"cual\":\"-1\""); sigue("abre el 2", "resultados", "\"cual\":\"2\""); sigue("ábrelo", "resultados", "\"cual\":\"1\""); sigue("abre WhatsApp", "resultados", null); sigue("ábreme la segunda", "comentarios", null); sigue("abre el uno", "resultados", "\"cual\":\"1\"");
        sigue("y cómo va frente a la anterior", "numeros", "comparar"); sigue("compárala", "numeros", "comparar"); sigue("y los comentarios", "numeros", "comentarios"); sigue("ábrela", "numeros", "abrir"); sigue("va mejor o peor que la otra", "numeros", "comparar"); sigue("qué le comentaron", "numeros", "comentarios");
        sigue("respóndele que muchas gracias", "comentarios", "\"texto\":\"muchas gracias\""); sigue("respóndele al segundo que ya lo arreglé", "comentarios", "\"cual\":\"segundo\""); sigue("contéstale a beto que sí", "comentarios", "\"a\":\"beto\""); sigue("respóndele", "comentarios", "responder"); sigue("dile que gracias", "mensajes", "escribir"); sigue("léeme más", "comentarios", "\"modo\":\"mas\""); sigue("qué hora es", "comentarios", null); sigue("sube el volumen", "resultados", null);

        // ── Publicar, una respuesta a la vez ──
        ok("título", EnLurveta.respuesta("titulo", "Se llama Carros Locos").equals("Carros Locos"), EnLurveta.respuesta("titulo", "Se llama Carros Locos"));
        ok("archivo dicho", EnLurveta.respuesta("archivo", "el archivo se llama musica punto apk").equals("musica.apk"), EnLurveta.respuesta("archivo", "el archivo se llama musica punto apk"));
        ok("categoría", EnLurveta.respuesta("categoria", "es un juego").equals("un juego"), EnLurveta.respuesta("categoria", "es un juego"));
        ok("sin portada", EnLurveta.noQuiere("sin portada") && EnLurveta.noQuiere("no asi esta bien") && !EnLurveta.noQuiere("un juego de carros"), "");
        ok("cancelar", EnLurveta.cancela("cancela") && EnLurveta.cancela("ya no") && EnLurveta.cancela("listo olvidalo") && EnLurveta.cancela("si pero dejalo") == false && EnLurveta.cancela("ok cancelala") && !EnLurveta.cancela("para celulares viejos que no corren nada"), "");
        ok("cambiar", EnLurveta.cambia("cambia el titulo").equals("titulo") && EnLurveta.cambia("no cambiale la descripcion").equals("descripcion") && EnLurveta.cambia("si publicala").isEmpty(), "");
        ok("comillas no rompen el paso", !Ordenes.entender("busca \"juegos\" en Lurveta").contains("\"\""), Ordenes.entender("busca \"juegos\" en Lurveta"));

        // ── Lo que dice ──
        java.util.List<String> u = java.util.Arrays.asList("beto", "ana_99", "beto", "carlos23", "carla");
        ok("por nombre, el más nuevo", EnLurveta.aCual("Beto", 0, u, 3) == 0, EnLurveta.aCual("Beto", 0, u, 3)); ok("nombre sin los números", EnLurveta.aCual("carlos", 0, u, 3) == 3, EnLurveta.aCual("carlos", 0, u, 3)); ok("si dos se parecen pregunta", EnLurveta.aCual("carl", 0, u, 3) == -2, EnLurveta.aCual("carl", 0, u, 3));
        ok("quien no está, no se adivina", EnLurveta.aCual("pedro", 0, u, 3) == -1, ""); ok("sin decir a quién y varios leídos, pregunta", EnLurveta.aCual("", 0, u, 3) == -2, ""); ok("el segundo", EnLurveta.aCual("", 2, u, 3) == 1, ""); ok("el último que se leyó", EnLurveta.aCual("", -1, u, 3) == 2, ""); ok("uno solo", EnLurveta.aCual("", 0, java.util.Arrays.asList("beto"), 1) == 0, "");
        // 0.7.2: un mensaje para alguien de Lurveta se reconoce por cómo empieza, diga lo que diga y sea tan largo como sea
        String largo = "hola Camila te escribo para contarte que ayer vi tu publicación con calma y leí cada comentario me pareció muy buena sobre todo la parte de las pantallas y quería preguntarte si mañana a las 8 puedes pasarme la guía porque en mi celular no abre y me sale un aviso raro cuando la toco también quería saber si piensas publicar otra versión este mes y si va a seguir gratis para todos muchas gracias por tu trabajo";
        for (String f : new String[] { "escríbele a Camila en Lurveta que ", "mándale un mensaje a Camila por Lurveta que diga ", "en Lurveta escríbele a Camila que ", "escríbale a Camila en Lurveta que " })
            ok("largo: " + f, ("[{\"tipo\":\"lurveta\",\"que\":\"escribir\",\"a\":\"Camila\",\"texto\":\"" + largo + "\"}]").equals(Ordenes.entender(f + largo)), Ordenes.entender(f + largo));
        ok("nombra un comentario", String.valueOf(Ordenes.entender("escríbele a Camila en Lurveta que me gustó tu comentario")).contains("\"texto\":\"me gustó tu comentario\""), "");
        ok("responder un comentario sigue igual", String.valueOf(Ordenes.entender("respóndele al comentario de Camila en Lurveta que muchas gracias")).contains("\"que\":\"responder\""), "");
        // …también con la conversación de Lurveta abierta, que es donde el «en Lurveta que» se iba dentro del mensaje
        for (String tema : new String[] { "mensajes", "comentarios" }) for (String f : new String[] { "escríbele a mama en lurveta que ", "escríbale a mama en lurveta que " })
            ok("siguiendo " + tema + ": " + f, String.valueOf(EnLurveta.sigue(f + largo, tema)).equals("{\"tipo\":\"lurveta\",\"que\":\"escribir\",\"a\":\"mama\",\"texto\":\"" + largo + "\"}"), EnLurveta.sigue(f + largo, tema));
        ok("responder al comentario, con «en Lurveta»", "{\"tipo\":\"lurveta\",\"que\":\"responder\",\"a\":\"carlos\",\"texto\":\"ya lo arreglo\"}".equals(EnLurveta.sigue("respóndele a carlos en lurveta que ya lo arreglo", "comentarios")), EnLurveta.sigue("respóndele a carlos en lurveta que ya lo arreglo", "comentarios"));
        ok("respóndele que…", "{\"tipo\":\"lurveta\",\"que\":\"escribir\",\"texto\":\"ya comí\"}".equals(EnLurveta.sigue("respóndele que ya comí", "mensajes")), EnLurveta.sigue("respóndele que ya comí", "mensajes"));
        for (String f : new String[] { "dile a mama por whatsapp que ya voy", "escríbele a mama mañana a las 8 que ya voy", "dile a mama en diez minutos que ya voy" })
            ok("no sigue el tema: " + f, EnLurveta.sigue(f, "mensajes") == null, EnLurveta.sigue(f, "mensajes"));
        for (String f : new String[] { "dile a Nati que entre en Lurveta que ya subí la app", "dile a Nati por WhatsApp que la vi en Lurveta que está bonita" })
            ok("es un recado de WhatsApp: " + f, String.valueOf(Ordenes.entender(f)).contains("\"tipo\":\"whatsapp\",\"contacto\":\"Nati\""), Ordenes.entender(f));
        String c = EnLurveta.compara("Musicor", new long[] { 12, 1, 3 }, "Carros", new long[] { 30, 4, 0 }, 9);
        ok("compara solo con cifras", c.equals("«Musicor» lleva 12 descargas, 1 favorito y 3 comentarios. La anterior, «Carros», 30 descargas, 4 favoritos y 0 comentarios. En descargas va 18 abajo. Ten en cuenta que la anterior lleva 9 días más publicada."), c);
        java.util.List<String[]> l = new java.util.ArrayList<>();
        l.add(new String[] { "beto", "Musicor", "Muy buena app." }); l.add(new String[] { "ana", "Musicor", "¿Sale para iPhone?" });
        ok("comentarios leídos", EnLurveta.leidos(l, 0, 5, true).equals("Tienes 5 comentarios. Los más nuevos, en «Musicor». 1, @beto: Muy buena app. 2, @ana: ¿Sale para iPhone? Quedan 3. Di «léeme más», o «respóndele al primero que…»."), EnLurveta.leidos(l, 0, 5, true));
        ok("uno solo", EnLurveta.leidos(l.subList(0, 1), 0, 1, true).equals("Tienes 1 comentario. En «Musicor». @beto: Muy buena app. Para responder, di «respóndele que…»."), EnLurveta.leidos(l.subList(0, 1), 0, 1, true));
        java.util.List<String[]> n = new java.util.ArrayList<>();
        n.add(new String[] { "comentario", "Musicor", "@beto comentó en «Musicor».", "" }); n.add(new String[] { "comentario", "Musicor", "@ana comentó en «Musicor».", "" }); n.add(new String[] { "seguidor", "", "@carla empezó a seguirte.", "" }); n.add(new String[] { "sistema", "Mensaje de @mama", "Te escribió @mama en Lurveta.", "1" });
        ok("avisos juntos, lo urgente primero", EnLurveta.junta(n).equals("Urgente. Te escribió @mama en Lurveta. 2 comentarios en «Musicor». @carla empezó a seguirte."), EnLurveta.junta(n));
        ok("sin avisos no dice nada", EnLurveta.junta(new java.util.ArrayList<>()).isEmpty(), "");

        java.util.TimeZone bog = java.util.TimeZone.getTimeZone("America/Bogota"); long ahora = 1798232400000L;      // 25 de diciembre de 2026, 4 de la tarde
        ok("la foto, de cuándo es", EnLurveta.cuando(ahora - 3600000, ahora, bog).startsWith("hoy, a las 3") && EnLurveta.cuando(ahora - 86400000, ahora, bog).startsWith("ayer, a las 4") && EnLurveta.cuando(ahora - 5 * 86400000L, ahora, bog).startsWith("el 20 de diciembre, a las 4"), EnLurveta.cuando(ahora - 5 * 86400000L, ahora, bog));
        ok("cambiar la portada", EnLurveta.cambia("cambia la foto").equals("portada") && EnLurveta.cambia("cambia la descripcion").equals("descripcion"), "");

        System.out.println("En Lurveta: " + bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
