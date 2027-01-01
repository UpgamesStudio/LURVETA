package com.lurveta.nexa;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 0.7: las mismas órdenes, dichas de usted o con cortesía: «hágame el favor y me prende la linterna», «páreme esa canción», «me abre
 * WhatsApp», «¿me regala la hora?», «sería tan amable de llamar a mi mamá». Se pasan a la forma de tú, que es la que Ordenes entiende.
 *
 * Solo se usa cuando la frase tal cual no se entendió, y solo cambia el verbo con que empieza cada orden: lo que se le dice a alguien,
 * una canción o una búsqueda quedan con sus palabras. Java puro.
 */
final class DeUsted {
    private DeUsted() {}

    /** usted (sin tildes) → tú. */
    private static final Map<String, String> V = new LinkedHashMap<>();
    /** infinitivo → tú, y «me abre» → «abre». */
    private static final Map<String, String> INF = new LinkedHashMap<>();
    static {
        // tú, usted, infinitivo
        String[] l = ("abre abra abrir|cierra cierre cerrar|prende prenda prender|enciende encienda encender|apaga apague apagar|sube suba subir|baja baje bajar|pon ponga poner|quita quite quitar|para pare parar|pausa pause pausar|pasa pase pasar|cambia cambie cambiar|sigue siga seguir|"
            + "calla calle callar|vuelve vuelva volver|devuelve devuelva devolver|conecta conecte conectar|desconecta desconecte desconectar|di diga decir|lee lea leer|llama llame llamar|marca marque marcar|escribe escriba escribir|manda mande mandar|envia envie enviar|recuerda recuerde recordar|despierta despierte despertar|"
            + "busca busque buscar|muestra muestre mostrar|toma tome tomar|contesta conteste contestar|responde responda responder|silencia silencie silenciar|cuenta cuente contar|borra borre borrar|elimina elimine eliminar|cancela cancele cancelar|activa active activar|desactiva desactive desactivar|repite repita repetir|"
            + "bloquea bloquee bloquear|desbloquea desbloquee desbloquear|reproduce reproduzca reproducir|toca toque tocar|coloca coloque colocar|da de dar|haz haga hacer|describe describa describir|traduce traduzca traducir|graba grabe grabar|cuelga cuelgue colgar|publica publique publicar|revisa revise revisar|mira mire mirar|ayuda ayude ayudar|adelanta adelante adelantar|agenda agende agendar|guarda guarde guardar|avisa avise avisar|lleva lleve llevar").split("\\|");
        for (String x : l) { String[] v = x.split(" "); V.put(v[1], v[0]); INF.put(v[2], v[0]); }
    }
    /** Un verbo de orden, de tú o de usted y con lo que se le pega («préndame», «avísele»). Sin los que también nombran sitios. */
    static final String ORDEN;
    static { java.util.Set<String> s = new java.util.TreeSet<>(V.keySet()); s.addAll(V.values()); s.removeAll(java.util.Arrays.asList("calle", "calla", "para", "pare", "suba", "da", "de", "di")); ORDEN = "(?:" + String.join("|", s) + ")(?:mel[ao]s?|sel[ao]s?|me|le|les|lo|la|los|las)?|(?:suba|de|di|da|pare|calle)(?:me|le|les|lo|la|los|las)"; }
    /** Otras maneras de pedir lo mismo, pasadas a la que Ordenes entiende. Solo cambia el comienzo o el enganche, nunca lo que se le dice a alguien. */
    static String comun(String t0) {
        if (t0 == null) return null; String t = t0.trim().replaceAll("\\s+", " "), l = Encargos.igual(t); Matcher m; if (l.length() != t.length()) return t0;
        String antes = ""; if ((m = Pattern.compile("^(?:(?:nexa|oye|oiga|parce|por favor|porfa)[ ,]+)+").matcher(l)).find()) { antes = t.substring(0, m.end()); t = t.substring(m.end()); l = l.substring(m.end()); }
        String r = null;
        // «Mándale un mensaje a Nati diciéndole que me espere»
        if ((m = Pattern.compile("^((?:manda|escribe|envia|pon|deja|mande|escriba|envie|ponga|deje)(?:le|les)? (?:un |una )?(?:mensaje|mensajito|whatsapp|nota|texto|recado|razon) (?:a|al|para) \\S+(?: \\S+)?)[ ,]+(?:y )?(?:diciendole|diciendoles|que diga|y dile|y digale|avisandole|contandole)(?= que )").matcher(l)).find()) r = t.substring(0, m.end(1)) + t.substring(m.end());
        else if ((m = Pattern.compile("^(?:llama|llame|marca|marque|marcale|llamame|llameme) (?:por|en|al) (whatsapp|guasap|whatsapp business)(?: de)? (?:a |al )?(?=\\S)").matcher(l)).find()) r = "llama a " + t.substring(m.end()) + " por " + (m.group(1).equals("whatsapp business") ? "WhatsApp Business" : "WhatsApp");
        else if ((m = Pattern.compile("^(?:(?:comunica|comunique|contacta|contacte)me|(?:ponme|poneme|pongame) (?:a hablar|en contacto|en linea|al habla)|(?:pasame|paseme)) con (?:a )?").matcher(l)).find()) r = "llama a " + t.substring(m.end());
        else if ((m = Pattern.compile("^(?:coloca|coloque|echa|eche|suelta|suelte)(?:me|nos|le)? (?=(?:una |un |la |el |algo |otra |mi |mis )?(?:de )?(?:cancion|canciones|musica|tema|salsa|vallenato|reggaeton|reguetón|ranchera|champeta|cumbia|merengue|bachata|playlist|alarma|temporizador|volumen|brillo|algo)\\b)").matcher(l)).find()) r = "ponme " + t.substring(m.end());
        else if ((m = Pattern.compile("^((?:apaga|prende|enciende|quita|activa|desactiva|apague|prenda|quite)(?:me)?) (?:eso|esa vaina|esa cosa|lo) de (?=(?:la|el|los) )").matcher(l)).find()) r = t.substring(0, m.end(1)) + " " + t.substring(m.end());
        else if (l.matches("(?:pon|ponga|ponle|pongale|dale|dele)(?:me)? pausa|quita(?:le|me)? (?:la|esa|esta) (?:musica|bulla)")) r = "pausa la música";
        else if (l.matches("(?:dale|dele|ponle|pongale) play(?: a (?:la|esa) (?:cancion|musica))?|quitale la pausa")) r = "reproduce la música";
        else if (l.matches("(?:que|quien|quienes) me (?:escribieron|han escrito|mandaron|han mandado|ha escrito|escribio)(?: (?:hoy|ahora|ultimamente))?|me (?:han|ha) escrito(?: alguien)?|(?:tengo|hay) (?:algun )?mensajes?(?: nuevos?| por leer| sin leer)?")) r = "tengo mensajes nuevos";
        else if ((m = Pattern.compile("^(?:que|y que) (?:me )?(?:dijo|escribio|contesto|respondio|mando|puso|me dice) (?!ahi|aqui|la |el |los |las |ese|esa|eso|esto|este|esta|usted|tu\\b|nexa)(?=\\S+(?: \\S+)?$)").matcher(l)).find()) r = "léeme el último mensaje de " + t.substring(m.end()).replaceFirst("(?i)^mi ", "");
        else if (l.matches("(?:quita|quite|quitale|saca|saque|desactiva|desactive)(?:me|lo)? (?:el |del |de )?(?:modo )?silencio|(?:ya )?no lo tengas en silencio|ponlo (?:con|en) sonido|ponle sonido|activa el sonido")) r = "pon el volumen al 50";
        else if (l.matches("(?:baja|baje|bajale|sigue bajando|siga bajando|corre|mueve)(?: (?:mas|otro poco|la (?:pagina|pantalla)|mas la pagina))(?: abajo)?|sigue bajando|siga bajando|mas abajo")) r = "desliza hacia abajo";
        else if (l.matches("(?:sube|suba|subele)(?: (?:mas|otro poco|la (?:pagina|pantalla)|mas la pagina))|sigue subiendo|siga subiendo|mas arriba")) r = "desliza hacia arriba";
        // 0.7.2: «métase a los ajustes», «vaya al inicio», «lléveme a la configuración»
        else if ((m = Pattern.compile("^(metase|vaya|vayase|ingrese|entrese)(?= (?:a|al|en) )").matcher(l)).find()) r = (m.group(1).equals("metase") ? "métete" : m.group(1).startsWith("v") ? "ve" : m.group(1).startsWith("i") ? "ingresa" : "entra") + t.substring(m.end());
        else if ((m = Pattern.compile("^(?:(?:llev|muestr|pas|ensen|sac)[ae](?:me|nos)|vamos|(?:quiero|dejame|dejeme) (?:ver|ir|entrar))(?: (?:a|en))?(?: (?:los|las?|mis))? (?=(?:ajustes|configuracion(?:es)?)(?: (?:del?|de mi|de este) (?:celular|cel|telefono|movil|aparato))?$)").matcher(l)).find()) r = "abre los " + t.substring(m.end());
        return r == null ? t0 : antes + r;
    }
    /** ¿Es la forma de usted de un verbo en -ar? Con tilde («apagué») es el pasado. */
    static boolean enAr(String usted) { String tu = V.get(usted); if (tu != null) for (Map.Entry<String, String> e : INF.entrySet()) if (e.getValue().equals(tu)) return e.getKey().endsWith("ar"); return false; }
    private static String una(Map<String, String> m) { return String.join("|", m.keySet()); }
    private static final String CLI = "me|le|les|lo|la|los|las|se|mela|melo|melas|melos|sela|selo";
    private static final Pattern CORTES = Pattern.compile("^(?:(?:oiga|oye|vea|parce|parcero|mano|hermano|mija|ya|bueno|listo|a ver|entonces|pues|nexa|por favor|porfa|porfavor|porfis)[ ,]+)*(?:(?:(?:hagame|hazme|haceme|me hace|me haces|me hiciera|me hicieras|me podria hacer|me puede hacer)(?: el| un)? (?:favor|favorcito|bien)(?:(?: y| de|,)(?= )|(?= ))|(?:seria|serias|eres|es) tan (?:amable|formal|gentil) (?:de|y)|(?:tenga|ten) la (?:amabilidad|bondad) de|si (?:es|fuera) tan amable(?: y|,)?|por favor|porfa)[ ,]+)?");
    private static final Pattern PUEDE = Pattern.compile("^(?:(?:me )?(?:puede|puedes|podria|podrias|podes|quiere|quieres|ayuda a|ayudame a|ayudeme a)|quiero|necesito|quisiera|me gustaria) (" + una(INF) + ")(" + CLI + ")?(?= |$)");
    private static final Pattern INFI = Pattern.compile("^(" + una(INF) + ")(" + CLI + ")?(?= |$)");
    private static final Pattern MANDA = Pattern.compile("^(" + una(V) + ")(" + CLI + ")?(?= |$)");
    /** «Páramela esa canción», «préndemela». */
    private static final Pattern DOBLE = Pattern.compile("^(" + String.join("|", V.values()) + ")(mel[ao]s?)(?= |$)");
    private static final Pattern TUYO = Pattern.compile("^(?:me|nos) (?:(?:lo|la|los|las) )?(abre|cierra|prende|enciende|apaga|sube|baja|pone|quita|para|pausa|pasa|cambia|dice|lee|llama|marca|escribe|manda|envia|recuerda|despierta|busca|muestra|toma|contesta|responde|silencia|cuenta|borra|cancela|activa|desactiva|repite|bloquea|reproduce|coloca|hace|describe|traduce|conecta|agenda|regala|da|colabora con|avisa|lleva)s?(?= |$)");

    /** La misma frase de tú, o igual si no había nada que cambiar. */
    static String aTu(String t0) {
        String t = t0 == null ? "" : t0.replaceAll("[¿?¡!]", "").replaceAll("\\s+", " ").trim(), l = Encargos.igual(t);
        // «Me prende la linterna» puede ser un pedido o un cuento: solo cuenta si la llamaron, lo piden por favor o es una pregunta
        pide.set(Charla.favor(t0 == null ? "" : t0) || l.startsWith("nexa "));
        Matcher m = CORTES.matcher(l); if (m.find() && m.end() > 0 && m.end() < l.length()) { t = t.substring(m.end()); l = l.substring(m.end()); }
        String r = una(t);
        // Más de una cosa: «y me sube el volumen». Si la primera es un recado, una nota o una búsqueda, lo demás es parte de ella
        if (!Pattern.compile("^(?:di|dile|escribe|escribele|manda|mandale|envia|enviale|recuerda|recuerdame|busca|buscame|avisa|agenda|publica|traduce|responde|contesta|contestale)\\b").matcher(Encargos.igual(r)).find()) {
            String[] p = r.split("(?i) y (?=(?:me |nos )?[a-zñáéíóú]+)"); if (p.length > 1 && p.length <= 5) { StringBuilder b = new StringBuilder(p[0]); for (int i = 1; i < p.length; i++) { pide.set(true); b.append(" y ").append(una(p[i])); } r = b.toString(); }
        }
        return r.trim();
    }
    private static final Pattern MOTIVO = Pattern.compile("^(.{4,}?),? (?:que|porque|es que|pues)(?: es que)? (?:me voy|me acuesto|nos vamos|voy a|vamos a|estoy|estamos|ando|esta muy|ya (?:me|voy|esta|es|no|vi|termine|acabe|sali|llegue)|tengo|hay|no (?:se )?(?:oigo|oye|veo|ve|me deja|quiero|puedo)|me (?:duele|molesta|lastima)|(?:el|la) (?:nino|nina|bebe|gente|profe|jefe)) ?.*$");
    /** La orden sin el porqué («apágame el teléfono que me voy a dormir»), o null si no traía uno. */
    static String sinMotivo(String t) { Matcher m = MOTIVO.matcher(Encargos.igual(t)); return m.find() ? t.substring(0, m.end(1)).trim() : null; }
    private static final ThreadLocal<Boolean> pide = new ThreadLocal<>(); private static boolean pide() { return Boolean.TRUE.equals(pide.get()); }
    private static String una(String t) {
        String l = Encargos.igual(t); Matcher m;
        if ((m = PUEDE.matcher(l)).find() || pide() && (m = INFI.matcher(l)).find()) return arma(INF.get(m.group(1)), m.group(2), t.substring(m.end()));
        if ((m = MANDA.matcher(l)).find()) return arma(V.get(m.group(1)), m.group(2), t.substring(m.end()));
        if ((m = DOBLE.matcher(l)).find()) return arma(m.group(1), m.group(2), t.substring(m.end()));
        if (pide() && (m = TUYO.matcher(l)).find()) {
            String v = m.group(1), q = t.substring(m.end()), ql = Encargos.igual(q);
            // «Me llama la atención», «me pone triste», «me escribe Nati», «me recuerda a mi mamá»: es un cuento, no una orden
            if (v.equals("llama") && !ql.startsWith(" a ") || v.matches("abre|cierra") && ql.matches(" (?:(?:el|la|los|las) )?(?:ojos|apetito|corazon|mente|hambre|puertas?|camino)\\b.*") || v.equals("pone") && !ql.matches(" (?:(?:la|el|una?|otra|mi|mis|algo de|esa|ese) )?(?:musica|cancion|alarma|volumen|brillo|temporizador|cronometro|video|playlist|recordatorio|modo|pausa|salsa|vallenato|reggaeton|rancheras?)\\b.*") || v.matches("escribe|manda|envia|contesta|responde") && !ql.matches(" (?:a|un|una|le) .*") || v.equals("recuerda") && ql.matches(" (?:a|al|mucho|tanto|cuando)\\b.*") || v.equals("dice") && !ql.matches(" (?:la hora|que (?:hora|tengo|dia|dice)|como|cuant.*|la fecha|el clima)\\b.*")) return t;
            if (v.equals("pone")) v = "pon"; else if (v.equals("dice")) v = "dime"; else if (v.equals("hace")) v = "haz"; else if (v.matches("regala|da")) { if (!Encargos.igual(q).matches(" (?:la|el) (?:hora|fecha|dia)\\b.*")) return t; v = "dime"; }
            else if (v.equals("recuerda") || v.equals("despierta") || v.equals("avisa") || v.equals("muestra") || v.equals("lee") || v.equals("cuenta")) v += "me";
            return acaba(v + q);
        }
        return acaba(t);
    }
    private static String arma(String tu, String cli, String resto) {
        String c = cli == null ? "" : cli; boolean algo = !resto.trim().isEmpty();
        if (c.equals("se")) c = "te";
        // «Páremela esa canción»: lo que sigue ya dice qué
        if (c.matches("mel[ao]s?|sel[ao]")) c = algo ? "" : c.substring(2);
        if (c.equals("me") && tu.matches("abre|cierra|prende|enciende|apaga|sube|baja|pon|quita|para|pausa|pasa|cambia|llama|silencia|bloquea|conecta|toma") && algo) c = "";
        return acaba(tu + c + resto);
    }
    /** «Súbele a eso que no se oye»: eso que suena. */
    private static String acaba(String t) {
        String l = Encargos.igual(t);
        if (l.matches("(?:sube|subele|dale) (?:a (?:eso|esto|esa vaina|esa cosa)|volumen|mas volumen|duro|bastante|harto|mucho)\\b.*") || l.matches("(?:sube|subele)(?: mas)? que no (?:se )?(?:oye|oigo|escucha|escucho).*")) return "sube el volumen";
        if (l.matches("(?:baja|bajale) a (?:eso|esto|esa vaina|esa cosa|esa bulla)\\b.*") || l.matches("(?:baja|bajale) que (?:esta|suena) muy (?:duro|alto|fuerte).*")) return "baja el volumen";
        if (l.matches("(?:para|pausa|quita|detiene)(?:la|lo)? ?(?:(?:esa|la|esta) (?:cancion|musica|bulla|vaina))?") && !l.equals("para") && !l.equals("quita") && !l.equals("pausa")) return "pausa la música";
        if (l.matches("(?:pasa|cambia)(?:la|lo)|(?:pasa|cambia)(?:la|le)? (?:esa|la|de|a otra|esa) ?cancion|pon(?:me)? otra(?: cancion)?")) return "siguiente canción";
        Matcher p = Pattern.compile("(?:(?:es que )?(?:esa|la|esta|mi) )?pantalla (?:esta|se ve|la veo) (?:muy|demasiado|toda) (clar|brillante|fuerte|encandilad|oscur|apagad|opac)[ao]?,? (?:baja|sube)(?:le|la|me)?(?: .*)?").matcher(l);
        if (p.matches()) return p.group(1).matches("oscur|apagad|opac") ? "sube el brillo" : "baja el brillo";
        if (l.matches("da(?:me)? (?:la )?(?:hora|fecha)")) return l.endsWith("hora") ? "qué hora es" : "qué fecha es hoy";
        if (l.matches("(?:sigue|sigue con) (?:la|esa) (?:cancion|musica)")) return "sigue la música";
        return t;
    }
}
