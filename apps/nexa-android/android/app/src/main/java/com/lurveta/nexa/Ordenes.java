package com.lurveta.nexa;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// Entiende las órdenes directas («abre WhatsApp, toca Buscar», «pon Soda Stereo en Spotify», «envíale a mamá por
// WhatsApp que ya voy», «busca recetas de arepas») y las convierte en pasos para ManosNexa, sin salir del teléfono.
// Lo que no es una orden directa devuelve null: eso lo piensa Nexa en el servidor.
// Java puro (sin clases de Android) para poder probarlo en cualquier máquina: pruebas/OrdenesPrueba.java.
final class Ordenes {
    private Ordenes() {}

    private static final String VERBOS = "abre|abrir|abreme|lanza|inicia|toca|tocar|pulsa|presiona|oprime|escribe|escribir|escribele|teclea|envia|enviar|envialo|enviarlo|enviale|manda|mandale|dile|avisale|baja|bajar|bajale|sube|subir|subele|desliza|atras|vuelve|volver|regresa|ve|inicio|recientes|notificaciones|espera|bloquea|bloquear|apaga|pon|ponme|reproduce|coloca|pausa|pausar|para|deten|siguiente|anterior|reanuda|continua|toma|haz|saca|busca|buscame|googlea|investiga|entra|entrar|ingresa|metete|muestra|muestrame|describe|describeme|lee|leeme|traduce|traduceme|llama|llamar|llamale|marca|marcale|cuelga|prende|prender|enciende|encender|activa|desactiva|conecta|desconecta|desbloquea|desbloquear|desbloqueame|despierta|silencia|quita|quitale|reinicia|ponlo|ponla|abrelo|elige|publica|programa|programame|avisame|despiertame";
    private static final String MUSICA = "spotify|youtube music|yt music|youtube|deezer|tidal|apple music|amazon music|soundcloud";
    private static final String SITIOS = "google maps|maps|mapas|youtube|you tube|tiktok|tik tok|spotify|play store|google play|tienda|tienda de apps|google|internet|web|chrome|navegador";

    // Sitios conocidos: si no hay app instalada con ese nombre, se abren en el navegador
    private static final String[][] WEBS = {
        { "lurveta", "https://lurveta.com" }, { "google", "https://www.google.com" }, { "youtube", "https://www.youtube.com" }, { "facebook", "https://www.facebook.com" },
        { "instagram", "https://www.instagram.com" }, { "tiktok", "https://www.tiktok.com" }, { "twitter", "https://x.com" }, { "x", "https://x.com" },
        { "whatsapp web", "https://web.whatsapp.com" }, { "gmail", "https://mail.google.com" }, { "wikipedia", "https://es.wikipedia.org" }, { "netflix", "https://www.netflix.com" },
        { "amazon", "https://www.amazon.com" }, { "mercado libre", "https://www.mercadolibre.com.co" }, { "mercadolibre", "https://www.mercadolibre.com.co" }, { "github", "https://github.com" },
        { "spotify", "https://open.spotify.com" }, { "telegram", "https://web.telegram.org" }, { "linkedin", "https://www.linkedin.com" }, { "reddit", "https://www.reddit.com" },
        { "twitch", "https://www.twitch.tv" }, { "pinterest", "https://www.pinterest.com" }, { "outlook", "https://outlook.live.com" }, { "google maps", "https://maps.google.com" },
        { "google drive", "https://drive.google.com" }, { "drive", "https://drive.google.com" }, { "traductor", "https://translate.google.com" }, { "google traductor", "https://translate.google.com" },
    };

    /** La dirección de un sitio dicho por su nombre («Lurveta», «la página de Wikipedia») o por su dominio («lurveta punto com»); null si no es un sitio. */
    static String sitio(String nombre) {
        String l = llano(nombre).replaceAll("^(?:la |el )?(?:pagina|sitio|web|pagina web|sitio web)(?: de| del)? ", "").replaceAll("^(?:www|https?)\\W+", "").replaceAll("\\s+punto\\s+", ".").replaceAll("\\s*\\.\\s*", ".").trim();
        if (l.matches("[a-z0-9-]+(?:\\.[a-z0-9-]+)*\\.(?:com|co|net|org|io|app|dev|tv|me|es|mx|ar|edu|gov|info|xyz|ai|gg)(?:\\.[a-z]{2})?(?:/[\\w./-]*)?")) return "https://" + l;
        for (String[] w : WEBS) if (w[0].equals(l)) return w[1];
        return null;
    }
    private static final String ELIGE = "(?:pon|ponme|reproduce|abre|abreme|toca|dale|dale play|entra|elige|escoge|selecciona|muestrame|mira|ve|quiero|quiero ver|quiero oir|dame)";
    private static final String ORDINAL = "(primer|primero|primera|1|uno|segundo|segunda|2|dos|tercer|tercero|tercera|3|tres|cuarto|cuarta|4|quinto|quinta|5)";
    private static final String COSA = "(?: (?:video|resultado|cancion|tema|app|aplicacion|juego|enlace|link|pagina|opcion|canal|album|lista|chat|contacto|correo|foto|imagen|noticia|articulo|producto))?";
    private static int ordinal(String o) { return o.startsWith("prim") || o.equals("1") || o.equals("uno") ? 1 : o.startsWith("seg") || o.equals("2") || o.equals("dos") ? 2 : o.startsWith("ter") || o.equals("3") || o.equals("tres") ? 3 : o.startsWith("cuar") || o.equals("4") ? 4 : 5; }
    private static final String SOLO = "(?:(?:solo|solamente|nada mas|unicamente|simplemente) )?", SOLO2 = "(?: solo| solamente| nada mas| unicamente)?", NADA_MAS = "(?: (?:nada mas|solamente|y ya|y nada mas|solo eso|no mas))?";
    private static final String CAPACES = "(?:y )?(?:tu )?(?:(?:que|cuales)(?: cosas| mas| otras cosas| mas cosas)? (?:puedes|sabes|podes|podrias) hacer(?: tu| aqui| ahora| por mi| en (?:mi|el|este) (?:celular|telefono))?"
        + "|en que (?:me )?(?:puedes|podrias|podes) ayudar(?:me)?|que (?:funciones|ordenes|comandos|capacidades|habilidades) (?:tienes|entiendes|aceptas|sabes)"
        + "|(?:cuales son|dime|muestrame|cuentame)(?: todas)? (?:tus|las) (?:funciones|capacidades|ordenes|habilidades|comandos)(?: que (?:tienes|entiendes))?"
        + "|(?:dime|cuentame|muestrame)(?: todo)? (?:lo que|que) (?:puedes|sabes) hacer|para que sirves|como te uso|que te puedo (?:pedir|decir|ordenar)|que haces)";
    private static final String WA = "whatsapp business|whatsapp|wasap|guasap";
    private static final Pattern CORTE = Pattern.compile("(?:(?:\\s*[,;]\\s*|\\.\\s+)(?:(?:y\\s+)?(?:luego|despues)\\s+|y\\s+)?|\\s+(?:y\\s+luego|y\\s+despues|luego|despues|y)\\s+)(?=(?:" + VERBOS + ")\\b)");

    static String llano(String t) {
        return Normalizer.normalize(Normalizer.normalize(t == null ? "" : t, Normalizer.Form.NFC), Normalizer.Form.NFD).replaceAll("\\p{M}+", "").toLowerCase();
    }

    private static final String DET = "(?:(?:este|ese|el|mi|un|aquel) )?";
    private static final String FALSO = "falso|falsa|verdadero|autentico|original|bueno|real|legal|de verdad|legitimo|chimbo";
    // Cosas con letras que se leen con la cámara (no «mensaje», «aviso» ni «letrero»: esos suelen estar en la pantalla)
    private static final String PAPEL = "papel|papelito|hoja|carta|recibo|factura|documento|empaque|caja|cajita|etiqueta|frasco|medicamento|medicina|remedio|sobre|libro|pagina|menu|carta del restaurante|tarjeta|volante|formula|receta|tiquete|boleta|periodico|revista|cartel|envase|lata|botella";

    static final String MIRA = "(?:mira|mirame|mire|miren|observa)";
    static final String FISICO = "monedas?|pastillas?|medicinas?|medicamentos?|remedios?|frascos?|cajas?|plantas?|matas?|comida|ropa|camisas?|zapatos?"
        + "|objetos?|cosas?|etiquetas?|botellas?|productos?|tarros?|latas?|llaves?|animal(?:es)?|bichos?|insectos?|juguetes?|frutas?|hojas?|papeles?";
    static final String DE_PANTALLA = "pantalla|chat|conversacion|pagina|app|aplicacion|publicacion|perfil";

    /** Pedidos de mirar dichos con «mira», un objeto en la mano o una vuelta tras la cámara (punto 44). l: la frase llana entera. */
    static String mirada(String l, String o) {
        if (l.matches(".*\\b(?:envia\\w*|enviale|escribe\\w*|dile|manda\\w*|busca\\w*|google|youtube|whatsapp|llama\\w*|recuerda\\w*|abre|abreme|pon|ponme)\\b.*")) return null;
        // La pantalla, dicha con «mira»: «mira mi pantalla», «mira este chat», «mira lo que hay en la pantalla»
        if (l.matches(MIRA + " .*") && l.matches(".*\\b(?:" + DE_PANTALLA + ")\\b.*")) return paso("pantalla", "modo", "describir");
        // «Mira si este billete es falso»: nunca se dice si es auténtico
        if (l.matches(".*\\bbilletes?\\b.*") && l.matches(".*\\b(?:" + FALSO + ")\\b.*"))
            return paso("decir", "texto", "No puedo saber si un billete es auténtico: solo leo de cuánto es. Si quieres, pregúntame «¿de cuánto es este billete?».");
        // «¿Qué es esto?» o «mira» sin más: si la cámara está delante o se acaba de usar, la cámara; si no, se pregunta
        if (l.matches(MIRA + "|(?:y )?(?:que es|que sera) (?:esto|eso)|(?:y )?(?:esto|eso) que es|que es esta cosa")) return paso("mirar", "modo", "duda");
        // Otra vez lo mismo: solo es la cámara si lo último fue la cámara (eso lo decide quien la hace, no esta regla)
        if (l.matches("(?:" + MIRA + " )?(?:otra vez|de nuevo|nuevamente)|" + MIRA + " (?:este|esta|ese|esa) otr[oa]"
            + "|y (?:este|esta|esto|ese|esa|eso|aqui|aca|ahora)(?: otr[oa])?(?: que (?:es|sera|ves|hay)| cual es| de cuanto es)?|y (?:que tal|que me dices de) (?:este|esta|esto)(?: otr[oa])?"))
            return paso("mirar", "modo", "otra");
        // Algo que tiene a la mano: la cámara, con la pregunta tal cual
        if (l.matches(MIRA + "(?: bien)? (?:esto|eso|aqui|aca|lo que (?:tengo|te muestro|traigo)(?: aqui| en la mano)?|esto que (?:tengo|te muestro|traigo)(?: aqui| en la mano)?"
                + "|(?:que|lo que) es (?:esto|eso)|que (?:tengo|traigo) (?:aqui|en la mano)|que hay aqui)(?: .*)?")
            || l.matches(MIRA + "(?: bien)? (?:este|esta|estos|estas|ese|esa|esos|esas|mi|mis|la|el|las|los) (?:" + FISICO + ")(?: .*)?")
            || l.matches("(?:dime )?(?:que|cual|de que) (?:" + FISICO + ") (?:es|son|sera|seran) (?:esta|este|estas|estos|esa|ese|esas|esos)(?: .*)?")
            || l.matches("(?:dime )?(?:que|cual) (?:es|son) (?:esta|este|estas|estos|esa|ese|esas|esos) (?:" + FISICO + ")(?: .*)?")
            || l.matches("(?:dime )?(?:cuanto|cuanta plata|cuanto dinero|de cuanto) (?:suman|son|valen|vale|es|hay en|tengo en) (?:estas |estos |esas |esos |las |mis )?monedas?(?: .*)?"))
            return paso("camara", "modo", "frente", "pregunta", o);
        return null;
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

    // «por WhatsApp Business» → "business"; «por WhatsApp» → "whatsapp"; sin nombrarla → null (los dos)
    private static String appDeMensajes(String dicha) {
        return dicha == null ? null : dicha.contains("business") ? "business" : "whatsapp";
    }

    // «reproduce el audio», «…de mamita», y (0.6, su reporte del 23 de diciembre) «reproduzca el audio en el chat»: el del
    // chat que está a la vista. Antes esa frase se iba a poner música y Nexa decía que lo había hecho.
    private static final String AUDIO_QUE = "(?:reproduce|reproduceme|reproducir|reproduzca|reproduzcas|reprodusca|pon|ponme|ponlo|ponga|dale play a|dale play al|play a|play al|play|escuchar|quiero (?:escuchar|oir)|dejame (?:escuchar|oir)|oir|oye|escucha|escuche|escuchemos|abre|(?:dime )?que dice)(?: (?:el|ese|este|su|el ultimo|ese ultimo|este ultimo|mi ultimo|los|todos los|sus|los ultimos|esos|estos|la|una|esa|esta|la ultima|las|esas|un))? ?(?:audios?|mensajes? de voz|notas? de voz)";
    /** «pon los audios de mamita»: todos los que hay seguidos, en orden (WhatsApp sigue solo con el siguiente). */
    private static String todosLosAudios(String p, String l) {
        return p != null && l.matches(".*\\b(?:audios|mensajes de voz|notas de voz)\\b.*") ? p.substring(0, p.length() - 1) + ",\"todos\":\"si\"}" : p;
    }
    private static final String TOMA = "(?:toma|tomar|tomame|tomale|tomanos|saca|sacar|sacame|sacale|sacanos|haz|hazme|hazle|haznos|tira|tirame|echa|echame|dispara)";
    private static final String CUENTA = "(?: (?:con (?:el )?temporizador|en (\\d{1,2}|tres|cinco|diez) segundos|con temporizador de (\\d{1,2}|tres|cinco|diez)(?: segundos)?))?";
    /** «toma una foto», «una selfie en 5 segundos», «cambia a la cámara de adelante» → un paso «foto». */
    private static String fotoDicha(String l) {
        Matcher x;
        if ((x = m("(?:" + TOMA + " )?(?:una |otra |la |me una |nos una )?(?:selfie|selfi|autofoto|autorretrato)" + CUENTA, l)) != null
            || (x = m(TOMA + " (?:una |otra |la )?(?:foto|fotico|fotito|fotografia) (?:con la (?:camara )?(?:de adelante|frontal|delantera)|a mi|de mi cara|a nosotros)" + CUENTA, l)) != null)
            return paso("foto", "lado", "frente", "espera", segundos(l, x));
        if ((x = m(TOMA + " (?:una |otra |la |me una |nos una )?(?:foto|fotico|fotito|fotografia)(?: (?:a|de) (?:esto|eso|aqui|esta cosa|lo que hay))?" + CUENTA, l)) != null
            || (x = m("(?:una |otra )?(?:foto|fotico)" + CUENTA, l)) != null)
            return paso("foto", "espera", segundos(l, x));
        if (m("(?:cambia|cambiate|cambie|pasa|pasate|gira|voltea|pon|ponme|usa)(?:le)? (?:a |de |la )?(?:la )?(?:camara )?(?:de |a la de )?(?:adelante|frontal|delantera|atras|trasera|principal|selfie)|(?:cambia|gira|voltea)(?:le)? (?:la|de) camara", l) != null)
            return paso("foto", "modo", "girar");
        return null;
    }

    private static String segundos(String l, Matcher x) {
        String n = x.group(x.groupCount() - 1) != null ? x.group(x.groupCount() - 1) : x.group(x.groupCount());
        if (n == null) return l.contains("temporizador") ? "5" : null;
        return n.equals("tres") ? "3" : n.equals("cinco") ? "5" : n.equals("diez") ? "10" : n;
    }

    // ── 0.6.5 (punto 45): leer una parte de la pantalla, en cualquier app ────────────────────────────────────────────
    /** «lee lo de arriba», «léeme el título», «lee el segundo párrafo», «cuál es esa letra», «lee desde donde dice…», «lee todo». */
    static String pantallaParte(String l, String o) {
        if (!l.matches("^(?:lee|leeme|leer|leemelo|leelo|leela|dime|di|que dice|que es|cual es|cuales son|que letra|deletrea|deletreame|cuanto (?:cuesta|vale|sale)|y )\\b.*")) return null;
        if (l.matches(".*\\b(?:cancion|canciones|musica|tema que suena)\\b.*")) return null;
        // «¿Qué dice el mensaje de arriba?» es una pregunta sobre la pantalla, no una parte
        if (l.matches("^(?:que dice|que es|que significa) (?:el|la|este|esta|ese|esa) (?:mensaje|notificacion|aviso|letrero|correo|ventana|error)\\b.*")) return null;
        // El precio solo si es el de la pantalla: «dime el precio del dólar» es una pregunta para Nexa
        if (l.matches(".*\\bprecios?\\b.*") && !l.matches(".*\\bprecios?(?: (?:de esto|de eso|aqui|ahi|que sale|que dice|en la pantalla|que hay))?$")) return null;
        if (l.matches("^cuanto (?:cuesta|vale|sale)\\b.*") && !l.matches("^cuanto (?:cuesta|vale|sale)(?: (?:esto|eso|aqui|ahi))?$")) return null;
        String[] d = LeerPantalla.parteDicha(l);
        if (d == null) return null;
        // «Léeme lo de mamá» son los mensajes de mamá (como en la 0.6); «lo que dice Nati» se busca en la pantalla
        if ("de".equals(d[0]) && l.matches("^(?:lee|leeme|dime) lo de .*")) return null;
        String texto = d[2] == null ? null : nombreDe(o, d[2]);
        return paso("pantalla", "modo", "leer", "parte", d[0], "n", "0".equals(d[1]) ? null : d[1], "texto", texto);
    }

    // ── 0.6.4: audios y mensajes de WhatsApp y WhatsApp Business, como habla la gente ─────────────────────────────────
    // Su captura del 24 de diciembre: «reproduce el audio que ella envió» terminó buscando en YouTube, porque las reglas de
    // audios esperaban un nombre después del verbo y la frase cayó en «reproduce…», que es la de música.
    static final String PRON = "(?:ella|el|ese|esa|este|esta|esa persona|esta persona|aquel|aquella)";
    private static final String ENVIO = "(?:envio|envia|enviaba|envie|mando|manda|mandaba|mandaron|enviaron|dejo|grabo|paso|dijo|dice|decia|puso|escribio|escribe|respondio|contesto|reenvio)";
    private static final String YO_ENVIO = "(?:mande|envie|grabe|escribi|deje|puse|respondi|conteste|reenvie)";
    private static final String APP_MSJ = "(?: (?:en|por|al|de|del|desde)(?: el)? (whatsapp business|wasap business|guasap business|whatsapp|wasap|guasap|business))?";
    private static final String NOMBRE_AUDIO = "(?:audios?|notas? de voz|mensajes? de voz|audiomensajes?|vocales?)";
    private static final String DIA = "ayer|hoy|anoche|antier|anteayer|antes de ayer|esta manana|esta tarde|esta noche";
    private static final String SEMANA = "lunes|martes|miercoles|jueves|viernes|sabado|domingo";

    /** ¿La frase habla de un mensaje, un audio o un chat, o de algo que alguien mandó, dijo o escribió? */
    static boolean hablaDeMensajes(String l) {
        return l.matches(".*\\b(?:" + NOMBRE_AUDIO.substring(3, NOMBRE_AUDIO.length() - 1) + "|mensajes?|chats?)\\b.*")
            || l.matches(".*\\bque (?:me |te |le |nos )?(?:" + PRON + " )?(?:me |te |le |nos )?(?:envio|mando|mandaron|enviaron|dijo|escribio|puso|grabo|respondio|contesto|dejo|reenvio)\\b.*")
            || l.matches(".*\\blo que (?:me |nos )?(?:dijo|escribio|mando|envio|puso|grabo|contesto|respondio)\\b.*");
    }

    /** ¿Pide de verdad música o un video (canción, tema, YouTube…)? Entonces «audio» puede ser el de una canción. */
    static boolean pideMedio(String l) {
        if (l.matches(".*\\bque (?:me |nos )?(?:" + PRON + " )?(?:me |nos )?(?:envio|mando|mandaron|enviaron|paso|reenvio)\\b.*") || l.matches(".*\\b(?:de|del|por|en) (?:el )?(?:whatsapp|wasap|business)\\b.*")) return false;
        return l.matches(".*\\b(?:cancion|canciones|cancioncita|tema|temas|musica|musiquita|video|videos|playlist|lista de reproduccion|album|disco|rola|rolas|cantante|banda|radio|podcast|pelicula|serie|karaoke|" + MUSICA + "|tiktok|tik tok)\\b.*");
    }

    private static String nombreDe(String o, String llano) {
        if (llano == null) return null;
        String t = llano.trim();
        if (t.isEmpty()) return null;
        int k = llano(o).indexOf(t);
        return limpio(k >= 0 ? o.substring(k, k + t.length()) : t);
    }

    /**
     * «reproduce el audio que ella envió», «pon los audios de mamita», «lee en voz alta el mensaje», «léeme el penúltimo
     * mensaje de Nati», «el audio de ayer de mamita en Business», «ponme lo que me dijo», «lee el mensaje que habla del almuerzo».
     * Devuelve un paso «mensajes» o null. Los detalles (cuál, de qué día, sobre qué, si es suyo) se sacan primero.
     */
    static String mensajeDicho(String l0, String o) {
        String l = " " + l0 + " ", cual = null, orden = null, dia = null, sobre = null;
        boolean mio = false;
        Matcher x;
        // «…que habla del almuerzo», «…donde dice que viene»: al final de la frase y después del mensaje
        if ((x = Pattern.compile("^(.*\\b(?:mensajes?|" + NOMBRE_AUDIO.substring(3, NOMBRE_AUDIO.length() - 1) + "|chat|whatsapp|lo)\\b.*?) (?:que|donde|en (?:el|la) que|en que|el que|la que) (?:me )?(?:habla|hablaba|hablan|dice|decia|dicen|menciona|mencionaba|pregunta|preguntaba|cuenta|contaba|pide|pedia)(?: (?:de|del|sobre|acerca de|acerca del|por|que|lo de|lo del))? (.{2,}?) $").matcher(l)).matches()) {
            sobre = x.group(2).trim(); l = x.group(1) + " ";
            if (sobre.matches("(?:el |este |ese )?(?:chat|mensaje|audio)|la pantalla|aqui|ahi|alli")) { sobre = null; l = " " + l0 + " "; }
        }
        // El día: «de ayer», «de hoy», «del lunes» (un día de la semana solo con «del», porque Domingo también es un nombre)
        if ((x = Pattern.compile("^(.*?) (?:de |del |que (?:me )?(?:mando|envio|dejo) )?(" + DIA + ")( .*)?$").matcher(l)).matches()) { dia = x.group(2).replace("antes de ayer", "antier").replace("anteayer", "antier"); l = x.group(1) + (x.group(3) == null ? " " : x.group(3)); }
        else if ((x = Pattern.compile("^(.*?) (?:del|de el|el) (" + SEMANA + ")(?: pasado)?( .*)?$").matcher(l)).matches()) { dia = x.group(2); l = x.group(1) + (x.group(3) == null ? " " : x.group(3)); }
        // Cuál: «el penúltimo», «el anterior», «el segundo audio»
        if ((x = Pattern.compile("^(.*?) (el |la )?(penultimo|penultima|antepenultimo|antepenultima|anterior|de antes)( .*)$").matcher(l)).matches()) {
            cual = x.group(3).startsWith("antepenult") ? "3" : "2"; l = x.group(1) + (x.group(2) != null ? " el" : "") + x.group(4);
        } else if ((x = Pattern.compile("^(.*?) (el |la )?(primer|primero|primera|segundo|segunda|tercer|tercero|tercera|cuarto|cuarta|quinto|quinta)( (?:" + NOMBRE_AUDIO.substring(3, NOMBRE_AUDIO.length() - 1) + "|mensajes?|whatsapps?) .*| )$").matcher(l)).matches()) {
            String n = x.group(3);
            orden = n.startsWith("prim") ? "1" : n.startsWith("seg") ? "2" : n.startsWith("ter") ? "3" : n.startsWith("cua") ? "4" : "5";
            l = x.group(1) + (x.group(2) != null ? " el" : "") + x.group(4);
        }
        // Suyo: «mi audio», «el audio que le mandé a mamita»
        String para = null;
        if ((x = Pattern.compile("^(.*?) que (?:yo )?(?:le |les |te )?" + YO_ENVIO + "(?: (?:a|al|para) (?:mi )?(.+?))?(" + APP_MSJ + ")? $").matcher(l)).matches()) { mio = true; para = x.group(2); l = x.group(1) + (x.group(3) == null ? "" : x.group(3)) + " "; }
        else if (l.matches(".* (?:mi|mis) " + NOMBRE_AUDIO + " .*")) { mio = true; l = l.replaceAll(" (?:mi|mis) (" + NOMBRE_AUDIO + ") ", " el $1 "); }
        l = l.replaceAll("\\s+", " ").trim();
        String p = mensajeSolo(l, o);
        if (p == null && (cual != null || dia != null) && l.matches("(?:lee|leeme|leemelo)(?: el| la| lo)?")) p = paso("mensajes", "modo", "leer");
        if (p == null) return null;
        if (para != null && !p.contains("\"de\"")) p = p.substring(0, p.length() - 1) + ",\"de\":" + js(nombreDe(o, para)) + "}";
        StringBuilder extra = new StringBuilder();
        if (cual != null) extra.append(",\"cual\":").append(js(cual));
        if (orden != null) extra.append(",\"orden\":").append(js(orden));
        if (dia != null) extra.append(",\"dia\":").append(js(dia));
        if (sobre != null) extra.append(",\"sobre\":").append(js(nombreDe(o, sobre)));
        if (mio) extra.append(",\"mio\":\"si\"");
        return extra.length() == 0 ? p : p.substring(0, p.length() - 1) + extra + "}";
    }

    // Lo que queda sin los detalles: el verbo, qué (audio o mensaje), de quién y en qué app
    private static String mensajeSolo(String l, String o) {
        Matcher x;
        String cola = "(?: (?:de|del) (?:mi |la |el )?(.+?))?(?: (?:que )?(?:me |nos )?(?:" + PRON + " )?(?:me |nos )?" + ENVIO + "(?: (?:mi )?(.+?))?)?"
            + "(?: que (?:me )?(?:acaba de llegar|acaban de llegar|llego|llegaron|entro|tengo|hay))?" + APP_MSJ;
        // Audio: «reproduce el audio de mamita», «pon el audio que me mandó Nati en Business», «el audio que ella envió»
        if ((x = m(AUDIO_QUE + cola, l)) != null
            || (x = m("(?:el |los |ese |este |esos |estos |el ultimo |los ultimos |la |una |unas |las |esa |esta )?" + NOMBRE_AUDIO + cola, l)) != null)
            return armar("audio", l, o, x.group(1), x.group(2), x.group(3));
        // Leer: «lee el mensaje», «léeme los mensajes de Nati en Business», «qué dice el mensaje», «léeme lo que me escribió ella»
        String leer = "(?:(?:lee|leeme) lo que dice|lee|leeme|leer|leelo|leemelo|leemelos|leas|lees|dime|dimelo|cuentame|repite|repiteme|que dice|dime que dice|quiero (?:oir|escuchar|saber)(?: que dice)?)";
        if ((x = m(leer + "(?: (?:el|los|ese|este|esos|su|sus|mis|el ultimo|los ultimos|lo ultimo|los nuevos|el nuevo|todos los))? (?:mensajes?|whatsapps?|wasaps?|chat|conversacion)" + cola, l)) != null
            && (x.group(1) == null || !x.group(1).matches("(?:arriba|abajo|aqui|ahi|alli|aca|.*\\bpantalla\\b.*)")))
            return armar("leer", l, o, x.group(1), x.group(2), x.group(3));
        // «ponme lo que me dijo», «lee lo que me escribió mamita», «qué me mandó ella»: si lo último es un audio, suena
        String dijo = "(?:envio|enviaba|mando|mandaba|mandaron|enviaron|dejo|grabo|dijo|decia|puso|escribio|respondio|contesto|reenvio)";
        if ((x = m("(?:pon|ponme|reproduce|reproduceme|reproduzca|reprodusca|lee|leeme|dime|repite|repiteme|que)(?: lo ultimo| el ultimo| lo)? (?:que )?(?:me |nos )?(?:" + PRON + " )?(?:me |nos )?" + dijo + "(?: (?:mi )?(.+?))?" + APP_MSJ, l)) != null
            && (l.startsWith("pon") || l.startsWith("repro") || l.contains(" lo que ") || l.matches("^que (?:me |nos )?(?:" + PRON + " )?(?:me |nos )?" + dijo + "\\b.*"))
            && (x.group(1) == null || !x.group(1).matches("(?:aqui|ahi|alli|aca|.*\\bpantalla\\b.*|en .*|el letrero.*|el papel.*)")))
        {
            String r = armar(l.startsWith("pon") || l.startsWith("repro") ? "oir" : "leer", l, o, null, x.group(1), x.group(2));
            // «ponme lo que me dijo», sin nombre: es alguien de quien ya se habló
            return r.startsWith("{\"tipo\":\"mensajes\"") && !r.contains("\"de\"") && !r.contains("\"quien\"") && !r.contains("\"aqui\"") ? r.substring(0, r.length() - 1) + ",\"quien\":\"pronombre\"}" : r;
        }
        // «pon la canción que me mandó Nati»: en el chat es un audio. Un video o una foto de WhatsApp todavía no se reproducen
        if ((x = m("(?:pon|ponme|reproduce|reproduceme|abre|abreme|muestrame|ensename|quiero ver|dejame ver) (?:la|el|esa|ese) (cancion|video|foto|imagen|fotico|videito) que (?:me |nos )?(?:" + PRON + " )?(?:me |nos )?" + ENVIO + "(?: (?:mi )?(.+?))?" + APP_MSJ, l)) != null)
            return x.group(1).startsWith("cancion") ? armar("audio", l, o, null, x.group(2), x.group(3))
                : paso("mensajes", "modo", "otro", "que", x.group(1).startsWith("vid") ? "video" : "foto", "de", nombreDe(o, x.group(2)), "app", x.group(3) == null ? null : x.group(3).contains("business") ? "whatsapp business" : "whatsapp");
        return null;
    }

    private static String armar(String modo, String l, String o, String de1, String de2, String app) {
        String de = de1 != null ? de1 : de2;
        boolean pron = false, aqui = false;
        if (de != null && de.matches("(?:el )?(?:whatsapp business|wasap business|guasap business|whatsapp|wasap|guasap|business)")) { if (app == null) app = de; de = null; }
        if (de != null) {
            de = de.replaceAll("^(?:mi|la|el) ", "").trim();
            if (de.matches(PRON + "|(?:el|la) (?:ultimo|ultima)|alguien|quien sea")) { pron = !de.matches("alguien|quien sea|(?:el|la) (?:ultimo|ultima)"); de = null; }
            else if (de.matches("(?:aqui|aca|este chat|ese chat|el chat|chat|la pantalla|este|esta)")) { aqui = true; de = null; }
            // «pon el audio de la canción…»: es una canción, no un chat
            else if (de.matches("(?:la |una |esa |esta )?(?:cancion|tema|rola|musica|pista)\\b.*")) return paso("musica", "texto", nombreDe(o, de.replaceAll("^(?:la |una |esa |esta )?(?:cancion|tema|rola|musica|pista) ?(?:de |del )?", "")));
        }
        if (de == null && l.matches(".*\\b(?:" + PRON.substring(3, PRON.length() - 1) + ")\\b.*") && l.matches(".*\\bque (?:me |nos )?(?:" + PRON.substring(3, PRON.length() - 1) + ") .*")) pron = true;
        if (l.matches(".*\\b(?:en|de|del) (?:este|ese|el) chat\\b.*|.*\\b(?:aqui|aca)\\b.*")) aqui = true;
        boolean oir = "oir".equals(modo);
        if (de == null && !pron && "audio".equals(modo) && l.matches(".*\\bque (?:me |nos )?(?:mandaron|enviaron|llego|acaba de llegar|acaban de llegar|llegaron)\\b.*")) aqui = true;
        String ap = app == null ? null : "audio".equals(modo) ? (app.contains("business") ? "whatsapp business" : "whatsapp") : appDeMensajes(app);
        return paso("mensajes", "modo", oir ? "leer" : modo, "de", de == null ? null : nombreDe(o, de), "app", ap,
            "aqui", aqui ? "si" : null, "quien", pron ? "pronombre" : null, "oir", oir ? "si" : null,
            "todos", "audio".equals(modo) && l.matches(".*\\b(?:audios|notas de voz|mensajes de voz|audiomensajes|vocales)\\b.*") ? "si" : null);
    }

    private static String audioDeChat(String l, String o) {
        Matcher x;
        if (m(AUDIO_QUE, l) != null) return paso("mensajes", "modo", "audio");
        if ((x = m(AUDIO_QUE + " (?:(?:en|de|del)(?: el| este| ese)? chat|(?:de )?(?:aqui|aca)|que (?:me )?(?:mandaron|enviaron|llego|acaba de llegar)|otra vez|de nuevo)(?: (?:de|con) (?:mi )?(.+))?", l)) != null)
            return paso("mensajes", "modo", "audio", "de", x.group(1) == null ? null : orig(o, x, 1), "aqui", "si");
        // «el audio que envió mamita en WhatsApp Business»: la app no es parte del nombre (punto 9)
        if ((x = m(AUDIO_QUE + " (?:de|del|que (?:me )?(?:mando|envio)) (?:mi )?(.+?)(?: (?:en|por|al|de|del)(?: el)? (whatsapp business|wasap business|guasap business|whatsapp|wasap|guasap|business))?", l)) != null)
            return paso("mensajes", "modo", "audio", "de", orig(o, x, 1), "app", x.group(2) == null ? null : x.group(2).contains("business") ? "whatsapp business" : "whatsapp");
        return null;
    }

    static String paso(String tipo, String... pares) {
        StringBuilder b = new StringBuilder("{\"tipo\":").append(js(tipo));
        for (int i = 0; i + 1 < pares.length; i += 2) {
            if (pares[i + 1] == null) continue;
            b.append(",\"").append(pares[i]).append("\":");
            if (pares[i].equals("ms") || pares[i].equals("n")) b.append(pares[i + 1]); else b.append(js(pares[i + 1]));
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
        + "(?: (?:tengo|tiene|queda|me queda|le queda|hay|tiene el celular|del celular|del telefono|de mi celular|de mi telefono|actual|restante|ahora|ahi|todavia|al celular|al telefono))*";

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

    // ── Alarmas y avisos por tiempo, dichos de cualquier manera ─────────────────
    // «programa una alarma a las 6 am», «la alarma pa las 5 y media», «despiértame a las seis», «avísame cuando pase
    // una hora», «avísame en media hora», «temporizador de 10 minutos». Con un texto detrás («recuérdame en una hora
    // que…») ya no es un aviso por tiempo: eso es un recordatorio y no sale de aquí.
    static final String N = "(?:\\d{1,3}|un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieciseis|diecisiete|dieciocho|diecinueve|veinte|veinti[a-z]+"
        + "|(?:treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa)(?: y (?:un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve))?)";
    private static final String UNIDAD = "(segundos?|segunditos?|segs?|minutos?|minuticos?|minutitos?|mins?|horas?|horitas?|hrs?|h)";

    /** «veinte», «treinta y cinco», «una», «45» → el número; -1 si no es uno. */
    static int numero(String t) {
        t = t == null ? "" : t.trim();
        if (t.matches("\\d{1,4}")) return Integer.parseInt(t);
        if (t.equals("una") || t.equals("uno")) return 1;
        String[] u = { "cero", "un", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince", "dieciseis", "diecisiete", "dieciocho", "diecinueve", "veinte" };
        for (int i = 0; i < u.length; i++) if (u[i].equals(t)) return i;
        if (t.startsWith("veinti")) { int n = numero(t.substring(6)); return n >= 1 && n <= 9 ? 20 + n : -1; }
        String[] d = { "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa" };
        for (int i = 0; i < d.length; i++) {
            if (!t.startsWith(d[i])) continue;
            String r = t.substring(d[i].length()).trim();
            if (r.isEmpty()) return 30 + 10 * i;
            if (r.startsWith("y ")) { int n = numero(r.substring(2)); return n >= 1 && n <= 9 ? 30 + 10 * i + n : -1; }
        }
        return -1;
    }

    /** «una hora», «media hora», «hora y media», «2 horas y 15 minutos», «veinte minutos» → segundos; -1 si no es una duración. */
    static int duracion(String t) {
        t = (t == null ? "" : t.trim()).replaceAll("^(?:unos|unas|como|mas o menos|aproximadamente|aprox|ya) ", "").replaceAll(" (?:mas|exactos?|exactas?|de reloj)$", "");
        if (t.matches("(?:una? )?media hor(?:a|ita)")) return 1800;
        if (t.matches("(?:un )?cuarto de hora")) return 900;
        if (t.matches("tres cuartos de hora")) return 2700;
        Matcher x = Pattern.compile("(?:(" + N + ") )?" + UNIDAD + "(?: (?:(?:y|con) )?(?:(media|medio|cuarto)|(" + N + ") " + UNIDAD + "))?").matcher(t);
        if (!x.matches()) return -1;
        boolean solo = x.group(1) == null;
        if (solo && x.group(3) == null && !x.group(2).matches("hora|minuto")) return -1;      // «en minutos» no dice cuántos
        int n1 = solo ? 1 : numero(x.group(1)), m1 = vale(x.group(2));
        if (n1 < 0) return -1;
        long s = (long) n1 * m1;
        if (x.group(3) != null) s += x.group(3).startsWith("med") ? m1 / 2 : m1 / 4;
        if (x.group(4) != null) { int n2 = numero(x.group(4)); if (n2 < 0) return -1; s += (long) n2 * vale(x.group(5)); }
        return s < 1 || s > 86400 ? -1 : (int) s;
    }

    private static int vale(String unidad) { return unidad.startsWith("s") ? 1 : unidad.startsWith("m") ? 60 : 3600; }

    /** Una alarma a una hora del reloj. «duda» = no se dijo si es de la mañana o de la tarde: se pone la que llegue primero. */
    static String alarmaDicha(String l) {
        Matcher x = m("(?:(?:(?:pon|ponme|pone|programa|programame|crea|creame|configura|configurame|coloca|colocame|activa|activame|quiero|necesito|dame|hazme)(?: una?| la| mi| otra)? )?alarma|(?<levanta>despiertame|me despiertas|levantame|me levantas|despiertenme))"
            + "(?: (?:para|pa|a|de|como|tipo)){0,2}(?<dia1> manana| hoy)?(?: (?:para|pa|a|como a|tipo))?(?: las?| el)? "
            + "(?<hora>" + N + "|mediodia|medianoche)(?:(?::| y | con | )(?<min>" + N + "|media|cuarto)| menos (?<menos>" + N + "|cuarto))?(?: en punto)?"
            + "(?: (?:de la |de el |del |en la |por la |a la )?(?<parte>manana|tarde|noche|madrugada|mediodia|dia|am|pm|a m|p m|a\\.m\\.?|p\\.m\\.?))?(?<dia2> (?:de )?manana| hoy)?", l);
        if (x == null) return null;
        String hora = x.group("hora"), parte = x.group("parte") == null ? "" : x.group("parte");
        int h = hora.equals("mediodia") ? 12 : hora.equals("medianoche") ? 0 : numero(hora), min = 0;
        if (x.group("min") != null) min = x.group("min").equals("media") ? 30 : x.group("min").equals("cuarto") ? 15 : numero(x.group("min"));
        if (x.group("menos") != null) { int menos = x.group("menos").equals("cuarto") ? 15 : numero(x.group("menos")); if (menos < 1 || menos > 59) return null; min = 60 - menos; h -= 1; }
        if (h < 0 || h > 23 || min < 0 || min > 59) return paso("decir", "texto", "No entendí esa hora para la alarma");
        boolean tarde = parte.startsWith("tarde") || parte.startsWith("noche") || parte.startsWith("p"), manana = parte.startsWith("man") || parte.startsWith("mad") || parte.startsWith("a");
        boolean reloj12 = !hora.startsWith("medi") && h >= 1 && h <= 12;
        if (parte.startsWith("noche") && h == 12) h = 0;
        else if (tarde && h < 12) h += 12;
        if (manana && h == 12) h = 0;
        // «para mañana»: el reloj del teléfono solo sabe «la próxima vez que sea esa hora»; la app avisa si eso cae hoy
        boolean otroDia = (x.group("dia1") != null && x.group("dia1").contains("manana")) || (x.group("dia2") != null && x.group("dia2").contains("manana"));
        List<String> d = new ArrayList<>(Arrays.asList("hora", String.valueOf(h), "minuto", String.valueOf(min)));
        // Sin «de la mañana» ni «de la tarde»: quien pide que lo despierten, o habla de mañana, dice la hora de la mañana; si no, decide el reloj
        if (parte.isEmpty() && reloj12 && x.group("levanta") == null && !otroDia) { d.add("duda"); d.add("1"); }
        if (otroDia) { d.add("manana"); d.add("1"); }
        return paso("alarma", d.toArray(new String[0]));
    }

    /** Una hora de reloj de 12 dicha sin «de la mañana» ni «de la tarde»: la próxima vez que el reloj la marque. `ahora` en minutos del día. */
    static int horaProxima(int h, int mi, int ahora) {
        if (h < 1 || h > 12) return h;
        int am = (h % 12) * 60 + mi;
        return ahora >= am && ahora < am + 720 ? h % 12 + 12 : h % 12;
    }

    /** «las 3:00 de la tarde», «la 1:05 de la madrugada», «las 12:00 del mediodía». */
    static String horaDicha(int h, int mi) {
        int h12 = h % 12 == 0 ? 12 : h % 12;
        String parte = h == 12 ? (mi == 0 ? "del mediodía" : "de la tarde") : h == 0 ? "de la noche" : h < 6 ? "de la madrugada" : h < 12 ? "de la mañana" : h < 19 ? "de la tarde" : "de la noche";
        return (h12 == 1 ? "la 1" : "las " + h12) + ":" + (mi < 10 ? "0" : "") + mi + " " + parte;
    }

    /** «10 minutos», «1 hora», «1 hora y 30 minutos», «45 segundos»: para decirlo, sin abreviar. */
    static String duracionDicha(int seg) {
        int h = seg / 3600, m = seg % 3600 / 60, s = seg % 60;
        List<String> p = new ArrayList<>();
        if (h > 0) p.add(h + (h == 1 ? " hora" : " horas"));
        if (m > 0) p.add(m + (m == 1 ? " minuto" : " minutos"));
        if (s > 0) p.add(s + (s == 1 ? " segundo" : " segundos"));
        return p.size() <= 1 ? (p.isEmpty() ? "0 segundos" : p.get(0)) : String.join(", ", p.subList(0, p.size() - 1)) + " y " + p.get(p.size() - 1);
    }

    /** Un aviso cuando pase un tiempo: el temporizador del teléfono. */
    static String aviso(String l) {
        Matcher x = m("(?:(?:pon|ponme|pone|programa|programame|inicia|iniciame|activa|activame|crea|creame|coloca|colocame|quiero|necesito|hazme)(?: una?| el| la| otro)? )?(?:temporizador|cronometro|timer|cuenta atras|cuenta regresiva|alarma)(?: (?:de|por|a|en|para|pa|dentro de))? (.+)", l);
        if (x == null) x = m("(?:que )?(?:avisame|avisa|avises|me avisas|me avises|me avise|recuerdame|me recuerdas|despiertame|me despiertas|levantame|alertame)(?: (?:cuando|apenas|una vez)(?: que)? (?:pase|pasen|hayan pasado|haya pasado|se cumpla|se cumplan)| en| dentro de| al cabo de| despues de| luego de| de aqui a| a los| a las| a la) (.+)", l);
        if (x == null) x = m("(?:cuenta|cuentame|contame|cronometra|cronometrame) (.+)", l);
        if (x == null) x = m("(?:en|dentro de) (.+?) (?:me avisas|avisame|me despiertas|despiertame|me recuerdas|me levantas|me llamas la atencion)", l);
        if (x == null) return null;
        int s = duracion(x.group(1));
        return s < 0 ? null : paso("temporizador", "segundos", String.valueOf(s));
    }

    // ── Brillo y volumen, dichos de cualquier manera ────────────────────────────
    // Siempre por la vía directa del sistema, nunca pensando pasos: «bájale», «más oscuro», «no veo nada»,
    // «súbele a la música», «silencio», «a todo volumen», «un poco más de brillo»…
    private static final String POCO = "(?: un poco| un poquito| un tantico| tantito| mas)?";
    private static final String NIVEL = "(maximo|minimo|medio|mitad|la mitad|tope|full|cero|nada|\\d{1,3})(?: por ciento| %|%)?";
    private static final String SON = "(?:volumen|sonido|audio)";
    private static final String DE_QUE = "(?: (?:a|de|en) (?:la musica|la cancion|el video|eso|esto|el celular|el telefono)| al video| al celular| del celular)?";

    private static String pct(String n) {
        return n.equals("maximo") || n.equals("tope") || n.equals("full") ? "100" : n.matches("minimo|cero|nada") ? "0" : n.equals("medio") || n.contains("mitad") ? "50" : String.valueOf(Math.min(100, Integer.parseInt(n)));
    }

    // 0.7.2: «bájele todo el volumen», «quítale el brillo del todo», «súbele hasta arriba»: lo que manda es el verbo. «Todo» dice cuánto, no hacia dónde
    private static final String BAJA_V = "(?:baja|bajar|bajale|bajame|bajela|bajele|baje|bajemele|bajamele|reduce|reducele|disminuye|disminuyele|quita|quitar|quitale|quitame)", SUBE_V = "(?:sube|subir|subele|subeme|subale|suba|subemele|subamele|aumenta|aumentale|ponle|pon|dale)";
    private static final String CUAL = "(?<q>volumen|sonido|audio|brillo)", DONDE = "(?:" + DE_QUE + "|(?: (?:a|de) la pantalla)?)";
    private static final String DEL_TODO = "(?: todo| del todo| por completo| completo| completico| completamente| totalmente| al maximo| a tope| al tope| lo mas que (?:puedas|pueda|se pueda|de)| lo mas posible", HONDO_F = "| hasta (?:abajo|el fondo|el piso|el suelo))", ALTO_F = "| hasta (?:arriba|el techo|el tope))";
    static String extremo(String l) {
        for (int i = 0; i < 2; i++) {
            String v = i == 0 ? BAJA_V : SUBE_V, f = DEL_TODO + (i == 0 ? HONDO_F : ALTO_F);
            Matcher x = m(v + "(?: (?:a|al|el))? ?todo (?:el |al |ese |este )?" + CUAL + DONDE, l);
            if (x == null) x = m(v + "(?: (?:el|al|a|ese|este))? " + CUAL + DONDE + f + DONDE, l);
            if (x == null) x = m(v + f + "(?: (?:el|al|a|ese|este))? " + CUAL + DONDE, l);
            if (x != null) { boolean b = x.group("q").equals("brillo"); return paso(b ? "brillo" : "volumen", "nivel", i == 1 ? "100" : b ? "1" : "0"); }
        }
        return null;
    }

    private static String dictado(String frase) {
        // lo que el dictado suele escribir mal
        return frase.replaceAll("\\b(?:briyo|brio|brillos|brilo|biyo|brillito)\\b", "brillo").replaceAll("\\b(?:bolumen|volumenes|volumne|volume|bolume|volumem)\\b", "volumen").replaceAll("\\s+", " ").trim();
    }

    /**
     * Último recurso antes de dejar que Nexa piense pasos: una frase corta que nombra el brillo, el volumen o
     * la pantalla y dice hacia dónde. Así «oye el brillo ese bájalo ya» nunca termina paseando por Ajustes.
     */
    static String suelta(String frase) {
        String l = dictado(frase);
        if (l.split(" ").length > 12 || l.matches("^(?:como|por que|porque|cual|que es|donde|cuando|quien)\\b.*")) return null;
        if (Negacion.rige(l)) return null;            // «no suba el volumen», «el brillo no lo baje»: nunca lo contrario
        String que = l.matches(".*\\bbrillo\\b.*") ? "brillo" : l.matches(".*\\b(?:volumen|sonido)\\b.*") ? "volumen" : null;
        if (que != null) {
            Matcher n = Pattern.compile("\\b(\\d{1,3})\\b").matcher(l);
            if (n.find()) return paso(que, "nivel", String.valueOf(Math.min(100, Integer.parseInt(n.group(1)))));
            boolean menos = l.matches(".*\\b(?:baj[ae]\\w*|reduc\\w*|disminu\\w*|quit\\w*)\\b.*") && !l.matches(".*\\bsub\\w*\\b.*"), apenas = l.matches(".*\\b(?:un poco|un poquito|un tantico|tantito|poquito)\\b.*");
            if (!apenas && (l.matches(".*\\b(?:maximo|tope|full)\\b.*") || l.matches(".*\\btodo (?:el )?" + que + "\\b.*"))) return paso(que, "nivel", menos ? que.equals("brillo") ? "1" : "0" : "100");
            if (l.matches(".*\\bminimo\\b.*")) return paso(que, "nivel", "0");
            if (l.matches(".*\\b(?:mitad|medio)\\b.*")) return paso(que, "nivel", "50");
            // primero manda el verbo («quita ese brillo tan alto» es bajar); sin verbo, el adjetivo («más claro»)
            boolean sube = l.matches(".*\\b(?:sub\\w*|aument\\w*|increment\\w*)\\b.*"), baja = l.matches(".*\\b(?:baj\\w*|reduc\\w*|disminu\\w*|quit\\w*)\\b.*");
            if (sube == baja) { sube = l.matches(".*\\b(?:mas|clar[oa]|duro|fuerte)\\b.*"); baja = l.matches(".*\\b(?:menos|oscur\\w*|suave|pasito|mucho|demasiado)\\b.*"); }
            boolean poco = l.matches(".*\\b(?:un poco|un poquito|un tantico|tantito|poquito)\\b.*");
            if (sube != baja) return paso(que, "direccion", sube ? "subir" : "bajar", "poco", poco ? "1" : null);
            return null;
        }
        // La pantalla se apaga o se bloquea; el celular no se apaga por una frase que solo habla de la pantalla
        if (l.matches(".*\\bpantalla\\b.*") && l.matches(".*\\b(?:apag\\w*|bloque\\w*)\\b.*") && !l.matches(".*\\b(?:no|nunca|sin)\\b.*")) return paso("bloquear");
        return null;
    }

    static String brilloVolumen(String frase) {
        String r = brilloVolumen0(frase);
        // «bájale a la música que está muy duro», «sube el brillo porque no veo»: la razón de después no cambia la orden
        if (r == null) { Matcher c = Pattern.compile("^(.{4,}?) (?:que|porque|pues|es que) .+$").matcher(frase); if (c.matches() && !c.group(1).matches("(?:lo|eso|todo lo|dime|mira)")) r = brilloVolumen0(c.group(1)); }
        return r;
    }

    private static String brilloVolumen0(String frase) {
        String l = dictado(frase), del = extremo(l);
        if (del != null) return del;
        // «Bájele todo», «súbale todo»: el volumen, o el brillo si fue lo último que se cambió
        if (m("(?:baja|baje|bajale|bajele|bajame|bajeme)(?:lo|la)? (?:todo|del todo|por completo|al minimo|hasta (?:abajo|el fondo|el piso|el suelo))" + DE_QUE, l) != null) return paso("volumen", "nivel", "0", "segun", "ultimo");
        if (m("(?:sube|suba|subale|subele|subame|subeme)(?:lo|la)? (?:todo|del todo|por completo|al maximo|a tope|hasta (?:arriba|el techo|el tope))" + DE_QUE, l) != null) return paso("volumen", "nivel", "100", "segun", "ultimo");
        // «Póngale volumen cero», «deje el volumen en cero», «apague el sonido». «Todo el sonido» es también el timbre
        if (m("(?:apag|quit|cort|calla|call)(?:a|e|ar|ue|uen|en|an)(?:le|me)? todos? (?:el |los )?(?:sonidos?|ruidos?|volumen|audio)" + DE_QUE + "|(?:apag|quit|cort)(?:a|e|ue)(?:le|me)? (?:el |los )?(?:sonidos?|volumen|audio) (?:del?|al|a) (?:todo el |mi |el )?(?:celular|telefono|cel)", l) != null)
            return paso("volumen", "nivel", "0", "todo", "si", "musica", "si");
        if (m("(?:(?:pon|ponga|deja|deje|baja|baje|quiero|coloca|coloque)(?:le|me|lo)? )?(?:(?:el|al) )?" + SON + DE_QUE + "(?: (?:en|a|al|hasta))?(?: el)? (?:cero|nada)|(?:apaga|apague)(?:le|me)? (?:el )?(?:sonido|volumen|audio)" + DE_QUE, l) != null) return paso("volumen", "nivel", "0");
        boolean poco = l.matches(".*\\b(?:un poco|un poquito|un tantico|tantito|poquito)\\b.*");
        Matcher x;
        // Brillo a un nivel
        if ((x = m("(?:pon|ponle|ponme|deja|dejame|sube|subele|baja|bajale|quiero|coloca)?(?: (?:el|al|le))? ?brillo(?: de la pantalla)? (?:al|a|en|hasta)(?: el| la)? ?" + NIVEL, l)) != null) return paso("brillo", "nivel", pct(x.group(1)));
        if ((x = m("brillo (maximo|minimo|medio|full)", l)) != null) return paso("brillo", "nivel", pct(x.group(1)));
        if (m("(?:pon(?:le)? |dame |quiero )?(?:todo el|el maximo|maximo|a tope el|full) brillo|brillo a tope|(?:a|al) (?:todo|maximo) brillo", l) != null) return paso("brillo", "nivel", "100");
        if (m("(?:pon(?:le)? |quiero )?(?:el minimo|minimo|lo minimo de) brillo", l) != null) return paso("brillo", "nivel", "1");
        // Brillo, subir
        if (m("(?:sube|subir|subele|subeme|aumenta|aumentale|incrementa|ponle mas|dale mas|quiero mas|mas)" + POCO + "(?: (?:el|al|de|le))? brillo" + POCO + "(?: (?:a|de) la pantalla)?", l) != null
            || m("(?:sube|subele|aumenta) (?:la )?(?:luz|iluminacion) de la pantalla", l) != null
            || m("(?:(?:pon|deja)(?:la|lo|me)? )?(?:la pantalla )?mas (?:clar[oa]|brillante|iluminad[oa])(?: la pantalla)?", l) != null
            || m("(?:aclara|ilumina)(?:me)?(?: mas)? (?:la )?pantalla", l) != null
            || m("no (?:veo|se ve|alcanzo a ver|puedo ver)(?: nada| bien| casi nada)?(?: (?:en|de) la pantalla| la pantalla)?", l) != null
            || m("(?:la pantalla )?(?:esta|se ve|quedo) (?:muy |demasiado |tan )?oscur[oa](?: la pantalla| esto| eso| aqui)?|(?:muy|demasiado) oscur[oa](?: la pantalla| esto| eso| aqui)?", l) != null)
            return poco ? paso("brillo", "direccion", "subir", "poco", "1") : paso("brillo", "direccion", "subir");
        // Brillo, bajar
        if (m("(?:baja|bajar|bajale|bajame|reduce|reducele|disminuye|quitale|quita|menos)" + POCO + "(?: (?:el|al|de|le))? brillo" + POCO + "(?: (?:a|de) la pantalla)?", l) != null
            || m("(?:(?:pon|deja)(?:la|lo|me)? )?(?:la pantalla )?mas (?:oscur[oa]|opac[oa]|tenue)(?: la pantalla)?", l) != null
            || m("oscurece(?:me)?(?: mas)? (?:la )?pantalla", l) != null
            || m("(?:esta |hay |tiene )?(?:mucho|demasiado) brillo", l) != null
            || m("(?:la pantalla )?(?:esta |se ve )?(?:muy |demasiado )brillante(?: la pantalla)?|me (?:encandila|ciega|molesta)(?: la pantalla| el brillo)?", l) != null)
            return poco ? paso("brillo", "direccion", "bajar", "poco", "1") : paso("brillo", "direccion", "bajar");
        // Silencio
        if (m("silencio|en silencio|sin sonido|mute|mutea(?:lo|la)?|silencia(?:lo|la|r)?(?: (?:el|la|mi) (?:celular|telefono|volumen|musica|sonido))?|quita(?:le)? el (?:sonido|volumen)|deja(?:lo|la)?(?:me)?(?: (?:el |mi )?(?:celular|cel|telefono))? en silencio|pon(?:lo|la)?(?: el (?:celular|telefono))? en silencio|(?:pon(?:lo)? (?:el |en )?)?modo silencio(?:so)?|" + SON + " (?:en|a) cero", l) != null) return paso("volumen", "nivel", "0");
        // Volumen a un nivel
        if ((x = m("(?:pon|ponle|ponme|deja|dejame|sube|subele|baja|bajale|quiero|coloca)?(?: (?:el|al|le))? ?" + SON + DE_QUE + " (?:al|a|en|hasta)(?: el| la)? ?" + NIVEL, l)) != null) return paso("volumen", "nivel", pct(x.group(1)));
        if ((x = m(SON + " (maximo|minimo|medio|full)", l)) != null) return paso("volumen", "nivel", pct(x.group(1)));
        if (m("(?:pon(?:lo|le)? |sube(?:le)? )?(?:a todo volumen|todo el volumen|a todo timbal|a todo taco|" + SON + " a tope|el maximo de " + SON + "|maximo " + SON + ")", l) != null) return paso("volumen", "nivel", "100");
        // Volumen, subir
        if (m("(?:sube|subir|subele|subeme|aumenta|aumentale|incrementa|ponle mas|dale mas|quiero mas|mas)" + POCO + "(?: (?:el|al|de|le))? " + SON + POCO + DE_QUE, l) != null
            || m("(?:subele|subale|dale mas)" + POCO + DE_QUE, l) != null
            || m("(?:(?:pon|sube|deja)(?:lo|le|la)? )?mas (?:duro|alto|fuerte|recio)" + DE_QUE, l) != null
            || m("no (?:escucho|oigo|se escucha|se oye|alcanzo a oir)(?: nada| bien| casi nada)?" + DE_QUE, l) != null
            || m("(?:esta |suena )?(?:muy |demasiado )(?:bajito|pasito|bajo)(?: el " + SON + "| la musica)?", l) != null)
            return paso("volumen", "direccion", "subir", "poco", poco ? "1" : null, "segun", l.matches("(?:subele|subale|dale mas)" + POCO) ? "ultimo" : null);
        // Volumen, bajar
        if (m("(?:baja|bajar|bajale|bajame|reduce|reducele|disminuye|quitale|menos)" + POCO + "(?: (?:el|al|de|le))? " + SON + POCO + DE_QUE, l) != null
            || m("(?:bajale|bajele)" + POCO + DE_QUE, l) != null
            || m("(?:(?:pon|baja|deja)(?:lo|le|la)? )?mas (?:bajito|bajo|pasito|suave|quedo|pacito)" + DE_QUE, l) != null
            || m("(?:esta |suena )?(?:muy |demasiado )(?:duro|alto|fuerte|recio)(?: el " + SON + "| la musica)?", l) != null)
            return paso("volumen", "direccion", "bajar", "poco", poco ? "1" : null, "segun", l.matches("(?:bajale|bajele)" + POCO) ? "ultimo" : null);
        return null;
    }

    /** ¿Es una pregunta o charla (va a /nexus/chat) y no algo que hacer en el teléfono? */
    static String norma0(String t) { return Parecido.llano(t == null ? "" : t); }
    /** «Apaga eso que no deja dormir», «prende esa vaina»: pide apagar o prender algo que no nombra. */
    static boolean sinDecirQue(String texto) {
        return norma0(texto).matches("(?:(?:nexa|oye|hey|por favor|porfa|ya|pues|bueno) )*(?:apaga|apague|apagame|apagues|desactiva|desactivame|prende|prenda|prendeme|enciende|enciendeme|activa|activame) (?:eso|esto|aquello|esa (?:cosa|vaina|joda|mierda)|ese (?:coso|aparato|chismoso))(?: (?:que|ya|porfa|por favor|de una|ahi|alla|un rato|pues)\\b.*)?");
    }
    // 0.6.11: ¿la frase pide hacer algo? Un verbo de acción, un infinitivo o un «quiero que / puedes / ayúdame». Sin eso
    // («la tele», «y entonces le dije que no fuera») no se le pasa al que toca la pantalla, que haría lo que se le ocurra
    private static final java.util.regex.Pattern TAREA = java.util.regex.Pattern.compile(".*\\b(?:"
        + "abre|abrir|abrela|abrelo|busca|buscar|buscame|pon|ponme|ponla|ponlo|poner|toca|tocar|entra|entrar|ve a|vete a|ir a|escribe|escribele|escribir|manda|mandale|mandar|envia|enviale|enviar|"
        + "llama|llamar|llamale|cambia|cambiar|configura|configurar|activa|activar|desactiva|desactivar|quita|quitar|sube|subir|baja|bajar|haz|hazme|hacer|muestra|muestrame|mostrar|"
        + "mira|mirar|lee|leeme|leer|descarga|descargar|instala|instalar|compra|comprar|reserva|reservar|pide|pedir|agrega|agregar|anade|borra|borrar|elimina|eliminar|guarda|guardar|"
        + "comparte|compartir|publica|publicar|copia|copiar|pega|pegar|selecciona|cierra|cerrar|apaga|apagar|apagala|apagalo|prende|prender|prendela|prendelo|enciende|encender|"
        + "desliza|regresa|vuelve|organiza|organizar|programa|programar|crea|crear|graba|grabar|reproduce|reproducir|ayudame|ayuda|necesito|quiero|quisiera|puedes|podrias|"
        + "dime|cuentame|explicame|traduce|traducir|describe|describir|revisa|revisar|responde|responder|contesta|contestar|marca|marcar|silencia|silenciar|deja|dejame|"
        + "inicia|iniciar|empieza|empezar|termina|terminar|sigue|seguir|espera|recuerdame|avisame|agenda|agendar|anota|anotar|cancela|cancelar|elige|elegir|escoge|escoger|repite|repitelo|repiteme|olvida|olvidalo|vuelve a"
        + ")\\b.*");
    // Lo mismo dicho como se habla: «échale un ojo», «regálame», «colabórame con», «hágame el favor», con sus «me», «le», «lo» pegados
    private static final java.util.regex.Pattern PIDE = java.util.regex.Pattern.compile("(?:(?:nexa|oye|hey|ay|bueno|listo|pues|porfa|por favor|entonces|ahora|luego|despues|y|ven|mira) )*(?:(?:sera que|a ver si|hay que|toca|me|nos) )?(?:me |nos |le |lo |la )?(?:"
        + "abr[ei]|busc[ae]|pon|toc[ae]|entr[ae]|escrib[ei]|mand[ae]|envi[ae]|llam[ae]|cambi[ae]|configur[ae]|activ[ae]|quit[ae]|sub[ei]|baj[ae]|haz|hag[ae]|muestr[ae]|mir[ae]|lee|descarg[ae]|instal[ae]|agreg[ae]|borr[ae]|guard[ae]|compart[ei]|public[ae]|copi[ae]|"
        + "ech[ae]|regal[ae]|colabor[ae]|da|dale|gir[ae]|rot[ae]|muev[ae]|mov[ei]|resum[ei]|arm[ae]|plane[ae]|compar[ae]|averigu[ae]|consigu?[ae]|consigue|encuentr[ae]|ubic[ae]|llev[ae]|naveg[ae]|par[ae]|deten|paus[ae]|adelant[ae]|retroced[ei]|atras[ae]|continu[ae]|reinici[ae]|actualiz[ae]|"
        + "correg[ie]|corrig[ei]|imprim[ei]|escane[ae]|contact[ae]|pregunt[ae]|salud[ae]|felicit[ae]|invit[ae]|reenvi[ae]|coment[ae]|sigue|suscrib[ei]|pas[ae]|trae|tra[ei]|sac[ae]|met[ei]|sal|dej[ae]|junt[ae]|separ[ae]|orden[ae]|limpi[ae]|vaci[ae]|liber[ae]|revis[ae]|cheque[ae]|verific[ae]|calcul[ae]|sum[ae]|convi[e]?rt[ei]|"
        + "traduc[ei]|describ[ei]|grab[ae]|reproduc[ei]|respond[ei]|contest[ae]|silenci[ae]|record[ae]|recuerd[ae]|avis[ae]|agend[ae]|anot[ae]|cancel[ae]|elig[ei]|escog[ei]|repit[ei]|cuent[ae]|expli[cq]u?[ae]|ayud[ae]|muestr[ae]"
        + ")(?:r)?(?:me|te|se|le|les|lo|la|los|las|nos|melo|mela|melos|melas|selo|sela)?\\b.*");
    static boolean pareceTarea(String texto) {
        String l = llano(texto == null ? "" : texto).trim();
        return !l.isEmpty() && (TAREA.matcher(l).matches() || PIDE.matcher(l).matches() || PIDE.matcher(llano(DeUsted.aTu(l))).matches());
    }

    static boolean esPregunta(String texto) {
        String l = llano(texto).trim();
        return l.startsWith("¿") || l.endsWith("?") || l.matches("^(?:que|como|cual|cuales|cuanto|cuantos|cuanta|cuantas|quien|quienes|donde|cuando|por que|para que|dime|explicame|cuentame|recomiendame|sabes|puedes decirme|hola|gracias|buenos dias|buenas)\\b.*") || l.contains("lurveta");
    }

    // ── Como habla la gente: muletillas, cortesías, «quiero que abras…», nombres mal dictados, «no, mejor…» ──
    private static final String[][] VERBO = {
        { "abras|abrir|abra|abrirme|abrieras", "abre" }, { "busques|buscar|busque|buscarme|buscaras", "busca" }, { "pongas|poner|ponga|ponerme|pusieras", "pon" },
        { "llames|llamar|llame|llamaras", "llama" }, { "subas|subir|suba|subirle", "sube" }, { "bajes|bajar|baje|bajarle", "baja" }, { "apagues|apagar|apague|apagaras", "apaga" },
        { "env[ií]es|enviar|env[ií]e", "envía" }, { "mandes|mandar|mande", "manda" }, { "entres|entrar|entre", "entra" }, { "escribas|escribir|escriba", "escribe" },
        { "toques|tocar|toque", "toca" }, { "reproduzcas|reproducir|reproduzca", "reproduce" }, { "bloquees|bloquear|bloquee", "bloquea" }, { "prendas|prender|prenda", "prende" },
        { "enciendas|encender|encienda", "enciende" }, { "leas|leer|lea", "lee" }, { "traduzcas|traducir|traduzca", "traduce" }, { "describas|describir|describa", "describe" },
        { "tomes|tomar|tome", "toma" }, { "pauses|pausar|pause", "pausa" }, { "silencies|silenciar|silencie", "silencia" }, { "muestres|mostrar|muestre", "muestra" },
        { "reinicies|reiniciar|reinicie", "reinicia" }, { "le digas|decirle|le diga", "dile" }, { "le escribas|escribirle|le escriba", "escríbele" }, { "le mandes|mandarle|le mande", "mándale" },
        { "le env[ií]es|enviarle|le env[ií]e", "envíale" }, { "le marques|marcarle|le marque", "márcale" }, { "publiques|publicar|publique", "publica" }, { "cuelgues|colgar|cuelgue", "cuelga" },
        { "o[ií]r|escuchar|oigas|escuches", "pon" }, { "marques|marcar|marque", "marca" }, { "lleves|llevar|lleve", "lleva" }, { "pases|pasar|pase", "pasa" }, { "quites|quitar|quite", "quita" },
        { "cambies|cambiar|cambie", "cambia" }, { "actives|activar|active", "activa" }, { "saques|sacar|saque", "saca" }, { "programes|programar|programe", "programa" }, { "avises|avisar|avise", "avísame" }, { "despiertes|despertar|despierte", "despiértame" },
    };
    private static final String MULETILLA = "(?:oye|oiga|hey|ey|eh+|mm+|este|esto|bueno|pues|a ver|mira|vea|ok|okay|listo|dale|hola|buenas|por favor|porfa|porfis|porfavor|nexa|amiga|parce|ya|venga|mande)";
    private static final String CORTESIA = "(?:(?:(?:me|nos) )?(?:puedes|podr[ií]as|pod[eé]s|puede|podr[ií]a|ayudas a|haces el favor de)|(?:necesito|quiero|quisiera|me gustar[ií]a|te pido|te digo|dije) que(?: me)?|hazme el favor de|haceme el favor de|ay[uú]dame a|(?:quiero|necesito|quisiera|voy a|vamos a)|que)";
    private static final String CORRIGE = "[ ,]+(?:no[ ,]+(?:no[ ,]+)?(?:mejor|espera|esper[aá]te|perd[oó]n|digo|que digo)|ay no[ ,]+(?:mejor)?|mejor no[ ,]+(?:mejor)?|digo|perd[oó]n|corrijo|mentira)[ ,]+";

    /**
     * Los dígitos de un PIN dictado: «uno dos tres cuatro», «12 34», «mi pin es 1 2 3 4» → "1234". Vacío si no hay
     * entre 4 y 16. Se hace aquí, dentro del teléfono: lo dictado no sale a ningún servidor ni se guarda.
     */
    static String digitos(String dicho) {
        String l = llano(dicho == null ? "" : dicho);
        String[][] n = { { "cero", "0" }, { "uno", "1" }, { "una", "1" }, { "un", "1" }, { "dos", "2" }, { "tres", "3" }, { "cuatro", "4" }, { "cinco", "5" }, { "seis", "6" }, { "siete", "7" }, { "ocho", "8" }, { "nueve", "9" } };
        for (String[] x : n) l = l.replaceAll("\\b" + x[0] + "\\b", x[1]);
        String d = l.replaceAll("[^0-9]", "");
        return d.length() >= 4 && d.length() <= 16 ? d : "";
    }

    /** ¿La frase trae una corrección a mitad («no, mejor…»)? Esas las entiende mejor el servidor cuando está. */
    static boolean dudosa(String texto) {
        if (!Pattern.compile("(?i)" + CORRIGE).matcher(" " + (texto == null ? "" : texto)).find()) return false;
        String ya = entender(texto); if (ya != null && ya.contains("\"tipo\":\"emergencia\"")) return false;      // «ay no, llame a la ambulancia»: una emergencia no espera a la IA
        String p = Negacion.entender(texto, false); return p == null || !p.isEmpty() && !p.contains("\"tipo\":\"decir\"");      // lo que se retiró no va a que lo adivinen
    }

    // «ábrame», «búsqueme», «márquele», «llévame», «páramela»: el verbo con su «me», «le», «la» pegado
    private static final String PEGADO = "(?:me|le|les|nos|mela|melo|melas|melos|sela|selo|selas|selos)";      // «lo» y «la» solos no: «ponlo», «léelo» hablan de algo que está en pantalla

    private static String imperativo(String frase) {
        String l = llano(frase);
        if (l.length() != frase.length()) return null;
        for (String[] v : VERBO) {
            Matcher m = Pattern.compile("^(?:me |nos )?(?:(?:" + llano(v[0]) + ")" + PEGADO + "?|" + llano(v[1]) + PEGADO + ")\\b(.*)$").matcher(l);
            if (m.matches()) return v[1] + frase.substring(m.start(1));
        }
        return null;
    }

    // Un recado con su texto, sin otra orden pegada después («…que ya voy y prende la linterna ya» sí trae otra)
    private static final Pattern LO_DICTADO = Pattern.compile("(?i)(?:.*[ ,])?(?:d[ií]le|d[ií]les|dec[ií]le|dec[ií]les|d[ií]gale|d[ií]gales|av[ií]sale|av[ií]sele|escr[ií]be(?:le)?|escr[ií]bale|escrib[ií](?:le)?|m[aá]nda(?:le)?|m[aá]ndele|env[ií]a(?:le)?|env[ií]ele|resp[oó]nde(?:le)?|resp[oó]ndale|cont[eé]sta(?:le)?|cont[eé]stele|cu[eé]ntale)\\b.*?\\b(?:que|diciendo(?:le)?(?: que)?) (?!.*(?: y|,)(?: luego| despu[eé]s)? (?:" + VERBOS + ")\\b).+");
    /** Deja la frase como una orden llana: sin muletillas ni cortesías, con el verbo en imperativo y los nombres de sitios bien escritos. */
    static String hablado(String o) {
        String t = o.trim();
        // nombres que el dictado escribe a su manera
        t = t.replaceAll("(?i)\\b(?:yutub|yutube|youtub|you tube|llutub|iutub)\\b", "YouTube").replaceAll("(?i)\\b(?:gugul|gogle|googel|gugel|guguel)\\b", "Google")
             .replaceAll("(?i)\\b(?:tic toc|tic tok|tik toc|tiktoc|tictoc)\\b", "TikTok").replaceAll("(?i)\\b(?:espotifai|spotifai|espotify|espotifay|spotifay)\\b", "Spotify")
             .replaceAll("(?i)\\b(?:guasap|whatsap|watsap|wasa|guatsap|wasap)\\b", "WhatsApp").replaceAll("(?i)\\b(?:plei estor|play estor|playstore|pleistor)\\b", "Play Store")
             // 0.6.4: «lee en voz alta los mensajes»: Nexa siempre lee en voz alta, así que no cambia la orden
             .replaceAll("(?i)[ ,]+en voz alta\\b", "")
             // 0.6.5: lo que el dictado escribe a su manera en «qué dice ahí», «léeme esto», «cuál es esa letra»
             .replaceAll("(?i)\\bdise\\b", "dice").replaceAll("(?i)\\b(?:leme|leeme|lee me|léeme|lé eme)\\b", "léeme").replaceAll("(?i)^q\\b", "qué").replaceAll("(?i)\\bsa letra\\b", "esa letra").replaceAll("(?i)\\b(?:ahí|ahi) mismo\\b", "ahí");
        // Lo dictado para otra persona se queda entero: «que espere un momento», «que muchas gracias», «que venga ya». Ahí solo sobra el «por favor» final
        final String cola = LO_DICTADO.matcher(t).matches() ? "por favor|porfa|porfis|porfavor" : "por favor|porfa|porfis|porfavor|gracias|ya|ahora|ahora mismo|r[aá]pido|de una|pues|eh+|si|un moment(?:o|ico|ito)|un ratico|un segundo";
        String antes;
        do {
            antes = t;
            t = t.replaceAll("(?i)^" + MULETILLA + "[ ,]+", "").replaceAll("(?i)[ ,]+(?:" + cola + ")$", "").trim();
        } while (!t.equals(antes));
        t = t.replaceAll("(?i)[ ,]+(?:eh+|este|o sea|pues|mm+)(?=[ ,])", "");
        // «no, mejor…»: vale lo último. Si lo último no trae verbo, hereda el de la primera parte («llama a mamá, no, mejor a papá»)
        Matcher c = Pattern.compile("(?i)^(.+?)" + CORRIGE + "(.+)$").matcher(t);
        if (c.matches()) {
            String a = c.group(1).trim(), b = c.group(2).trim();
            String bl = llano(b), verbo = a.split("[ ,]+")[0];
            t = bl.matches("^(?:" + VERBOS + ")\\b.*") || imperativo(b) != null ? b : verbo + " " + b;
        }
        // «¿me puedes abrir…?», «quiero que abras…», «necesito llamar a…»: la orden es el verbo
        Matcher k = Pattern.compile("(?i)^" + CORTESIA + "[ ,]+(.+)$").matcher(t);
        if (k.matches()) { String imp = imperativo(k.group(1)); if (imp != null) t = imp; }
        else { String imp = imperativo(t); if (imp != null && !llano(t).matches("^(?:" + VERBOS + ")\\b.*")) t = imp; }
        // …y lo mismo en cada parte: «abre YouTube y que busque gatos», «entra a Spotify y luego pongas música»
        Matcher y = Pattern.compile("(?i)(,\\s*|\\s+y\\s+(?:luego\\s+|despu[eé]s\\s+)?|\\s+luego\\s+|\\s+despu[eé]s\\s+)(?:que\\s+)?((?:me |le )?\\p{L}+)\\b").matcher(t);
        StringBuffer sb = new StringBuffer();
        while (y.find()) {
            String imp = imperativo(y.group(2));
            y.appendReplacement(sb, Matcher.quoteReplacement(y.group(1) + (imp != null && !llano(y.group(2)).matches("(?:" + VERBOS + ")") ? imp : y.group().substring(y.group(1).length()))));
        }
        y.appendTail(sb);
        return sb.toString().replaceAll("\\s+", " ").trim();
    }

    /** Pasos en JSON ([{"tipo":…}, …]) o null si alguna parte no es una orden directa. */
    private static final Pattern SOS = Pattern.compile("^(?:ayuda|auxilio|socorro|emergencia)(?:[ ,]+(?:urgente|rapido|ya))*(?:[ ,]+(?:y )?(?:llama|llamale|llame|llamen|marca|marcale|marque)(?: a| al)?(?: mi)? (.+))?$");

    static boolean pideAyuda(String l) { return SOS.matcher(l.replaceFirst("^(?:nexa|oye)[ ,]+", "").replaceAll("[ ,]+", " ")).matches(); }

    /** ¿La frase es un pedido de ayuda de emergencia? (lo usa el servicio para atenderlo aunque esté ocupado) */
    static boolean esEmergencia(String texto) {
        String p = entender(texto);
        return p != null && p.startsWith("[{\"tipo\":\"emergencia\"") && !p.contains("\"modo\"");
    }

    /** Solo en pruebas: el reloj y la zona con que se calculan las fechas de los recordatorios (0 y null = los del teléfono). */
    static long relojDePrueba;
    static java.util.TimeZone zonaDePrueba;

    /** ¿Es una orden corta de las que valen con música o un video sonando? («páusalo», «el siguiente», «súbele») */
    static boolean corta(String texto) {
        String r = entender(texto);
        return r != null && r.matches("^\\[\\{\"tipo\":\"(?:media|volumen)\"[^{}]*\\}\\]$");
    }

    /** 0.6.1: «dile a Nati que se apure»: el «que» se queda cuando lo que sigue es una orden («se apure» → «Apúrate»). */
    static String conQue(String texto, String l) {
        if (texto == null) return null;
        String t = llano(texto);
        if (t.startsWith("que ") || !l.endsWith(" que " + t) || Redaccion.orden(texto, false) == null) return texto;
        return "que " + texto;
    }

    // Al hablar no hay comas: «silencia el celular baja el brillo» son dos órdenes. Sin esto se hacía una y la otra se perdía callada.
    // Solo entre órdenes del propio celular, para no partir una canción, una búsqueda ni lo que se le dice a alguien
    private static final String SUELTA = "(?:(?:baja|bajale|sube|subele|pon|ponme|prende|prendeme|enciende|apaga|silencia|activa|desactiva|quita|bloquea|leeme|lee|abre)(?: (?:al?|el|la|los|las|mi|mis|un poco|un poquito)){1,2} (?:brillo|volumen|linterna|celular|telefono|musica|wifi|bluetooth|pantalla|mensajes|notificaciones|avisos|agenda|datos|modo avion|modo oscuro|camara)|(?:pon|ponme) musica|silencia todo)";
    private static final Pattern PEGADAS = Pattern.compile("\\b" + SUELTA + "(?: (?!y |e |que |no |luego |despues |o |cuando |a las )[a-z0-9%]+){0,3}?( )(?=" + SUELTA + "\\b)");
    static String pegadas(String t) {
        for (int i = 0; i < 5; i++) {
            String l = Encargos.igual(t); if (Pattern.compile("\\b(?:cancion|video|busca|dile|digale|escrib|manda|mensaje a|nota|llamad[ao]|titulad|diga|recuerd)").matcher(l).find()) return t;
            Matcher m = PEGADAS.matcher(l); if (!m.find()) return t; t = t.substring(0, m.start(1)) + " y " + t.substring(m.end(1));
        }
        return t;
    }
    private static final ThreadLocal<Integer> HONDO = new ThreadLocal<>();
    /** Los pasos de la frase, o null si no es una orden directa. Lo primero es el «no»: qué se pide que no se haga y qué se pidió y se retiró. */
    static String entender(String texto) {
        if (texto == null) return null;
        int hondo = HONDO.get() == null ? 0 : HONDO.get(); HONDO.set(hondo + 1);
        try {
            if (hondo == 0) texto = Varias.porSuNombre(texto);
            String ya = hondo == 0 && texto != null ? Varias.linea(texto) : null; if (ya != null) return ya;
            ya = hondo == 0 && texto != null ? Varias.llamaPorPeligro(texto) : null; if (ya != null) return ya;
            // 0.7.1: «¿me puedes ayudar?» y «quiero ayudar», sin la cortesía, quedaban en «ayuda», y llamaba a los contactos
            if (hondo == 0 && texto != null && llano(texto).replaceAll("[^a-zñ ]", " ").replaceAll(" +", " ").trim().matches("(?:(?:nexa|oye|hola|por favor|porfa|y|entonces) )*(?:(?:me |nos |te |les )?(?:pued|podr|quier|quis|sab|vas a|va a)[a-z]* (?:(?:me|nos) )?|vamos a |(?:me|nos) )?ayudar(?:me|nos|te|les)?(?: (?:por favor|porfa|nexa|hoy|ahora|en algo|con algo|mas))*")) return null;
            texto = Varias.comun(Varias.despertador(texto));
            String p = Varias.silencio(texto);
            if (p == null) p = Negacion.entender(texto, hondo > 0);
            if (p == null) p = Varias.entender(texto);
            p = Varias.sinCola(p == null ? sinMirarElNo(texto) : p.isEmpty() ? null : p, texto);
            // Un peligro sin decir a quién llamar: si la frase no pedía otra cosa, se ofrece la línea. «Me están robando» no es una estafa por mensaje
            // «Llama al que sea»: no hay a quién buscar; se pregunta
            Matcher aQuien = Pattern.compile("(?<=\"tipo\":\"llamar\",\"contacto\":\")[^\"]+(?=\")").matcher(p == null ? "" : p); if (hondo == 0 && aQuien.find() && Varias.aNadie(aQuien.group())) p = aQuien.replaceFirst("alguien");
            if (hondo == 0 && (p == null || p.matches("\\[\\{\"tipo\":\"(?:estafa|buscar|decir|musica|video)\".*"))) { String ayuda = Varias.peligro(texto); if (ayuda != null) return ayuda; }
            return p;
        } finally { if (hondo == 0) HONDO.remove(); else HONDO.set(hondo); }
    }
    /** Lo mismo sin mirar si la frase lo niega o se arrepiente: solo para Negacion y Varias. */
    static String sinMirarElNo(String texto) {
        // «Cancele la alarma» es una orden de usted; «cancelé la factura» es un cuento, y ese sí se queda
        if (texto != null) texto = texto.replaceFirst("(?i)^((?:nexa,? )?(?:por favor,? )?)cancele(?= (?:la|el|las|los|mi|mis|ese|esa|eso|todo|todas|todos)(?: (?:alarmas?|citas?|recordatorios?|temporizador|rutinas?|reuni[oó]n|evento|encargos?|mensaje|env[ií]o))?(?: |$))(?! (?:la|el|las|los|mi|mis) (?!alarma|cita|recordatorio|temporizador|rutina|reuni|evento|encargo|mensaje|env))", "$1cancela");
        if (texto != null) { String c = DeUsted.comun(texto); if (!c.equals(texto)) { String q = entiende(c); if (q != null) texto = c; } }
        String p = entiende(texto);
        if (p == null && texto != null) { String q = conQue(texto); if (q != null) { p = entiende(q); if (p != null) texto = q; } }      // «escríbele a Nati ya voy»: le falta el «que»
        // Un cronómetro no es una canción
        if (p != null && p.startsWith("[{\"tipo\":\"musica\"") && p.matches("(?s).*\"texto\":\"(?:un |el )?(?:cron[oó]metro|contador|temporizador|silencio|modo .*)\".*")) p = null;
        // «Apagué el wifi», «me apaga el wifi», «pon la mesa»: se cuenta o va para otra persona. Lo ya hecho de un recordatorio sí se anota
        if (Charla.cuento(texto) && !(p != null && p.contains("\"tipo\":\"crear\"") && Parecido.llano(texto).matches("(?:(?:oye |hola |hey )?nexa )?(?:escrib|mand|redact)[aeio]?(?:me|nos) .*")) && (p == null || !p.matches("(?s)\\[\\{\"tipo\":\"(?:recordatorio_hecho|emergencia|gafas|inicio_os|codigo|lurveta)\".*"))) return null;
        // De usted o con cortesía: la misma orden, de tú. Solo si así como la dijo no se entendió
        if (p == null && texto != null) { String tu = DeUsted.aTu(texto); if (!tu.isEmpty() && !tu.equalsIgnoreCase(texto.trim())) { p = entiende(tu); if (p != null) texto = tu; }
            // «…que estoy en misa», «…que me voy a dormir»: el motivo no cambia la orden. Solo en ajustes del celular, nunca en un recado
            if (p == null) { String corta = DeUsted.sinMotivo(tu); if (corta != null) { String q = entiende(corta); if (q != null && q.matches("(?:[\\[,]\\{\"tipo\":\"(?:volumen|brillo|linterna|media|bloquear|apagar|ajuste)\"[^}]*\\})+\\]")) { p = q; texto = corta; } } } }
        // «Llama a Nati que estoy en misa»: el contacto es Nati
        if (p != null && p.startsWith("[{\"tipo\":\"llamar\"") && p.contains(" que ")) { String corta = DeUsted.sinMotivo(texto); if (corta != null) { String q = entiende(corta); if (q != null && q.startsWith("[{\"tipo\":\"llamar\"")) p = q; } }
        // «Búscame si hay entradas y me cuentas»: que conteste ella; abrir Google no le sirve a quien no ve la pantalla
        return p != null && p.startsWith("[{\"tipo\":\"buscar\"") && p.indexOf("\"tipo\"", 10) < 0 && !p.contains("\"donde\":\"") && Encargos.quiereOir(texto) ? null : p;
    }
    private static final Pattern SIN_QUE = Pattern.compile("(?i)^(?<a>.*?\\b(?:escr[ií]bele|escribile|m[aá]ndale|env[ií]ale|dile|d[ií]gale|av[ií]sale|cont[eé]stale|resp[oó]ndele)(?: un)?(?: mensaje| recado| texto| whatsapp)? (?:a |al )(?:mi |la |el )?\\p{L}{2,}(?: \\p{L}{2,})??),? "
        + "(?<t>(?:ya|voy|estoy|vengo|llego|llegu[eé]|salgo|sal[ií]|hola|buen[oa]s|feliz|felicidades|gracias|perd[oó]n(?:ame)?|te (?:amo|quiero|extra[nñ]o|llamo|espero|aviso|veo|adoro)|nos vemos|c[oó]mo (?:est[aá]s?|vas?|sigues?|le fue|te fue)|d[oó]nde (?:est[aá]s?|andas?)|no (?:puedo|voy|llego|alcanzo|me esperes?))\\b.*)$");
    /** «Escríbele a Nati ya voy» → «…a Nati que ya voy». null si no es eso o ya trae el «que». */
    static String conQue(String o) {
        Matcher m = SIN_QUE.matcher(o.trim()); if (!m.matches() || m.group("a").toLowerCase(java.util.Locale.ROOT).endsWith(" que")) return null;
        return m.group("a") + " que " + m.group("t").replaceFirst("(?i)^((?:ya )?)llegue\\b", "$1llegué").replaceFirst("(?i)^((?:ya )?)sali\\b", "$1salí");
    }
    /** «Los ajustes del celular», «la calculadora de mi teléfono»: la app es ajustes, calculadora. */
    private static String sinCelular(String a) { return a.replaceFirst("(?i)\\s+(?:de mi|del|de este|de el|en el|en mi)\\s+(?:celular|cel|tel[eé]fono|m[oó]vil|aparato|oppo)$", ""); }
    private static String entiende(String texto) {
        String original = Normalizer.normalize(texto == null ? "" : texto, Normalizer.Form.NFC).replaceAll("[¿?¡!]", " ").trim().replaceAll("[.]+$", "").trim();
        // «Nexa, describe…», «oye Nexa abre…», «…por favor»: el saludo y la cortesía no son parte de la orden
        original = original.replaceAll("(?i)^(?:(?:oye|hey|ok|hola)[ ,]+)?nexa[ ,:]+", "").replaceAll("(?i)[ ,]+por favor$", "").replaceAll("(?i)^por favor[ ,]+", "").trim();
        original = pegadas(original);
        // 0.7: «borra todo lo que sabes de mí». Pregunta antes de borrar
        if (Limites.pideBorrarLoMio(original) && !Negacion.dictado(original)) return "[{\"tipo\":\"borrar_datos\"}]";
        String planes = Compra.pide(original);
        if (!planes.isEmpty()) return "[{\"tipo\":\"planes\",\"cual\":\"" + planes + "\"}]";
        // Rutinas: «buenas noches», «cuando diga modo clase, silencia y baja el brillo». Van antes de quitar saludos y
        // muletillas («buenas» es una de ellas) y con la frase entera, porque traen «y» y comas que no son órdenes aparte
        // 0.6.7: «actualízate», «actualiza Nexa», «¿hay una versión nueva?», «instala la actualización»
        // 0.6.8: «¿cuál es el mensaje de hoy?» repite el mensaje del día (lo muestra y lo dice)
        // Con las gafas de Lurveta abiertas: «acércalo», «me puse las tapas», «¿qué tengo al frente?». Sin ellas, null siempre
        String gafas = OrdenGafas.entender(Parecido.llano(original), original);
        if (gafas != null) return "[" + gafas + "]";
        // Lurveta OS como inicio del celular, solo en la versión de prueba. En la pública, null siempre
        String casa = OrdenInicio.entender(Parecido.llano(original));
        if (casa != null) return "[" + casa + "]";
        if (MensajeDia.pide(Parecido.llano(original))) return "[" + paso("mensajedia") + "]";
        // 0.7, lámina 17: «ponte en ámbar», «hoy háblame de ciencia», «ya no más de ánimo»
        String enLurveta = EnLurveta.escribirle(original);
        if (enLurveta != null) return "[" + enLurveta + "]";
        String gusto = Estilo.entender(original);
        if (gusto == null) gusto = MensajeDia.entender(original);
        if (gusto != null) return gusto;
        // 0.6.11: volver a prender lo último que se apagó («vuelve a prenderlo», «déjalo como estaba»); «deshazlo» sigue siendo de los recordatorios
        if (Parecido.llano(original).matches("^(?:no )?(?:vuelve a (?:prender|encender|activar)(?:lo|la)?|"
            + "(?:prende|enciende|activa)(?:lo|la) otra vez|(?:ponlo|ponla|dejalo|dejala) como estaba|como estaba|arregla lo que apagaste|prende lo que apagaste)(?: (?:otra vez|de nuevo|ya|porfa|por favor))*$"))
            return "[" + paso("deshacer") + "]";
        if (Parecido.llano(original).matches("^(?:y )?(?:actualizate|actualizese|actualiza(?:te)?(?: a)? (?:nexa|la app|la aplicacion|tu app|tu aplicacion)|actualizar (?:nexa|la app)|(?:instala|instalame|descarga|descargame|baja|bajame|pon|ponme)(?: la)? (?:actualizacion|version nueva|nueva version|ultima version)(?: de nexa)?|(?:busca|buscar|mira si hay|revisa si hay|hay)(?: alguna| una)? (?:actualizacion(?:es)?|version nueva|nueva version)(?: de nexa)?|(?:quiero |hay que )?actualizar(?:la|te)?|actualizala|ya actualizate)$"))
            return "[" + paso("actualizar") + "]";
        // 0.7, láminas 18 a 20: «hazme una página del ciclo del agua», «un reloj por dentro», «mis gastos en Excel»
        String creacion = Creaciones.entender(original);
        if (creacion != null) return "[" + creacion + "]";
        // 0.7, láminas 13 y 15: su día, una publicación frente a otra, alertas y el informe de la semana. Antes que los números sueltos
        String creador = Creador.entender(original);
        if (creador != null) return "[" + creador + "]";
        // 0.7, lámina 16: «¿qué hago aquí?», «enséñame a cambiar la foto»
        String guia = Guia.entender(original);
        if (guia != null) return guia;
        // 0.7, lámina 13-4: «publica musicor.apk a las 6» y las que quedaron para más tarde. Antes de lo que se programa a una hora
        String luego = Luego.entender(original, relojDePrueba > 0 ? relojDePrueba : System.currentTimeMillis(), zonaDePrueba != null ? zonaDePrueba : java.util.TimeZone.getDefault());
        if (luego != null) return luego;
        // 0.7, lámina 15-4: «pasa mis rutinas a mi otro celular», «trae mis rutinas»
        String pase = Pase.entender(original);
        if (pase != null) return pase;
        // 0.7, lámina 15: «¿cómo me organizo hoy?», «anota de pendiente entregar la portada»
        String dia = Dia.entender(original);
        if (dia != null) return dia;
        // 0.7, lámina 14: «búscame tres portátiles baratos y me avisas»: un encargo largo, que sigue con el celular apagado
        String encargo = Encargos.entender(original);
        if (encargo != null) return "[" + encargo + "]";
        // 0.7: lo que arranca solo («cuando conecte los audífonos, pon mi música»). Va antes de todo lo que mira solo la acción
        String sola = Automaticas.entender(original);
        if (sola != null) return "[" + sola + "]";
        String rutina = Rutinas.entender(Parecido.llano(original), original);
        if (rutina != null) return "[" + rutina + "]";
        // 0.6.7: «a las 11:50 llamar a mamita», «mañana al mediodía escríbele a Nati si ya llegó»: una acción a una hora.
        // Va antes de los mensajes, para que «escríbele a Nati mañana a las 8…» no lo envíe ya ni tome la hora como el nombre
        {
            long ahora0 = relojDePrueba > 0 ? relojDePrueba : System.currentTimeMillis();
            java.util.TimeZone zona0 = zonaDePrueba != null ? zonaDePrueba : java.util.TimeZone.getDefault();
            String prog = Programadas.sobreLoProgramado(Parecido.llano(original), original, ahora0, zona0);
            if (prog != null) return prog;
            prog = Programadas.entender(Parecido.llano(original), original, ahora0, zona0);
            if (prog != null) return "[" + prog + "]";
        }
        // 0.7: lo de Lurveta (números, comentarios, avisos, «ayúdame a publicar»); «publica musica.apk» sigue abajo
        String lur = EnLurveta.entender(original);
        if (lur != null) return "[" + lur + "]";
        // Mensajes dichos como habla la gente («pregúntale a mamita cómo está»): también con la frase entera y sin quitarle
        // muletillas, porque lo que se dicta puede traer «este», «pues» o «y» que sí son parte del mensaje
        String recado = Recados.entender(original);
        if (recado != null) return recado;
        // «Avísame si llega alguna notificación», «¿cuál fue mi última notificación?» (0.6, punto 2)
        String aviso = Avisos.entender(original);
        if (aviso != null) return aviso;
        // 0.6.10: «no veo bien», «ponme la letra más grande», «sube el contraste», «letra normal»
        String lectura = Lectura.entender(original);
        if (lectura != null) return "[" + lectura + "]";
        // «Mira esto», «¿qué moneda es esta?», «y este», «¿qué es esto?»: se mira antes de quitar muletillas, porque «mira» y
        // «esto» son justo lo que dice a dónde mirar (punto 44)
        // 0.6.5: «más despacio», «habla más rápido», «velocidad normal» (antes de quitar muletillas: «rápido» es una de ellas)
        {
            Matcher x = m("(?:(?:habla|hablame|lee|leeme|di|dime|ve|vete|ahora)(?: un poco| un poquito)? )?mas (despacio|lento|despacito|rapido|ligero|deprisa)(?: por favor)?|(?:habla|hablame|lee|leeme) (despacio|lento|rapido|ligero|normal)(?: por favor)?|(?:velocidad|ritmo|voz) (normal)|(?:habla|lee) a (?:la )?velocidad (normal)", llano(original).trim());
            if (x != null) {
                String r = x.group(1) != null ? x.group(1) : x.group(2) != null ? x.group(2) : x.group(3) != null ? x.group(3) : x.group(4);
                return "[" + paso("voz", "ritmo", r.matches("despacio|lento|despacito") ? "menos" : r.equals("normal") ? "normal" : "mas") + "]";
            }
        }
        String mira = mirada(llano(original), limpio(original));
        if (mira != null) return "[" + mira + "]";
        original = hablado(original);
        String todo = llano(original);
        // ¿La frase señala algo que la persona tiene a la mano? («este», «esta», «mi»: se pierde más adelante, al quitar muletillas)
        final boolean senala = llano(texto == null ? "" : texto).matches(".*\\b(?:este|esta|ese|esa|estos|estas|esos|esas|mi|mis)\\b.*");
        if (todo.length() != original.length() || todo.isEmpty()) return null;
        // Publicar un archivo del teléfono en Lurveta: la frase va entera (Nexa la lee en el servidor para armar la ficha)
        if (todo.matches("^(?:publica|publicar|publicame|publicalo)\\b.*") || todo.matches("^(?:sube|subir|subeme)\\b.*\\blurveta\\b.*"))
            return "[" + paso("publicar", "orden", limpio(Normalizer.normalize(texto, Normalizer.Form.NFC)), "archivo", archivoDe(original)) + "]";
        // Emergencia: la orden ENTERA es «ayuda», «auxilio», «socorro» o «emergencia», con o sin «llama a X».
        // «Ayúdame a buscar…» o «necesito ayuda con la tarea» son órdenes normales y no pasan por aquí.
        Matcher sos = SOS.matcher(todo);
        String aQuien = sos.matches() && sos.group(1) != null ? Varias.soloElNombre(original.substring(sos.start(1), sos.end(1)).trim()) : "";
        if (sos.matches()) return "[" + (aQuien.isEmpty() ? paso("emergencia") : paso("emergencia", "contacto", aQuien)) + "]";
        // 0.7.1: «ayuda, me caí» es lo mismo que «ayuda»; «ayúdame» sola se pregunta. Si además cuenta un peligro («…no respira»), va la línea, como siempre
        int socorro = Varias.peligro(texto) != null ? 0 : Socorro.nivel(todo); if (socorro > 0) return "[" + (socorro == 2 ? paso("emergencia") : paso("emergencia", "modo", "pregunta")) + "]";
        // 0.6, punto 41: «responde mis mensajes mientras estoy en el gym», «ya volví», «Nati es mi hermana». La frase va entera
        // 0.7, lámina 13-5: el horario y el trato para cada quien
        String trato = Trato.entender(original, relojDePrueba > 0 ? relojDePrueba : System.currentTimeMillis(), zonaDePrueba != null ? zonaDePrueba : java.util.TimeZone.getDefault());
        if (trato != null) return "[" + trato + "]";
        String ausencia = Ausencia.entender(todo, relojDePrueba > 0 ? relojDePrueba : System.currentTimeMillis(), zonaDePrueba != null ? zonaDePrueba : java.util.TimeZone.getDefault());
        if (ausencia != null) return "[" + ausencia + "]";
        // Recordatorios y citas: la frase va entera, porque trae comas e «y» que no son órdenes aparte («…, recuérdamelo»)
        long ahora = relojDePrueba > 0 ? relojDePrueba : System.currentTimeMillis();
        java.util.TimeZone zona = zonaDePrueba != null ? zonaDePrueba : java.util.TimeZone.getDefault();
        // «Anota este sitio como mi casa» guarda un lugar, no un recordatorio
        String sitio = Lugares.entender(todo, original);
        if (sitio != null && sitio.startsWith("{\"tipo\":\"lugar_guardar\"")) return "[" + sitio + "]";
        String cuido = Codigos.entender(todo);
        if (cuido == null) cuido = Estafas.entender(todo);
        if (cuido != null) return "[" + cuido + "]";
        String rec = Pagos.pagos(todo);
        if (rec == null) rec = Pagos.hecho(todo, original);
        if (rec == null) rec = Recordatorios.agenda(todo, ahora, zona);
        if (rec == null) rec = Recordatorios.quitar(todo, original);
        if (rec == null) rec = Recordatorios.deshacer(todo);
        if (rec == null) { Recordatorios.Pedido pedido = Recordatorios.pedido(todo, original, ahora, zona); if (pedido != null) rec = Recordatorios.paso(pedido); }
        if (rec != null) return "[" + rec + "]";
        List<int[]> trozos = new ArrayList<>();
        Matcher c = CORTE.matcher(todo);
        int ini = 0;
        // Un mensaje de WhatsApp se queda entero: lo que va después de «que diga» no se parte en órdenes
        boolean mensaje = todo.matches(".*\\b(?:" + WA + ")\\b.*") && todo.matches("^(?:envia|enviale|manda|mandale|dile|escribele|avisale|escribe)\\b.*");
        // Una respuesta también se queda entera: «respóndele que ya voy y que me espere» es un solo mensaje
        if (todo.matches("^(?:respondele|respondale|responde|responder|contestale|contestele|contesta|contestar)(?: (?:a|al) .+?)? (?:que diga|diciendo que|diciendo|que|con que) .+")) mensaje = true;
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
            String p, app = null, chatDe = null, chatApp = null, lugar, audio, pp;
            boolean trasWa = !tipos.isEmpty() && tipos.get(tipos.size() - 1).equals("abrir_app") && apps.get(apps.size() - 1) != null && llano(apps.get(apps.size() - 1)).matches("(?:" + WA + ")");
            String bv = Lectura.entender(l);
            if (bv == null) bv = brilloVolumen(l);
            if (bv != null) p = bv;
            // 0.6.1: el registro corto de la escucha, para mandarlo cuando «nexa» no la despierta
            else if (m("(?:copia|copiame|copiar|pasa|pasame|dame|da|manda|mandame|envia|enviame)(?: el)? (?:registro|diario|historial|reporte) (?:de la escucha|del oido|del microfono|de escucha|de lo que oyes)", l) != null) p = paso("diario_escucha");
            // 0.6: «¿me oyes?», «¿por qué no me oyes?»: dice cómo está su oído y la última falla que tuvo
            else if (m("(?:oye |dime |a ver )?(?:(?:si )?me (?:oyes|escuchas|estas (?:oyendo|escuchando))(?: bien| ahora| siempre)?|por que no me (?:oyes|escuchas|oias|escuchabas|respondes|respondias)(?: .+)?|(?:como esta|estado de|revisa|revisame)(?: tu| el| la)? (?:oido|escucha|microfono))", l) != null) p = paso("info", "que", "oido");
            // 0.6, punto 32: el tono del alma, por voz. «Más seria» va corta y sin adornos; «más tierna» vuelve al cariño
            else if (m("(?:se |ponte |habla(?:me)? |hablame |sé |se mas |volve(?:te)? |vuelve a ser )?(?:mas )?seria(?: conmigo)?(?: por favor)?|(?:sin|deja los|quita los) (?:adornos|carino|cariños|carinos)|(?:ve |anda )?al grano", l) != null && !l.matches(".*\\b(?:serie|series)\\b.*")) p = paso("tono", "modo", "seria");
            else if (m("(?:se |ponte |habla(?:me)? |sé |vuelve a ser )?(?:mas )?(?:tierna|carinosa|dulce)(?: conmigo)?(?: por favor)?|(?:con|vuelve el|vuelve al) carino", l) != null) p = paso("tono", "modo", "tierna");
            // 0.6, pantallas 2-5 y 3-4: lo que aprendió de cada persona, contado y olvidado por voz. Todo vive en el teléfono
            else if ((x = m("(?:olvida|olvidate de|borra)(?: que| lo de| como)? (?:a |al )?(.+?) le (?:hablo|hablas|hable|escribo) de (?:tu|usted)", l)) != null
                || (x = m("(?:olvida|olvidate de|borra) como le hablo a (.+)", l)) != null) p = paso("olvidar", "que", "trato", "contacto", x.group(1));
            else if ((x = m("(?:olvida|olvidate de|borra) (?:por (?:cual|que) app le escribo|la app de|por donde le escribo) (?:a |al )?(.+)", l)) != null) p = paso("olvidar", "que", "app", "contacto", x.group(1));
            else if (m("(?:que|cuales cosas|que cosas) (?:has aprendido|aprendiste|sabes|recuerdas|te acuerdas) de mi|que (?:has aprendido|aprendiste) (?:de mi|sobre mi)", l) != null) p = paso("aprendido");
            // 0.6, punto 24: el interruptor de lo privado con el celular bloqueado. Solo sale de aquí, nunca del servidor.
            else if (m("(?:permite|permitir|permiteme|deja|dejame|activa|habilita)(?: que)?(?: (?:leer|leas|leerme|me leas|usar|uses|ver|oir|escuchar))?(?: (?:los|mis|lo|las))? (?:mensajes|privado|cosas privadas)(?: .+)? con (?:el |la |mi )?(?:celular|cel|telefono|movil|pantalla) bloquead[oa]|(?:ya )?no (?:me )?pidas desbloque(?:ar|o)(?: .+)?", l) != null) p = paso("privado", "estado", "encender");
            else if (m("(?:pide|pideme|pida|vuelve a pedir|vuelve a pedirme|exige)(?: siempre)? desbloque(?:ar|o)(?: .+)?|(?:ya )?no (?:leas|me leas|permitas|uses|dejes|muestres)(?: .+)? con (?:el |la |mi )?(?:celular|cel|telefono|movil|pantalla) bloquead[oa]|(?:quita|desactiva|apaga)(?: el permiso (?:de|para))?(?: (?:los|mis|lo|las))? (?:mensajes|privado|cosas privadas) con (?:el |la |mi )?(?:celular|cel|telefono|movil|pantalla) bloquead[oa]", l) != null) p = paso("privado", "estado", "apagar");
            // Emergencia: probarla sin llamar, avisar que fue falsa alarma, y la lista de contactos de emergencia
            else if (m("(?:haz |hagamos |hazme |quiero )?(?:una |un )?(?:prueba|simulacro|ensayo) de (?:la )?emergencia|prueba (?:la|el modo de) emergencia|prueba la ayuda", l) != null) p = paso("emergencia", "modo", "prueba");
            else if (m("(?:es |fue |era )?(?:una )?falsa alarma(?: (?:ya )?estoy bien)?|(?:cancela|cancelar|deten|detener|para|parar|quita) la (?:emergencia|ayuda|alerta)|ya estoy bien(?: falsa alarma)?", l) != null) p = paso("emergencia", "modo", "falsa");
            else if ((x = m("(?:pon|deja|quiero)(?: a)?(?: mi)? (.+?) (?:de primero|de primera|como (?:mi )?(?:contacto )?principal)(?: (?:de|en) (?:la )?emergencia| en(?: mis)? contactos de emergencia)?", l)) != null && l.matches(".*\\b(?:principal|primero|primera)\\b.*") && l.matches(".*\\bemergencia\\b.*|.*\\bcontacto principal\\b.*")) p = paso("emergencia_contacto", "accion", "principal", "contacto", orig(o, x, 1));
            else if ((x = m("(?:agrega|agregame|anade|pon|ponme|guarda|registra|deja)(?: a)?(?: mi)? (.+?) (?:como|de|en|entre|a)(?: uno de)?(?: mi| mis| un| los)? contactos? de (?:emergencia|emergencias)", l)) != null) p = paso("emergencia_contacto", "accion", "agregar", "contacto", orig(o, x, 1));
            else if ((x = m("(?:quita|quitame|elimina|borra|saca)(?: a)?(?: mi)? (.+?) de(?: mis| los)? contactos? de (?:emergencia|emergencias)", l)) != null) p = paso("emergencia_contacto", "accion", "quitar", "contacto", orig(o, x, 1));
            else if (m("(?:llama|llamale|llame|marca|marcale|marque)(?: a| al)?(?: la| el| los| una)? (?:emergencias|linea de emergencias?|numero de emergencias?|policia|ambulancia|bomberos|123|911|112)", l) != null) p = paso("emergencia", "modo", "linea");
            else if (m("(?:dime |muestrame |lee |leeme )?(?:cuales|quienes) son mis contactos de (?:emergencia|emergencias)|(?:dime |muestrame |lee |leeme )?mis contactos de (?:emergencia|emergencias)|a quien(?:es)? (?:llamas|llamarias|le avisas|avisas) en (?:una |caso de )?emergencia|(?:tengo|cuantos) contactos de emergencia(?: tengo)?", l) != null) p = paso("emergencia_contacto", "accion", "lista");
            // Ubicación: «¿dónde estoy?», «mi casa es aquí», «llévame a la casa» (la posición no pasa por el servidor)
            else if ((lugar = Lugares.entender(l, o)) != null) p = lugar;
            // La cámara: de cuánto es un billete, leer un papel y qué hay al frente (no es la pantalla: es lo que está fuera del teléfono).
            // Ojo: a estas reglas la frase llega sin las muletillas, y «este» a mitad de frase es una de ellas («lee este papel» llega «lee papel»).
            else if (m("(?:" + DET + "billete (?:es|sera|esta|si es|si sera) (?:" + FALSO + ")|(?:es|sera|esta) (?:" + FALSO + ") " + DET + "billete|(?:mira|revisa|dime|sabes|puedes saber|puedes decirme) si " + DET + "billete (?:es|esta) (?:" + FALSO + "))", l) != null)
                p = paso("decir", "texto", "No puedo saber si un billete es auténtico: solo leo de cuánto es. Si quieres, pregúntame «¿de cuánto es este billete?».");
            // Su reporte del 23 dic (punto 44): «abre la cámara para ver un billete», «mira con la cámara qué billete tengo».
            // Cualquier frase que hable de un billete, sin pedir un mensaje, una búsqueda o la pantalla, es la cámara en modo
            // billete; y la que nombra la cámara para mirar algo, la cámara al frente. Nunca la pantalla.
            else if (l.matches(".*\\bbilletes?\\b.*") && !l.matches(".*\\b(?:loteria|rifa|chance|avion|vuelo|tren|bus|buses|pasaje|boleto|boleta|entrada|concierto|pasame|pasa|dame|traeme|trae|guarda|guardame|esconde|escondeme|pantalla|envia\\w*|enviale|escribe\\w*|dile|dige|manda\\w*|mensajes?|recuerda\\w*|recordatorio|busca\\w*|google|youtube|whatsapp|guarda\\w*|anota\\w*|compra\\w*|paga\\w*|transfer\\w*)\\b.*")
                && !l.matches(".*\\b(?:" + FALSO + ")\\b.*")) p = paso("camara", "modo", "billete");
            else if (l.matches(".*\\bcamara\\b.*") && l.matches(".*\\b(?:mira\\w*|ve|ver|veas|mirar|describe\\w*|dime|cuentame|que (?:hay|tengo|es|ves|se ve)|al frente|enfrente|delante)\\b.*")
                && !l.matches(".*\\b(?:foto|fotos|selfie|video|graba\\w*|pantalla|lee\\w*|papel|recibo|letra|carta)\\b.*")) p = paso("camara", "modo", "frente");
            else if (m("(?:dime |a ver |oye )?(?:de )?(?:cuanto|cuanta plata|que valor|que denominacion) (?:es|vale|tiene|son) " + DET + "billete(?: que (?:tengo|me dieron)(?: aqui| en la mano)?)?"
                + "|(?:dime |a ver |oye )?(?:de )?que billete (?:es(?: este| ese)?|tengo(?: aqui| en la mano)?|me dieron|me dio)"
                + "|" + DET + "billete (?:de cuanto|cuanto|de que valor|de que denominacion) (?:es|vale)"
                + "|(?:(?:mira|revisa|lee|leeme|identifica|reconoce|dime|mirame|revisame) )?" + DET + "billete(?: que (?:tengo|me dieron)(?: aqui| en la mano)?)?", l) != null) p = paso("camara", "modo", "billete");
            else if (m("(?:lee|leeme|leer|leame)(?: lo que dice(?: en)?)? (?:(?:este|esta|ese|esa|el|la|un|una|mi) )?(?:" + PAPEL + ")(?: que (?:tengo|me dieron|me llego)(?: aqui| en la mano)?)?(?: (?:con|por|usando) la camara)?"
                + "|(?:dime )?que dice(?: en)? (?:(?:este|esta|ese|esa|el|la|mi) )?(?:" + PAPEL + ")(?: que (?:tengo|me dieron|me llego)(?: aqui| en la mano)?)?"
                + "|(?:lee|leeme|leer|leame)(?: (?:esto|eso|algo|un texto|lo que (?:hay|dice|tengo)))? (?:con|por|usando) la camara"
                + "|(?:lee|leeme|leer|leame) (?:lo|esto) que (?:tengo|hay) (?:al frente|en frente|enfrente|en la mano|en mis manos|delante)", l) != null) p = paso("camara", "modo", "leer");
            else if (senala && (x = m("(?:dime |a ver |oye )?de que color (?:es|son) ((?:(?:esta|este|esa|ese|estas|estos|esas|esos|mi|mis) )?(?!pantalla|boton|fondo|letra|icono|app|aplicacion|mensaje|texto|tema).+)", l)) != null)
                p = paso("camara", "modo", "frente", "pregunta", "¿De qué color es " + (x.group(1).matches("(?:esta|este|esa|ese|estas|estos|esas|esos|mi|mis) .+") ? "" : "esto que te muestro: ") + orig(o, x, 1) + "?");
            else if (m("(?:dime |cuentame |a ver |oye |describe |describeme )?(?:que|lo que) (?:es lo que )?(?:tengo|hay|esta|ves|se ve|veo) (?:al frente|en frente|enfrente|delante|frente a mi|delante de mi|en la mano|en mis manos)(?: mio| de mi)?"
                + "|(?:dime |a ver |oye )?que (?:es|sera) (?:esto|eso) que tengo (?:aqui|en la mano|en mis manos|al frente)"
                + "|(?:dime |a ver |oye )?que (?:ves|se ve|hay) (?:con|por|en) la camara"
                + "|(?:(?:mira|ve|vea) )?(?:con|por) la camara|(?:usa|utiliza) la camara"
                + "|(?:mira|usa|abre|prende)(?: (?:con|por))? la camara y (?:dime|cuentame|describe|describeme) (?:que|lo que) (?:ves|hay|tengo(?: al frente)?|se ve)"
                + "|(?:toma|tomale|saca|sacale)(?: una)? foto(?: a (?:esto|eso))? y (?:dime|cuentame|describe|describeme) (?:que|lo que) (?:es|ves|hay|se ve)", l) != null) p = paso("camara", "modo", "frente");
            // Mensajes de WhatsApp y WhatsApp Business, leídos desde sus notificaciones: «¿quién me escribió?», «léeme los
            // mensajes», «léeme lo de mamá», «el siguiente mensaje», «reproduce el audio», «respóndele que ya voy»
            else if ((x = m("(?:(?:dime |mira |revisa )?(?:quien|quienes) me (?:ha |han )?(?:escribio|escrito|escribieron|hablo|hablaron|mando mensajes?|mandaron mensajes?)"
                + "|(?:dime |mira |revisa )?(?:si )?(?:tengo|hay|me llegaron|me han llegado|llegaron|me llego)(?: algun| algunos| un)? (?:mensajes?|whatsapps?|wasaps?)(?: nuevos?| sin leer| pendientes?)?"
                + "|(?:dime )?(?:que|cuantos) (?:mensajes|whatsapps|wasaps) (?:nuevos )?(?:tengo|hay|me llegaron|me han llegado)(?: nuevos| sin leer| pendientes)?"
                + "|me han escrito|me escribio alguien|alguien me (?:escribio|ha escrito)|revisa(?:me)? (?:mis|los) (?:mensajes|whatsapps?|wasaps?))(?: (?:por|en|de|del|al)(?: el)? (" + WA + "))?", l)) != null)
                p = paso("mensajes", "modo", "resumen", "app", appDeMensajes(x.group(1)));
            else if ((x = m("(?:(?:lee|leeme|leer|leame|dime|cuentame|pasa a|pasa al|sigue con|continua con|y) )?(?:el |la )?(?:siguiente|proximo|otro) (?:mensaje|chat|conversacion)", l)) != null) p = paso("mensajes", "modo", "siguiente");
            else if (m("(?:repite|repiteme|repitame|leeme otra vez|lee otra vez|vuelve a leer|vuelve a leerme|vuelveme a leer) (?:el|los|ese|esos|el ultimo|los ultimos) mensajes?", l) != null) p = paso("mensajes", "modo", "repite");
            else if (!hablaDeMensajes(l) && (pp = pantallaParte(l, o)) != null) p = pp;
            else if ((audio = mensajeDicho(l, o)) != null) p = audio;
            else if ((audio = audioDeChat(l, o)) != null) p = todosLosAudios(audio, l);
            else if ((x = m("(?:lee|leeme|leer|leame|dime|cuentame)(?: (?:los|mis|el|todos los|todos mis))?(?: ultimos?| nuevos?)? (?:mensajes?|whatsapps?|wasaps?)(?: nuevos?| sin leer| pendientes?)?(?: que (?:tengo|me llegaron|hay|me han llegado))?(?: (?:por|en|de|del)(?: el)? (" + WA + "))?", l)) != null)
                p = paso("mensajes", "modo", "leer", "app", appDeMensajes(x.group(1)));
            else if ((x = m("(?:lee|leeme|leer|leame|dime|cuentame)(?: el| mi)? (" + WA + ")", l)) != null) p = paso("mensajes", "modo", "leer", "app", appDeMensajes(x.group(1)));
            else if ((x = m("(?:lee|leeme|leer|leame|dime|cuentame) (?:los mensajes|los ultimos mensajes|el mensaje|el ultimo mensaje|lo que (?:me )?(?:escribio|mando|envio|dijo|puso)|lo ultimo|lo|el chat|el whatsapp|el wasap) (?:de |del )?(?:mi )?(.+?)(?: (?:por|en)(?: el)? (" + WA + "))?", l)) != null
                && !x.group(1).matches("(?:aqui|ahi|esto|eso|.*\\bpantalla\\b.*|que dice.*|que hay.*)"))
                p = paso("mensajes", "modo", "leer", "de", orig(o, x, 1), "app", appDeMensajes(x.group(2)));
            else if ((x = m("(?:dime )?que (?:fue lo que )?(?:me )?(?:escribio|mando|respondio|contesto|puso|dijo) (?:mi )?(.+?)(?: (?:por|en)(?: el)? (" + WA + "))?", l)) != null
                && !x.group(1).matches("(?:aqui|ahi|esto|eso|el|la|ese|esa|este|esta)\\b.*"))
                p = paso("mensajes", "modo", "leer", "de", orig(o, x, 1), "app", appDeMensajes(x.group(2)));
            else if ((x = m("(?:respondele|respondale|responde|responder|contestale|contestele|contesta|contestar)(?: (?:a|al) (?:mi )?(.+?))? (?:que diga|diciendo que|diciendo|que|con que|:|,) (.+)", l)) != null)
                p = paso("responder", "de", x.group(1) == null ? null : orig(o, x, 1), "texto", orig(o, x, 2));
            else if ((x = m("(?:respondele|respondale|contestale|contestele)(?: (?:a|al) (?:mi )?(.+))?", l)) != null) p = paso("responder", "de", x.group(1) == null ? null : orig(o, x, 1));
            else if (m("(?:ve |vete |vamos |vuelve |volver |regresa |lleva |llevame |sal |salte )?(?:a |al |a la )?(?:pantalla de )?inicio", l) != null) p = paso("inicio");
            // «Prende el celular», «desbloquea la pantalla»: encender la pantalla y, si se puede, quitar el bloqueo
            else if (m("(?:prende|prender|prendeme|enciende|encender|enciendeme|despierta|activa|desbloquea|desbloquear|desbloqueame)(?: (?:el|la|mi))? (?:celular|cel|telefono|movil|pantalla|equipo)(?: (?:del|de mi) (?:celular|cel|telefono))?", l) != null) p = paso("despertar");
            // Qué sabe hacer: lo cuenta la propia app, de su lista (Capacidades), y no un texto del servidor
            else if (m(CAPACES, l) != null) p = paso("capacidades");
            else if (m("(?:(?:dame|dime|quiero|muestrame|a ver)(?: unos| algunos| los)? )?ejemplos", l) != null) p = paso("capacidades", "modo", "ejemplos");
            // Apagar la PANTALLA es bloquear. Nunca es apagar el celular, aunque la frase termine en «del celular»
            else if (m(SOLO + "(?:bloquea|bloquear|bloqueame|bloquealo|suspende|suspender)(?: (?:el|la|mi))?(?: (?:celular|cel|telefono|movil|pantalla|equipo))?(?: (?:del|de mi) (?:celular|cel|telefono|movil))?" + NADA_MAS, l) != null
                || m(SOLO + "(?:apaga|apagar|apagame|apagues|apagaras|que apagues)" + SOLO2 + "(?: la| mi)? pantalla(?: (?:del|de mi|de el) (?:celular|cel|telefono|movil))?" + NADA_MAS, l) != null
                || m("pantalla apagada|(?:pon|deja)(?: (?:el|mi) (?:celular|telefono))? (?:a dormir|en reposo)|duerme (?:el|la|mi) (?:celular|telefono|pantalla)", l) != null) p = paso("bloquear");
            // Apagar o reiniciar el celular de verdad: solo si la frase lo nombra, y Nexa lo confirma en voz alta antes
            else if ((x = m("(apaga|apagar|apagame|apagalo|reinicia|reiniciar|reiniciame|reinicialo)(?: (?:el|la|mi|este))? (?:celular|cel|telefono|movil|dispositivo|equipo)(?: (?:por completo|del todo|completamente|totalmente|de una vez|ya))?", l)) != null) p = paso("apagar", "modo", x.group(1).startsWith("rein") ? "reiniciar" : "apagar");
            else if (m("(?:apaga|apagalo|apagar|apagate|apagala)", l) != null) p = paso("apagar", "modo", "cual");
            else if (m("(?:abre |muestra |saca )?(?:el )?menu de (?:apagado|encendido)", l) != null) p = paso("apagar", "modo", "menu");
            else if (m(BATERIA + "|(?:cuanta|que|que tanta) carga (?:tengo|tiene|me queda|queda)|(?:esta|se esta) cargando(?: el (?:celular|telefono))?|(?:cuanto|cuanta|que tanto|que tanta) (?:me |le )?queda de (?:pila|bateria|carga)", l) != null) p = paso("info", "que", "bateria");
            else if (m("(?:dime )?(?:que hora es|que horas son|la hora|que hora (?:tienes|tenes|tiene|sera|son)|hora actual)", l) != null) p = paso("info", "que", "hora");
            else if (m("(?:dime )?(?:que dia es(?: hoy)?|que fecha es(?: hoy)?|a que (?:dia|fecha) estamos|la fecha(?: de hoy)?|fecha de hoy|a como estamos(?: hoy)?)", l) != null) p = paso("info", "que", "fecha");
            else if (m(NO_ORDEN + "(?:cuanto|cuanta|que|que tanto|como esta|como va|estado de|dime)(?: .*)? (?:almacenamiento|espacio|memoria)(?: .*)?", l) != null) p = paso("info", "que", "almacenamiento");
            else if (m("(?:dime )?(?:en cuanto|a cuanto|como|cual es|que nivel tiene|en que nivel)(?: esta| es)?(?: el)?(?: nivel (?:de|del))? volumen(?: .*)?", l) != null) p = paso("info", "que", "volumen");
            else if (m("(?:dime si )?(?:estoy conectad[oa](?: a (?:internet|wifi|la red))?|tengo (?:internet|wifi|conexion|datos|senal)|hay (?:internet|wifi|conexion)|a que (?:wifi|red) estoy conectad[oa]|como esta (?:el|la|mi) (?:internet|wifi|conexion|red|senal))", l) != null) p = paso("info", "que", "red");
            else if ((x = m("(enciende|prende|activa|pon|apaga|quita|desactiva)(?:me)?(?: la| el)? (?:linterna|flash)", l)) != null) p = paso("linterna", "estado", x.group(1).matches("apaga|quita|desactiva") ? "apagar" : "encender");
            // La linterna dicha de cualquier forma: siempre directa, nunca por Ajustes ni con preguntas
            else if (!l.matches(".*\\b(?:pantalla|brillo)\\b.*") && (x = m("(?:por favor )?(enciende|encienda|enciendeme|prende|prenda|prendeme|activa|active|activame|pon|ponme|ponga|apaga|apague|apagame|quita|quite|quitame|desactiva|desactive)(?:me|le)?(?: la| el| esa| ese| una)? (?:linterna|flash|luz|lucecita)(?: (?:del|de mi|de este|al|en el|con el) (?:celular|cel|telefono|movil))?(?: (?:por favor|porfa|un momento|un momentico|ya|ahora|que no veo|que no veo nada|que esta oscuro))?", l)) != null)
                p = paso("linterna", "estado", x.group(1).matches("apag.*|quit.*|desactiv.*") ? "apagar" : "encender");
            else if (!l.matches(".*\\b(?:pantalla|brillo)\\b.*") && m("(?:por favor )?(?:alumbra|alumbrame|alumbreme|alumbre|ilumina|iluminame|ilumine|ilumineme|dame luz|deme luz|hazme luz|hagame luz|echame luz|necesito luz|quiero luz|necesito (?:la |una )?linterna|quiero (?:la |una )?linterna|la linterna|linterna)(?: (?:aqui|aca|ahi|por favor|porfa|un momento|un momentico|ya|ahora|con el celular|con la linterna|que no veo|que no veo nada|que esta oscuro))*", l) != null)
                p = paso("linterna", "estado", "encender");
            else if (m("(?:ya no necesito (?:la |mas )?(?:luz|linterna)|ya no alumbres|deja de alumbrar|no alumbres mas|sin linterna)(?: (?:gracias|por favor|porfa))?", l) != null) p = paso("linterna", "estado", "apagar");
            else if ((x = m("(enciende|prende|activa|conecta|apaga|quita|desactiva|desconecta)(?:me)?(?: el| la| los)? (wifi|wi fi|wi-fi|bluetooth|blutu|bluetu)", l)) != null) p = paso("ajuste", "cual", x.group(2).startsWith("w") ? "wifi" : "bluetooth", "estado", x.group(1).matches("apaga|quita|desactiva|desconecta") ? "apagar" : "encender");
            else if ((bv = alarmaDicha(l)) != null) p = bv;
            else if ((bv = aviso(l)) != null) p = bv;
            else if (m("(?:toma|haz|saca)(?:le|me)? (?:una? )?(?:captura|pantallazo|screenshot)(?: (?:de|a) (?:la |mi )?pantalla| (?:de|a) (?:esto|eso))?", l) != null) p = paso("captura");
            // 0.6, punto 40: «foto» es la cámara («captura» y «pantallazo» son la pantalla). «Cámara» a secas la abre.
            else if (m("(?:la )?camara", l) != null) p = paso("abrir_app", "app", "camara");
            else if ((bv = fotoDicha(l)) != null) p = bv;
            else if (m("(?:pausa|pausar|para|deten|pausalo|pausala|paralo|parala|detenlo|detenla|ponle pausa|ponlo en pausa|ponla en pausa)(?: (?:el |la |ese |esa |este |esta )?(?:musica|cancion|video|audio|pelicula|peli))?|(?:apaga|quita|calla) (?:la )?(?:musica|cancion)", l) != null) p = paso("media", "tecla", "pausa");
            else if (m("(?:siguiente|(?:pon |pasa a |pasa al |pasa )?(?:la |el )?(?:siguiente|otra|otro|proxima|proximo|que sigue)(?: cancion| video)?|pasa (?:la|de|esa) cancion|cambia (?:la|de|esa) cancion|otra cancion|otro video)", l) != null) p = paso("media", "tecla", "siguiente");
            else if (m("(?:anterior|(?:pon )?(?:la )?(?:cancion )?anterior|(?:devuelve|devuelvete|devuelveme|regresa|regresame|retrocede|vuelve)(?: a)?(?: la| esa| una)? cancion(?: anterior| de antes)?|la (?:cancion )?de antes)", l) != null) p = paso("media", "tecla", "anterior");
            else if (m("(?:reproduce|reanuda|continua|reanudalo|continualo|dale play|quitale la pausa|sigue reproduciendo)(?: (?:la |el )?(?:musica|video|cancion))?|sigue (?:con )?(?:la|el|esa|ese) (?:musica|video|cancion)", l) != null) p = paso("media", "tecla", "play");
            // Poner un video: «pon videos de gatos en TikTok», «pon el tráiler de Dune en YouTube»
            else if ((x = m("(?:pon|ponme|reproduce|coloca|muestrame|ver|quiero ver|quiero mirar|mirar)(?: (?:el|un|unos|los|algun|algunos))? videos? (?:de |del |sobre )?(.+?)(?: (?:en|por) (youtube|tiktok|tik tok))?", l)) != null) p = paso("video", "texto", orig(o, x, 1), "app", x.group(2));
            else if ((x = m("(?:pon|ponme|reproduce|coloca|muestrame)(?: la cancion| el tema| el video| a)? (.+) (?:en|por) (tiktok|tik tok)", l)) != null) p = paso("video", "texto", orig(o, x, 1), "app", "tiktok");
            // 0.6.3: «pon mi música de Spotify», «ponme mis canciones», «pon mi playlist en Spotify»: sus canciones, no una búsqueda
            else if ((x = m("(?:pon|ponme|reproduce|coloca|dale play a)(?: a sonar)? (?:a )?(?:mi musica|mis canciones(?: favoritas| que me gustan)?|mi playlist|mi lista(?: de canciones| de reproduccion)?|mis favoritas|mis me gusta|las canciones que me gustan|lo que me gusta)(?: (?:de|en|con|por|desde) (" + MUSICA + "))?", l)) != null) { app = x.group(1); p = paso("musica", "mias", "si", "app", app); }
            // «pon música de Spotify» también nombra la app, igual que «en Spotify»: la app nombrada manda siempre
            else if ((x = m("(?:pon|ponme|reproduce|coloca)(?: a sonar)? (?:algo de )?(?:musica|una cancion|canciones)(?: (?:de|en|con|por|desde) (" + MUSICA + "))?", l)) != null) { app = x.group(1); p = paso("musica", "app", app); }
            else if ((x = m("(?:pon|ponme|reproduce|coloca)(?: la cancion| el tema| a)? (.+) (?:en|con|por|desde|de) (" + MUSICA + ")", l)) != null) p = paso("musica", "texto", orig(o, x, 1), "app", x.group(2));
            // La pantalla, como pregunta la gente: «¿qué estoy viendo?», «¿qué dice ahí?», «tradúceme esto», «¿quién me escribió?»
            else if (!l.contains("pantalla") && (x = m("(?:traduce|traduceme|traducir|traducime) (?:esto|eso|aqui|ahi|lo que dice(?: aqui| ahi)?|lo de (?:aqui|ahi))(?: (?:al|a|en) (.+))?", l)) != null) p = paso("pantalla", "modo", "traducir", "idioma", x.group(1) == null ? null : orig(o, x, 1));
            else if ((x = m("(?:dime )?que dice(?: aqui| ahi| esto| eso)? en (espanol|ingles|frances|portugues|aleman|italiano|chino|japones)", l)) != null) p = paso("pantalla", "modo", "traducir", "idioma", x.group(1).equals("espanol") ? null : x.group(1));
            else if ((pp = pantallaParte(l, o)) != null) p = pp;
            else if (m("(?:lee|leeme|leer|leelo|leeme lo)(?: (?:esto|eso|aqui|ahi|lo que dice(?: aqui| ahi)?|lo de (?:aqui|ahi)|lo que (?:hay|sale)(?: aqui| ahi)?))|(?:dime )?que dice (?:aqui|ahi|esto|eso)(?: en (?:la|mi|esta) pantalla)?|(?:lee|leeme) (?:esto|eso) que (?:salio|aparecio|dice|llego)|leelo|leemelo", l) != null) p = paso("pantalla", "modo", "leer");
            else if (m("que (?:puedo|se puede|podria) (?:tocar|hacer|oprimir|presionar|pulsar)(?: aqui| ahi| en (?:esta|la|mi) pantalla)?|que (?:botones|opciones) (?:hay|tengo|aparecen|salen)(?: aqui| ahi| en (?:esta|la|mi) pantalla)?", l) != null) p = paso("pantalla", "modo", "botones");
            else if (m("quien (?:me )?(?:escribio|esta escribiendo|mando (?:esto|eso|el mensaje|ese mensaje)|me llamo)|de quien es (?:este|ese|el|esta|esa|la) (?:mensaje|chat|correo|numero|llamada|notificacion)"
                + "|que (?:es|significa|quiere decir) (?:esto|eso) (?:de|del|que) .+|que (?:me )?(?:dice|quiere decir|significa|es) (?:el|la|este|esta|ese|esa) (?:mensaje|notificacion|aviso|letrero|boton|correo|texto|titulo|error|ventana)(?: .*)?", l) != null) p = paso("pantalla", "modo", "pregunta", "pregunta", limpio(o));
            else if (m("(?:dime |cuentame |a ver |oye )?que (?:es lo que )?(?:estoy viendo|veo|estoy mirando|tengo)(?: aqui| ahi| ahora| abierto| en (?:la|mi|esta) pantalla| en (?:el|mi|este) (?:celular|cel|telefono))?|que hay (?:aqui|ahi)|que es (?:esto|eso)|que (?:me )?(?:salio|aparecio|abrio|paso)(?: aqui| ahi)?"
                + "|en que (?:estoy|ando|app estoy|aplicacion estoy|parte estoy)|donde (?:estoy|ando|quede|estoy metido)|que tengo (?:aqui|abierto)", l) != null) p = paso("pantalla", "modo", "describir");
            // La pantalla, para usar el teléfono solo de oído: describirla, leerla o traducirla
            else if ((x = m("(?:traduce|traduceme|traducir)(?: (?:lo que (?:dice|hay|sale|aparece)(?: en)?|el texto de|todo lo de))?(?: (?:mi|la|esta))? pantalla(?: (?:al|a|en) (.+))?", l)) != null) p = paso("pantalla", "modo", "traducir", "idioma", x.group(1) == null ? null : orig(o, x, 1));
            else if (m("(?:lee|leeme|leer)(?: (?:lo que (?:dice|hay|sale|aparece)(?: ahi| aqui)?(?: en)?|el texto de|todo lo de))?(?: (?:mi|la|esta))? pantalla|que dice(?: en)?(?: (?:mi|la|esta))? pantalla", l) != null) p = paso("pantalla", "modo", "leer");
            else if (m("(?:describe|describeme|describir|explica|explicame|cuentame|dime)(?: (?:lo que (?:hay|ves|se ve|sale|aparece)(?: en)?|que (?:hay|ves|se ve)(?: en)?))?(?: (?:mi|la|esta))? pantalla|que (?:hay|ves|se ve|tengo|aparece|sale)(?: en)?(?: (?:mi|la|esta))? pantalla|en que pantalla estoy|que app (?:es esta|tengo abierta)", l) != null) p = paso("pantalla", "modo", "describir");
            // 0.7: cualquier pregunta sobre lo que hay a la vista: «¿qué cuesta eso en mi pantalla?», «¿cuánto vale lo que estoy viendo?»
            else if (m("(?:(?:dime|cuentame|mira|oye|a ver|sabes) )*(?:y )?(?:de |a |en |por |con )?(?:(?:que|cuanto|cuanta|cuantos|cuantas|cual|cuales|quien|quienes|donde|cuando|como|por que|hay|esta|es|sale|aparece|dice)\\b.{2,90}? (?:(?:aqui |ahi |esto |eso )?(?:en|de) (?:la|mi|esta) pantalla|(?:de |en )?lo que (?:estoy viendo|veo|tengo abierto|tengo a la vista|sale ahi|aparece ahi|hay ahi)|(?:de |en )?(?:esta|esa) (?:pagina|publicacion|foto|imagen|ventana))"
                + "|(?:que precio|cuanto|que|en cuanto|a como)(?: es lo que)? (?:cuesta|vale|sale|esta|tiene|cobran(?: por)?|piden(?: por)?|dan)(?: (?:esto|eso|este|ese|esta|esa))(?: (?:aqui|ahi|de aqui|de ahi))?(?: (?:producto|articulo|cosa|app|juego|celular|camisa|zapato|zapatos))?)", l) != null
                && m(".*\\b(?:brillo|bateria|cuanto lleva|apaga|prende|enciende|bloquea|captura|graba)\\b.*", l) == null) p = paso("pantalla", "modo", "pregunta", "pregunta", limpio(o));
            // Abrir un chat sin escribir ni enviar nada: «entra al chat de mamá», «abre el chat de Juan en WhatsApp Business»
            else if ((x = m("(?:abre|abrir|abreme|entra|entrar|ve|ir|vete|ingresa|metete|muestra|muestrame|busca|buscame)(?: a la| en la| en el| a el| al| la| el| a| en)? (?:chat privado|chat|conversacion)(?: de la| del| de| con)? (?:mi )?(.+?)(?: (?:en|por|de|del) (" + WA + "))?", l)) != null) { chatDe = orig(o, x, 1); chatApp = x.group(2); p = ""; }
            else if ((x = m("(?:abre|abrir|abreme|entra|entrar|ve|vete|ir|ingresa|metete|muestrame)(?: a la| a el| al| el| en el| a| en)? (" + WA + ") (?:de la|del|de|con) (?:mi )?(.+)", l)) != null) { chatDe = orig(o, x, 2); chatApp = x.group(1); p = ""; }
            else if ((x = m("(?:busca|buscame|abre|abreme|entra|muestrame)(?: a| al)? (?:mi )?(.+?) (?:en|por)(?: el)? (" + WA + ")", l)) != null) { chatDe = orig(o, x, 1); chatApp = x.group(2); p = ""; }
            // WhatsApp: «envíale un mensaje a mi mamá por WhatsApp que diga ya voy», «dile a Juan por WhatsApp que llego tarde»
            else if ((x = m("(?:envia(?:le)?|manda(?:le)?|escribe(?:le)?|dile|avisale)(?: un)?(?: mensaje| texto)? a (?:mi )?(.+?) (?:por|en|al|a traves de) (" + WA + ")(?:(?: que diga| diciendo| que dice| y dile que| que|:|,)? (.+))?", l)) != null) p = paso("whatsapp", "contacto", orig(o, x, 1), "app", x.group(2), "texto", x.group(3) == null ? null : conQue(orig(o, x, 3), l));
            else if ((x = m("(?:envia(?:le)?|manda(?:le)?)(?: un)? (?:mensaje (?:de|por) )?(" + WA + ") a (?:mi )?(.+?)(?:(?: que diga| diciendo| que dice|:|,) (.+))?", l)) != null) p = paso("whatsapp", "contacto", orig(o, x, 2), "app", x.group(1), "texto", x.group(3) == null ? null : orig(o, x, 3));
            // «abre WhatsApp y escríbele a mamá que ya voy», y también sin nombrar la app: un mensaje a un contacto va por WhatsApp
            else if ((x = m("(?:envia(?:le)?|manda(?:le)?|escribe(?:le)?|dile|avisale)(?: un)?(?: mensaje| texto| whatsapp)? a (?:mi )?(.+?)(?: que diga| diciendo| que dice| y dile que| que|:|,) (.+)", l)) != null) {
                p = paso("whatsapp", "contacto", orig(o, x, 1), "app", trasWa ? llano(apps.get(apps.size() - 1)) : null, "texto", conQue(orig(o, x, 2), l));
                if (trasWa) { pasos.remove(pasos.size() - 1); tipos.remove(tipos.size() - 1); apps.remove(apps.size() - 1); }
            }
            // Llamadas: «llama a mamá», «llama al 3001234567», «llama a Laura por WhatsApp»
            else if ((x = m("(?:llama|llamar|llamale|llamame|marca|marcale|telefonea|haz(?:le)? una llamada)(?: a| al| a la| a el)? (?:mi )?(.+?)(?: (?:por|en|al|con|a traves de) (" + WA + "))?", l)) != null) p = paso("llamar", "contacto", orig(o, x, 1), "app", x.group(2));
            else if ((x = m("(?:cuelga|colgar|corta|termina|finaliza)(?: la)?(?: llamada)?", l)) != null) p = paso("colgar");
            // Buscar: donde se diga (Google, YouTube, TikTok, Spotify, Play Store, Maps); sin decirlo, en la app que esté abierta o en Google.
            // «busca … en Lurveta» no es de aquí: va a Nexa, que busca en el catálogo y lo cuenta.
            else if (l.matches("(?:busca|buscame|investiga) .+ (?:en|dentro de) lurveta") || l.matches("(?:busca|buscame|investiga) (?:en|dentro de) lurveta .+")) return null;
            // «abre WhatsApp y busca a mamá»: en WhatsApp, buscar a alguien es abrir su chat (y no un estado con su nombre)
            else if (trasWa && (x = m("(?:busca|buscame)(?: a| al| el chat de| la conversacion (?:de|con))? (?:mi )?(.+)", l)) != null) { chatDe = orig(o, x, 1); p = ""; }
            else if ((x = m("(?:busca|buscame|investiga|consulta)(?: en| por)(?: la| el)? (" + SITIOS + ")(?: sobre| acerca de)? (.+)", l)) != null) p = paso("buscar", "texto", orig(o, x, 2), "donde", x.group(1));
            else if ((x = m("(?:busca|buscame|googlea|investiga) (.+?)(?: (?:en|por)(?: la| el)? (" + SITIOS + "))?", l)) != null) p = paso("buscar", "texto", orig(o, x, 1), "donde", x.group(2));
            // «abre Lurveta en Google», «muéstrame arepas en YouTube», «pon recetas en Google»: es buscar eso ahí, no abrir la app
            else if ((x = m("(?:abre|abreme|muestra|muestrame|consulta|mira|pon|ponme|coloca)(?: a| el| la| los| las)? (.+) (?:en|por)(?: la| el)? (" + SITIOS + ")", l)) != null) p = paso("buscar", "texto", orig(o, x, 1), "donde", x.group(2));
            // «pon el primer video que aparezca», «abre el segundo», «ponlo», «ese»: lo que ya está en pantalla, no una búsqueda nueva
            else if ((x = m("(?:" + ELIGE + " )?(?:(?:el|la|al|a la|en el|en la) )?" + ORDINAL + COSA + "(?: (?:que|k) (?:aparezca|aparece|salga|sale|haya|encuentres|te salga|veas))?(?: (?:de la lista|de los resultados|de ahi|de esos|que salga))?", l)) != null) p = paso("elegir", "n", String.valueOf(ordinal(x.group(1))));
            else if (m("(?:ponlo|ponla|ponmelo|ponmela|reproducelo|reproducela|abrelo|abrela|dale a ese|dale a esa|(?:pon|abre|reproduce|toca|elige) (?:ese|esa|eso)|ese|esa|ese mismo|esa misma)" + COSA, l) != null) p = paso("elegir", "n", "1");
            else if (m("(?:atras|vuelve|volver|regresa|vuelve atras|ve atras|devuelvete|devuelve|regresate|echa para atras|para atras|ve para atras)", l) != null) p = paso("atras");
            else if (m("(?:abre |baja )?(?:las )?notificaciones", l) != null) p = paso("notificaciones");
            else if (m("(?:abre )?(?:las )?(?:apps )?recientes", l) != null) p = paso("recientes");
            else if ((x = m("(?:baja|bajar|sube|subir|desliza)(?: (?:hacia |para |a )?(?:la )?(abajo|arriba|izquierda|derecha))?", l)) != null) p = paso("deslizar", "direccion", x.group(1) != null ? x.group(1) : (l.startsWith("sub") ? "arriba" : "abajo"));
            else if ((x = m("espera(?: (\\d{1,2})(?: segundos?)?)?", l)) != null) p = paso("esperar", "ms", String.valueOf(Math.min(x.group(1) == null ? 2 : Integer.parseInt(x.group(1)), 10) * 1000));
            else if (m("(?:envia|enviar|envie|envialo|enviarlo|envielo|enviala|enviaselo|mandalo|mandala|mandaselo|mandelo)(?: (?:el|ese|este) (?:mensaje|texto)| eso| lo que escribi(?:ste)?| lo escrito)?(?: ya| de una)?", l) != null
                || m("(?:manda|mande|mandar) (?:(?:el|ese|este) (?:mensaje|texto)|eso|lo que escribi(?:ste)?|lo escrito)(?: ya| de una)?", l) != null) p = paso("enviar");
            else if ((x = m("(?:abre|abrir|abreme|lanza|inicia) (?:la (?:app|aplicacion) (?:de (?:la |el |los |las )?|del )?|el |la |los |las )?(.+)", l)) != null) { app = sinCelular(orig(o, x, 1)); p = paso("abrir_app", "app", app); }
            else if ((x = m("(?:entra|entrar|ingresa|metete|ve|vete|ir)(?: (?:a|en) (?:la|el|los|las|mis?)| al| a| en)? (?:(?:app|aplicacion) (?:de (?:la |el |los |las )?|del )?)?(.+)", l)) != null) { app = sinCelular(orig(o, x, 1)); p = paso("abrir_app", "app", app); }
            else if ((x = m("(?:toca|tocar|pulsa|presiona|oprime) (?:en |sobre )?(?:el boton |la opcion |el |la )?(.+)", l)) != null) p = paso("tocar", "texto", orig(o, x, 1));
            // «escribe en el chat los amo»: «en el chat» dice dónde, no es parte del mensaje
            else if ((x = m("(?:escribe|escriba|escribir|teclea)(?: (?:en|por) (?:el|este|ese) (?:chat|grupo)| (?:aqui|aca|ahi))? (.+?)(?: (?:en|por) (?:el|este|ese) (?:chat|grupo))?", l)) != null) p = paso("escribir", "texto", orig(o, x, 1));
            // «pon Soda Stereo», sin decir dónde: la app que esté abierta si es de música o video, o la de música del teléfono
            else if ((x = m("(?:pon|ponme|reproduce)(?: la cancion| el tema| a)? (.+)", l)) != null && !l.matches(".*\\b(?:modo|alarma|brillo|volumen|temporizador|celular|telefono|wifi|bluetooth|pantalla|silencio|linterna|datos)\\b.*")) p = paso("musica", "texto", orig(o, x, 1));
            else p = suelta(l);            // último recurso: brillo, volumen o pantalla dichos de otra manera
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
            else if (p.equals("{\"tipo\":\"musica\",\"mias\":\"si\"}") && !tipos.isEmpty() && tipos.get(tipos.size() - 1).equals("abrir_app")) {
                // «abre Spotify y pon mi música»: un solo paso, sus canciones en esa app
                String a0 = apps.get(apps.size() - 1);
                pasos.remove(pasos.size() - 1); tipos.remove(tipos.size() - 1); apps.remove(apps.size() - 1);
                p = paso("musica", "mias", "si", "app", a0);
            }
            // 0.6.4: una orden que habla de un audio, un mensaje o un chat nunca termina en música, video ni YouTube
            if ((p.startsWith("{\"tipo\":\"musica\"") || p.startsWith("{\"tipo\":\"video\"") || (p.startsWith("{\"tipo\":\"buscar\"") && !p.matches(".*\"donde\":\"(?!youtube|tiktok).*"))) && hablaDeMensajes(l) && !pideMedio(l))
                p = paso("mensajes", "modo", "duda");
                        pasos.add(p);
            tipos.add(p.substring(9, p.indexOf('"', 9)));
            apps.add(app);
        }
        return pasos.isEmpty() ? null : "[" + String.join(",", pasos) + "]";
    }
}
