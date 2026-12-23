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

    private static final String VERBOS = "abre|abrir|abreme|lanza|inicia|toca|tocar|pulsa|presiona|oprime|escribe|escribir|escribele|teclea|envia|enviar|envialo|enviarlo|enviale|manda|mandale|dile|avisale|baja|bajar|bajale|sube|subir|subele|desliza|atras|vuelve|volver|regresa|ve|inicio|recientes|notificaciones|espera|bloquea|bloquear|apaga|pon|ponme|reproduce|coloca|pausa|pausar|para|deten|siguiente|anterior|reanuda|continua|toma|haz|saca|busca|buscame|googlea|investiga|entra|entrar|ingresa|metete|muestra|muestrame|describe|describeme|lee|leeme|traduce|traduceme";
    private static final String MUSICA = "spotify|youtube music|yt music|youtube|deezer|tidal|apple music|amazon music|soundcloud";
    private static final String SITIOS = "google maps|maps|mapas|youtube|you tube|tiktok|tik tok|spotify|play store|google play|tienda|tienda de apps|google|internet|web|chrome";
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

    // Frases que empiezan como otra orden («busca baterías para carro») no son una pregunta sobre el teléfono
    private static final String NO_ORDEN = "(?!(?:busca|buscame|googlea|investiga|abre|abrir|toca|escribe|pon|ponme|reproduce|envia|enviale|manda|mandale|dile|escribele|avisale) )";

    // «¿cuál es el estado de la batería?», «cuánta batería me queda», «batería»; no «¿qué es una batería de litio?»
    private static final String BATERIA = "(?:(?:dime|oye) )?(?:(?:cual es|como esta|como va|como anda|que tal|que tal esta|cuanta|cuanto|que|que tanta|como voy de|como estoy de) )?"
        + "(?:(?:el |la |mi )?(?:estado|nivel|porcentaje|carga) (?:de |del )?)?(?:la |mi |el )?(?:bateria|pila)"
        + "(?: (?:tengo|tiene|queda|me queda|le queda|hay|tiene el celular|del celular|del telefono|de mi celular|de mi telefono|actual|restante|ahora))*";

    // «sube el brillo», «baja el volumen», «pon el brillo al 80», «volumen al máximo», «más brillo»
    private static String nivel(Matcher x) {
        String verbo = x.group(1) != null ? x.group(1) : x.group(3) != null ? x.group(3) : "pon";
        String que = x.group(2) != null ? x.group(2) : x.group(4) != null ? x.group(4) : x.group(5), n = x.group(6);
        if (n != null) {
            String v = n.equals("maximo") || n.equals("tope") ? "100" : n.equals("minimo") ? "0" : n.equals("medio") || n.equals("la mitad") ? "50" : String.valueOf(Math.min(100, Integer.parseInt(n)));
            return paso(que, "nivel", v);
        }
        if (verbo.matches("pon|ponle|deja") || x.group(5) != null) return null;        // «pon el volumen» sin decir a cuánto: no es una orden completa
        return paso(que, "direccion", verbo.matches("sube|subir|subele|aumenta|mas") ? "subir" : "bajar");
    }

    /** El nombre del archivo que se pide publicar: «musica.apk», «musica punto apk», o las palabras tras «publica…». */
    static String archivoDe(String orden) {
        String o = orden == null ? "" : orden.trim().replaceAll("(?i)\\s+punto\\s+(apk|xapk|apks|zip|rar|7z|pdf|exe|obb|mp3|mp4|png|jpg|txt|json)\\b", ".$1");
        Matcher m = Pattern.compile("([\\p{L}\\p{N}_\\-()\\.]+\\.[A-Za-z0-9]{2,5})(?![\\p{L}\\p{N}])").matcher(o);
        while (m.find()) if (!m.group(1).toLowerCase().matches("(?:www\\.)?lurveta\\.com|github\\.com.*")) return m.group(1);
        String l = llano(o).replaceAll("^(?:publica|publicar|publicame|publicalo|sube|subir|subeme)\\s+", "").replaceAll("^(?:en|a) lurveta\\s+", "")
            .replaceAll("^(?:el archivo|la app|el juego|el apk|la apk|mi)\\s+", "");
        l = l.split("\\s*(?:,| y | ponle | con el nombre | con nombre | llamad[oa] | en lurveta| a lurveta| de github| del repo)", 2)[0].trim();
        return l.matches("(?:en|a)?\\s*lurveta") ? "" : l;
    }

    private static String alarma(Matcher x) {
        int h = Integer.parseInt(x.group(1)), min = 0;
        String m = x.group(2), parte = x.group(3) == null ? "" : x.group(3);
        if (m != null) min = m.equals("media") ? 30 : m.equals("cuarto") ? 15 : Integer.parseInt(m);
        boolean tarde = parte.startsWith("tarde") || parte.startsWith("noche") || parte.startsWith("p"), manana = parte.startsWith("man") || parte.startsWith("mad") || parte.startsWith("a");
        if (tarde && h < 12) h += 12;
        if (manana && h == 12) h = 0;
        if (h > 23 || min > 59) return paso("decir", "texto", "No entendí esa hora para la alarma");
        return paso("alarma", "hora", String.valueOf(h), "minuto", String.valueOf(min));
    }

    /** ¿Es una pregunta o charla (va a /nexus/chat) y no algo que hacer en el teléfono? */
    static boolean esPregunta(String texto) {
        String l = llano(texto).trim();
        return l.startsWith("¿") || l.endsWith("?") || l.matches("^(?:que|como|cual|cuales|cuanto|cuantos|cuanta|cuantas|quien|quienes|donde|cuando|por que|para que|dime|explicame|cuentame|recomiendame|sabes|puedes decirme|hola|gracias|buenos dias|buenas)\\b.*") || l.contains("lurveta");
    }

    /** Pasos en JSON ([{"tipo":…}, …]) o null si alguna parte no es una orden directa. */
    static String entender(String texto) {
        String original = Normalizer.normalize(texto == null ? "" : texto, Normalizer.Form.NFC).replaceAll("[¿?¡!]", " ").trim().replaceAll("[.]+$", "").trim();
        // «Nexa, describe…», «oye Nexa abre…», «…por favor»: el saludo y la cortesía no son parte de la orden
        original = original.replaceAll("(?i)^(?:(?:oye|hey|ok|hola)[ ,]+)?nexa[ ,:]+", "").replaceAll("(?i)[ ,]+por favor$", "").replaceAll("(?i)^por favor[ ,]+", "").trim();
        String todo = llano(original);
        if (todo.length() != original.length() || todo.isEmpty()) return null;
        // Publicar un archivo del teléfono en Lurveta: la frase va entera (Nexa la lee en el servidor para armar la ficha)
        if (todo.matches("^(?:publica|publicar|publicame|publicalo)\\b.*") || todo.matches("^(?:sube|subir|subeme)\\b.*\\blurveta\\b.*"))
            return "[" + paso("publicar", "orden", limpio(Normalizer.normalize(texto, Normalizer.Form.NFC)), "archivo", archivoDe(original)) + "]";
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
            String p, app = null, chatDe = null, chatApp = null;
            boolean trasWa = !tipos.isEmpty() && tipos.get(tipos.size() - 1).equals("abrir_app") && apps.get(apps.size() - 1) != null && llano(apps.get(apps.size() - 1)).matches("(?:" + WA + ")");
            if (m("(?:ve |vuelve |volver |regresa )?(?:a |al |a la )?(?:pantalla de )?inicio", l) != null) p = paso("inicio");
            else if (m("(?:bloquea|bloquear)(?: (?:el|la|mi))? (?:celular|cel|telefono|movil|pantalla)|apaga(?:r)?(?: la)? pantalla", l) != null) p = paso("bloquear");
            // El propio teléfono: apagar, y lo que la app sabe contestar sola (sin servidor)
            else if ((x = m("(apaga|apagar|apagame|reinicia|reiniciar|reiniciame)(?: (?:el|la|mi))? (?:celular|cel|telefono|movil|dispositivo|equipo)", l)) != null) p = paso("apagar", "modo", x.group(1).startsWith("rein") ? "reiniciar" : "apagar");
            else if (m("(?:abre |muestra |saca )?(?:el )?menu de (?:apagado|encendido)", l) != null) p = paso("apagar", "modo", "menu");
            else if (m(BATERIA + "|(?:cuanta|que|que tanta) carga (?:tengo|tiene|me queda|queda)|(?:esta|se esta) cargando(?: el (?:celular|telefono))?", l) != null) p = paso("info", "que", "bateria");
            else if (m("(?:dime )?(?:que hora es|que horas son|la hora|que hora tienes|hora actual)", l) != null) p = paso("info", "que", "hora");
            else if (m("(?:dime )?(?:que dia es(?: hoy)?|que fecha es(?: hoy)?|a que (?:dia|fecha) estamos|la fecha(?: de hoy)?|fecha de hoy|a como estamos(?: hoy)?)", l) != null) p = paso("info", "que", "fecha");
            else if (m(NO_ORDEN + "(?:cuanto|cuanta|que|que tanto|como esta|como va|estado de|dime)(?: .*)? (?:almacenamiento|espacio|memoria)(?: .*)?", l) != null) p = paso("info", "que", "almacenamiento");
            else if (m("(?:dime )?(?:en cuanto|a cuanto|como|cual es|que nivel tiene|en que nivel)(?: esta| es)?(?: el)?(?: nivel (?:de|del))? volumen(?: .*)?", l) != null) p = paso("info", "que", "volumen");
            else if (m("(?:dime si )?(?:estoy conectad[oa](?: a (?:internet|wifi|la red))?|tengo (?:internet|wifi|conexion|datos|senal)|hay (?:internet|wifi|conexion)|a que (?:wifi|red) estoy conectad[oa]|como esta (?:el|la|mi) (?:internet|wifi|conexion|red|senal))", l) != null) p = paso("info", "que", "red");
            else if ((x = m("(enciende|prende|activa|pon|apaga|quita|desactiva)(?:me)?(?: la| el)? (?:linterna|flash)", l)) != null) p = paso("linterna", "estado", x.group(1).matches("apaga|quita|desactiva") ? "apagar" : "encender");
            else if ((x = m("(enciende|prende|activa|conecta|apaga|quita|desactiva|desconecta)(?:me)?(?: el| la| los)? (wifi|wi fi|wi-fi|bluetooth|blutu|bluetu)", l)) != null) p = paso("ajuste", "cual", x.group(2).startsWith("w") ? "wifi" : "bluetooth", "estado", x.group(1).matches("apaga|quita|desactiva|desconecta") ? "apagar" : "encender");
            else if ((x = m("(?:pon|ponme|programa|crea|configura|despiertame)(?: una?)?(?: alarma)?(?: para| a)? las? (\\d{1,2})(?:(?::| y | con | )(\\d{1,2}|media|cuarto))?(?: horas?)?(?: (?:de la |de el |del |en la |por la )?(manana|tarde|noche|madrugada|mediodia|am|pm|a m|p m|a\\.m\\.|p\\.m\\.))?", l)) != null && (l.contains("alarma") || l.startsWith("despiertame"))) p = alarma(x);
            else if ((x = m("(?:pon|ponme|programa|inicia|crea)(?: una?)? (?:temporizador|cronometro|timer|cuenta atras|cuenta regresiva) (?:de|por|a|en) (\\d{1,3}) (segundos?|minutos?|horas?)", l)) != null) p = paso("temporizador", "segundos", String.valueOf(Integer.parseInt(x.group(1)) * (x.group(2).startsWith("s") ? 1 : x.group(2).startsWith("m") ? 60 : 3600)));
            else if (m("(?:toma|haz|saca) (?:una? )?(?:captura|pantallazo|screenshot)(?: de (?:la )?pantalla)?", l) != null) p = paso("captura");
            else if ((x = m("(?:(sube|subir|subele|aumenta|baja|bajar|bajale|reduce|disminuye|pon|ponle|deja)(?:me)?(?: (?:el|al|le))? (volumen|brillo)|(mas|menos) (volumen|brillo)|(volumen|brillo))(?: (?:al|a|en|hasta)(?: el)? (maximo|minimo|medio|la mitad|tope|\\d{1,3})(?: por ciento| %|%)?)?", l)) != null && (x.group(1) != null || x.group(3) != null || x.group(6) != null)) p = nivel(x);
            else if (m("(?:silencia|silenciar|mutea)(?: (?:el|la|mi))?(?: (?:celular|telefono|volumen|musica|sonido))?|quita(?:le)? el (?:sonido|volumen)|pon(?:lo)?(?: el (?:celular|telefono))? en silencio", l) != null) p = paso("volumen", "nivel", "0");
            else if (m("(?:pausa|pausar|para|deten)(?: (?:la )?(?:musica|cancion))?|(?:apaga|quita|calla) (?:la )?(?:musica|cancion)", l) != null) p = paso("media", "tecla", "pausa");
            else if (m("(?:siguiente|(?:pon |pasa a )?(?:la )?siguiente(?: cancion)?|pasa (?:la|de) cancion|cambia (?:la|de) cancion)", l) != null) p = paso("media", "tecla", "siguiente");
            else if (m("(?:anterior|(?:pon )?(?:la )?(?:cancion )?anterior)", l) != null) p = paso("media", "tecla", "anterior");
            else if (m("(?:reproduce|reanuda|continua)(?: (?:la )?musica)?", l) != null) p = paso("media", "tecla", "play");
            // Poner un video: «pon videos de gatos en TikTok», «pon el tráiler de Dune en YouTube»
            else if ((x = m("(?:pon|ponme|reproduce|coloca|muestrame|ver)(?: (?:el|un|unos|los|algun|algunos))? videos? (?:de |del |sobre )?(.+?)(?: (?:en|por) (youtube|tiktok|tik tok))?", l)) != null) p = paso("video", "texto", orig(o, x, 1), "app", x.group(2));
            else if ((x = m("(?:pon|ponme|reproduce|coloca|muestrame)(?: la cancion| el tema| el video| a)? (.+) (?:en|por) (tiktok|tik tok)", l)) != null) p = paso("video", "texto", orig(o, x, 1), "app", "tiktok");
            else if ((x = m("(?:pon|ponme|reproduce|coloca)(?: a sonar)? (?:algo de )?(?:musica|una cancion|canciones)(?: (?:en|con|por) (" + MUSICA + "))?", l)) != null) { app = x.group(1); p = paso("musica", "app", app); }
            else if ((x = m("(?:pon|ponme|reproduce|coloca)(?: la cancion| el tema| a)? (.+) (?:en|con|por) (" + MUSICA + ")", l)) != null) p = paso("musica", "texto", orig(o, x, 1), "app", x.group(2));
            // La pantalla, para usar el teléfono solo de oído: describirla, leerla o traducirla
            else if ((x = m("(?:traduce|traduceme|traducir)(?: (?:lo que (?:dice|hay|sale|aparece)(?: en)?|el texto de|todo lo de))?(?: (?:mi|la|esta))? pantalla(?: (?:al|a|en) (.+))?", l)) != null) p = paso("pantalla", "modo", "traducir", "idioma", x.group(1) == null ? null : orig(o, x, 1));
            else if (m("(?:lee|leeme|leer)(?: (?:lo que (?:dice|hay|sale|aparece)(?: en)?|el texto de|todo lo de))?(?: (?:mi|la|esta))? pantalla|que dice(?: en)?(?: (?:mi|la|esta))? pantalla", l) != null) p = paso("pantalla", "modo", "leer");
            else if (m("(?:describe|describeme|describir|explica|explicame|cuentame|dime)(?: (?:lo que (?:hay|ves|se ve|sale|aparece)(?: en)?|que (?:hay|ves|se ve)(?: en)?))?(?: (?:mi|la|esta))? pantalla|que (?:hay|ves|se ve|tengo|aparece|sale)(?: en)?(?: (?:mi|la|esta))? pantalla|en que pantalla estoy|que app (?:es esta|tengo abierta)", l) != null) p = paso("pantalla", "modo", "describir");
            // Abrir un chat sin escribir ni enviar nada: «entra al chat de mamá», «abre el chat de Juan en WhatsApp Business»
            else if ((x = m("(?:abre|abrir|abreme|entra|entrar|ve|ir|vete|ingresa|metete|muestra|muestrame|busca|buscame)(?: a la| en la| en el| a el| al| la| el| a| en)? (?:chat privado|chat|conversacion)(?: de la| del| de| con)? (?:mi )?(.+?)(?: (?:en|por|de|del) (" + WA + "))?", l)) != null) { chatDe = orig(o, x, 1); chatApp = x.group(2); p = ""; }
            else if ((x = m("(?:busca|buscame|abre|abreme|entra|muestrame)(?: a| al)? (?:mi )?(.+?) (?:en|por) (" + WA + ")", l)) != null) { chatDe = orig(o, x, 1); chatApp = x.group(2); p = ""; }
            // WhatsApp: «envíale un mensaje a mi mamá por WhatsApp que diga ya voy», «dile a Juan por WhatsApp que llego tarde»
            else if ((x = m("(?:envia(?:le)?|manda(?:le)?|escribe(?:le)?|dile|avisale)(?: un)?(?: mensaje| texto)? a (?:mi )?(.+?) (?:por|en|al|a traves de) (" + WA + ")(?:(?: que diga| diciendo| que dice| y dile que| que|:|,)? (.+))?", l)) != null) p = paso("whatsapp", "contacto", orig(o, x, 1), "app", x.group(2), "texto", x.group(3) == null ? null : orig(o, x, 3));
            else if ((x = m("(?:envia(?:le)?|manda(?:le)?)(?: un)? (?:mensaje (?:de|por) )?(" + WA + ") a (?:mi )?(.+?)(?:(?: que diga| diciendo| que dice|:|,) (.+))?", l)) != null) p = paso("whatsapp", "contacto", orig(o, x, 2), "app", x.group(1), "texto", x.group(3) == null ? null : orig(o, x, 3));
            // Llamadas: «llama a mamá», «llama al 3001234567», «llama a Laura por WhatsApp»
            else if ((x = m("(?:llama|llamar|llamale|llamame|marca|marcale|telefonea|haz(?:le)? una llamada)(?: a| al| a la| a el)? (?:mi )?(.+?)(?: (?:por|en|al|con|a traves de) (" + WA + "))?", l)) != null) p = paso("llamar", "contacto", orig(o, x, 1), "app", x.group(2));
            else if ((x = m("(?:cuelga|colgar|corta|termina|finaliza)(?: la)?(?: llamada)?", l)) != null) p = paso("colgar");
            // Buscar: donde se diga (Google, YouTube, TikTok, Spotify, Play Store, Maps); sin decirlo, en la app que esté abierta o en Google.
            // «busca … en Lurveta» no es de aquí: va a Nexa, que busca en el catálogo y lo cuenta.
            else if (l.matches("(?:busca|buscame|googlea|investiga) .*\\blurveta\\b.*")) return null;
            // «abre WhatsApp y busca a mamá»: en WhatsApp, buscar a alguien es abrir su chat (y no un estado con su nombre)
            else if (trasWa && (x = m("(?:busca|buscame)(?: a| al| el chat de| la conversacion (?:de|con))? (?:mi )?(.+)", l)) != null) { chatDe = orig(o, x, 1); p = ""; }
            else if ((x = m("(?:busca|buscame|googlea|investiga) (.+?)(?: (?:en|por)(?: la| el)? (" + SITIOS + "))?", l)) != null) p = paso("buscar", "texto", orig(o, x, 1), "donde", x.group(2));
            else if (m("(?:atras|vuelve|volver|regresa|vuelve atras|ve atras)", l) != null) p = paso("atras");
            else if (m("(?:abre |baja )?(?:las )?notificaciones", l) != null) p = paso("notificaciones");
            else if (m("(?:abre )?(?:las )?(?:apps )?recientes", l) != null) p = paso("recientes");
            else if ((x = m("(?:baja|bajar|sube|subir|desliza)(?: (?:hacia |para |a )?(?:la )?(abajo|arriba|izquierda|derecha))?", l)) != null) p = paso("deslizar", "direccion", x.group(1) != null ? x.group(1) : (l.startsWith("sub") ? "arriba" : "abajo"));
            else if ((x = m("espera(?: (\\d{1,2})(?: segundos?)?)?", l)) != null) p = paso("esperar", "ms", String.valueOf(Math.min(x.group(1) == null ? 2 : Integer.parseInt(x.group(1)), 10) * 1000));
            else if (m("(?:envia|enviar|envialo|enviarlo)", l) != null) p = paso("enviar");
            else if ((x = m("(?:abre|abrir|abreme|lanza|inicia) (?:la app |la aplicacion |el |la |los |las )?(.+)", l)) != null) { app = orig(o, x, 1); p = paso("abrir_app", "app", app); }
            else if ((x = m("(?:entra|entrar|ingresa|metete|ve|vete|ir)(?: a la| a el| al| a| en)? (?:app |aplicacion (?:de )?)?(.+)", l)) != null) { app = orig(o, x, 1); p = paso("abrir_app", "app", app); }
            else if ((x = m("(?:toca|tocar|pulsa|presiona|oprime) (?:en |sobre )?(?:el boton |la opcion |el |la )?(.+)", l)) != null) p = paso("tocar", "texto", orig(o, x, 1));
            else if ((x = m("(?:escribe|escribir|teclea) (.+)", l)) != null) p = paso("escribir", "texto", orig(o, x, 1));
            // «pon Soda Stereo», sin decir dónde: la app que esté abierta si es de música o video, o la de música del teléfono
            else if ((x = m("(?:pon|ponme|reproduce)(?: la cancion| el tema| a)? (.+)", l)) != null && !l.matches(".*\\b(?:modo|alarma|brillo|volumen|temporizador|celular|telefono|wifi|bluetooth|pantalla|silencio|linterna|datos)\\b.*")) p = paso("musica", "texto", orig(o, x, 1));
            else return null;
            if (p == null) return null;
            // El nombre de una app es corto: «abre ajustes y mira cuánto espacio usa WhatsApp» es una tarea que Nexa piensa
            if (app != null && (llano(app).matches(".*\\b(?:y|que|para|donde|cuando|cuanto|como)\\b.*") || llano(app).split(" ").length > 4)) return null;
            if (chatDe != null) {
                // «abre WhatsApp Business y entra al chat de mamá» es un solo paso: el chat se abre en esa app
                if (trasWa) {
                    if (chatApp == null) chatApp = llano(apps.get(apps.size() - 1));
                    pasos.remove(pasos.size() - 1); tipos.remove(tipos.size() - 1); apps.remove(apps.size() - 1);
                }
                p = paso("chat", "contacto", chatDe, "app", chatApp);
            }
            // «abre Spotify y pon música»: la música va a la app que se acaba de abrir
            if (p.equals("{\"tipo\":\"musica\"}") && !tipos.isEmpty() && tipos.get(tipos.size() - 1).equals("abrir_app")) p = paso("musica", "app", apps.get(apps.size() - 1));
            pasos.add(p);
            tipos.add(p.substring(9, p.indexOf('"', 9)));
            apps.add(app);
        }
        return pasos.isEmpty() ? null : "[" + String.join(",", pasos) + "]";
    }
}
