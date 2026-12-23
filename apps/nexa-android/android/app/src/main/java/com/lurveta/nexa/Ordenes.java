package com.lurveta.nexa;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// Entiende las órdenes directas («abre WhatsApp, toca Buscar», «pon Soda Stereo en Spotify», «envíale a mamá por
// WhatsApp que ya voy», «busca recetas de arepas») y las convierte en pasos para ManosNexa, sin salir del teléfono.
// Lo que no es una orden directa devuelve null: eso lo piensa Nexa en el servidor.
// Java puro (sin clases de Android) para poder probarlo en cualquier máquina: pruebas/OrdenesPrueba.java.
final class Ordenes {
    private Ordenes() {}

    private static final String VERBOS = "abre|abrir|abreme|lanza|inicia|toca|tocar|pulsa|presiona|oprime|escribe|escribir|escribele|teclea|envia|enviar|envialo|enviarlo|enviale|manda|mandale|dile|avisale|baja|bajar|bajale|sube|subir|subele|desliza|atras|vuelve|volver|regresa|ve|inicio|recientes|notificaciones|espera|bloquea|bloquear|apaga|pon|ponme|reproduce|coloca|pausa|pausar|para|deten|siguiente|anterior|reanuda|continua|toma|haz|saca|busca|buscame|googlea|investiga";
    private static final String MUSICA = "spotify|youtube music|yt music|youtube|deezer|tidal|apple music|amazon music|soundcloud";
    private static final String WA = "whatsapp business|whatsapp|wasap|guasap";
    private static final Pattern CORTE = Pattern.compile("(?:(?:\\s*[,;]\\s*|\\.\\s+)(?:(?:y\\s+)?(?:luego|despues)\\s+|y\\s+)?|\\s+(?:y\\s+luego|y\\s+despues|luego|despues|y)\\s+)(?=(?:" + VERBOS + ")\\b)");

    static String llano(String t) {
        return Normalizer.normalize(Normalizer.normalize(t == null ? "" : t, Normalizer.Form.NFC), Normalizer.Form.NFD).replaceAll("\\p{M}+", "").toLowerCase();
    }

    private static String limpio(String t) {
        return t.trim().replaceAll("^[\"'«“]+|[\"'»”.]+$", "").trim();
    }

    private static String js(String t) {
        StringBuilder b = new StringBuilder("\"");
        for (char c : t.toCharArray()) {
            if (c == '"' || c == '\\') b.append('\\').append(c);
            else if (c < 0x20) b.append(' ');
            else b.append(c);
        }
        return b.append('"').toString();
    }

    private static String paso(String tipo, String... pares) {
        StringBuilder b = new StringBuilder("{\"tipo\":").append(js(tipo));
        for (int i = 0; i + 1 < pares.length; i += 2) {
            if (pares[i + 1] == null) continue;
            b.append(",\"").append(pares[i]).append("\":");
            if (pares[i].equals("ms")) b.append(pares[i + 1]); else b.append(js(pares[i + 1]));
        }
        return b.append('}').toString();
    }

    private static Matcher m(String re, String l) {
        Matcher x = Pattern.compile(re).matcher(l);
        return x.matches() ? x : null;
    }

    // El trozo original (con tildes y mayúsculas) que corresponde al grupo g del texto llano
    private static String orig(String o, Matcher x, int g) {
        return x.start(g) < 0 ? null : limpio(o.substring(x.start(g), x.end(g)));
    }

    /** ¿Es una pregunta o charla (va a /nexus/chat) y no algo que hacer en el teléfono? */
    static boolean esPregunta(String texto) {
        String l = llano(texto).trim();
        return l.startsWith("¿") || l.endsWith("?") || l.matches("^(?:que|como|cual|cuales|cuanto|cuantos|cuanta|cuantas|quien|quienes|donde|cuando|por que|para que|dime|explicame|cuentame|recomiendame|sabes|puedes decirme|hola|gracias|buenos dias|buenas)\\b.*") || l.contains("lurveta");
    }

    /** Pasos en JSON ([{"tipo":…}, …]) o null si alguna parte no es una orden directa. */
    static String entender(String texto) {
        String original = Normalizer.normalize(texto == null ? "" : texto, Normalizer.Form.NFC).trim().replaceAll("[.!]+$", "");
        String todo = llano(original);
        if (todo.length() != original.length() || todo.isEmpty()) return null;
        List<int[]> trozos = new ArrayList<>();
        Matcher c = CORTE.matcher(todo);
        int ini = 0;
        // Un mensaje de WhatsApp se queda entero: lo que va después de «que diga» no se parte en órdenes
        boolean mensaje = todo.matches(".*\\b(?:" + WA + ")\\b.*") && todo.matches("^(?:envia|enviale|manda|mandale|dile|escribele|avisale|escribe)\\b.*");
        while (!mensaje && c.find()) { trozos.add(new int[] { ini, c.start() }); ini = c.end(); }
        trozos.add(new int[] { ini, todo.length() });
        List<String> pasos = new ArrayList<>();
        List<String> tipos = new ArrayList<>(), apps = new ArrayList<>();
        for (int[] t : trozos) {
            String l0 = todo.substring(t[0], t[1]), o0 = original.substring(t[0], t[1]);
            int izq = l0.length() - l0.replaceAll("^\\s+", "").length();
            String l = l0.trim(), o = o0.substring(izq, izq + l.length());
            if (l.isEmpty()) continue;
            Matcher x;
            String p, app = null;
            if (m("(?:ve |vuelve |volver |regresa )?(?:a |al |a la )?(?:pantalla de )?inicio", l) != null) p = paso("inicio");
            else if (m("(?:bloquea|bloquear|apaga)(?: (?:el|la|mi))? (?:celular|cel|telefono|movil|pantalla)", l) != null) p = paso("bloquear");
            else if (m("(?:toma|haz|saca) (?:una? )?(?:captura|pantallazo|screenshot)(?: de (?:la )?pantalla)?", l) != null) p = paso("captura");
            else if ((x = m("(sube|subir|subele|baja|bajar|bajale)(?: (?:el|al))? volumen", l)) != null) p = paso("volumen", "direccion", x.group(1).startsWith("sub") ? "subir" : "bajar");
            else if (m("(?:pausa|pausar|para|deten)(?: (?:la )?(?:musica|cancion))?", l) != null) p = paso("media", "tecla", "pausa");
            else if (m("(?:siguiente|(?:pon |pasa a )?(?:la )?siguiente(?: cancion)?|pasa (?:la|de) cancion|cambia (?:la|de) cancion)", l) != null) p = paso("media", "tecla", "siguiente");
            else if (m("(?:anterior|(?:pon )?(?:la )?(?:cancion )?anterior)", l) != null) p = paso("media", "tecla", "anterior");
            else if (m("(?:reproduce|reanuda|continua)(?: (?:la )?musica)?", l) != null) p = paso("media", "tecla", "play");
            else if ((x = m("(?:pon|ponme|reproduce|coloca)(?: a sonar)? (?:algo de )?(?:musica|una cancion|canciones)(?: (?:en|con|por) (" + MUSICA + "))?", l)) != null) { app = x.group(1); p = paso("musica", "app", app); }
            else if ((x = m("(?:pon|ponme|reproduce|coloca)(?: la cancion| el tema| a)? (.+) (?:en|con|por) (" + MUSICA + ")", l)) != null) p = paso("musica", "texto", orig(o, x, 1), "app", x.group(2));
            // WhatsApp: «envíale un mensaje a mi mamá por WhatsApp que diga ya voy», «dile a Juan por WhatsApp que llego tarde»
            else if ((x = m("(?:envia(?:le)?|manda(?:le)?|escribe(?:le)?|dile|avisale)(?: un)?(?: mensaje| texto)? a (?:mi )?(.+?) (?:por|en|al|a traves de) (" + WA + ")(?:(?: que diga| diciendo| que dice| y dile que| que|:|,)? (.+))?", l)) != null) p = paso("whatsapp", "contacto", orig(o, x, 1), "app", x.group(2), "texto", x.group(3) == null ? null : orig(o, x, 3));
            else if ((x = m("(?:envia(?:le)?|manda(?:le)?)(?: un)? (?:mensaje (?:de|por) )?(" + WA + ") a (?:mi )?(.+?)(?:(?: que diga| diciendo| que dice|:|,) (.+))?", l)) != null) p = paso("whatsapp", "contacto", orig(o, x, 2), "app", x.group(1), "texto", x.group(3) == null ? null : orig(o, x, 3));
            else if ((x = m("(?:busca|buscame|googlea|investiga) (.+?)(?: (?:en|por) (google maps|maps|youtube|google|internet|la web|chrome))?", l)) != null) p = paso("buscar", "texto", orig(o, x, 1), "donde", x.group(2));
            else if (m("(?:atras|vuelve|volver|regresa|vuelve atras|ve atras)", l) != null) p = paso("atras");
            else if (m("(?:abre |baja )?(?:las )?notificaciones", l) != null) p = paso("notificaciones");
            else if (m("(?:abre )?(?:las )?(?:apps )?recientes", l) != null) p = paso("recientes");
            else if ((x = m("(?:baja|bajar|sube|subir|desliza)(?: (?:hacia |para |a )?(?:la )?(abajo|arriba|izquierda|derecha))?", l)) != null) p = paso("deslizar", "direccion", x.group(1) != null ? x.group(1) : (l.startsWith("sub") ? "arriba" : "abajo"));
            else if ((x = m("espera(?: (\\d{1,2})(?: segundos?)?)?", l)) != null) p = paso("esperar", "ms", String.valueOf(Math.min(x.group(1) == null ? 2 : Integer.parseInt(x.group(1)), 10) * 1000));
            else if (m("(?:envia|enviar|envialo|enviarlo)", l) != null) p = paso("enviar");
            else if ((x = m("(?:abre|abrir|abreme|lanza|inicia) (?:la app |la aplicacion |el |la |los |las )?(.+)", l)) != null) { app = orig(o, x, 1); p = paso("abrir_app", "app", app); }
            else if ((x = m("(?:toca|tocar|pulsa|presiona|oprime) (?:en |sobre )?(?:el boton |la opcion |el |la )?(.+)", l)) != null) p = paso("tocar", "texto", orig(o, x, 1));
            else if ((x = m("(?:escribe|escribir|teclea) (.+)", l)) != null) p = paso("escribir", "texto", orig(o, x, 1));
            else return null;
            // «abre Spotify y pon música»: la música va a la app que se acaba de abrir
            if (p.equals("{\"tipo\":\"musica\"}") && !tipos.isEmpty() && tipos.get(tipos.size() - 1).equals("abrir_app")) p = paso("musica", "app", apps.get(apps.size() - 1));
            pasos.add(p);
            tipos.add(p.substring(9, p.indexOf('"', 9)));
            apps.add(app);
        }
        return pasos.isEmpty() ? null : "[" + String.join(",", pasos) + "]";
    }
}
