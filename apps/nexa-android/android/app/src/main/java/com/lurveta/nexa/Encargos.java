package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 0.7, lámina 14: los encargos largos que siguen aunque el celular esté apagado. Aquí se entiende lo que se pide y se arman las piezas
 * que se le repiten a la persona antes de empezar. Java puro.
 *
 * Una pregunta corta («averigua cuánto vale el dólar») NO es un encargo: se contesta ya. Lo es cuando la persona suelta el tema («y me
 * avisas», «mientras duermo», «te encargo») o pide comparar en varios sitios. Al servidor va lo que dijo, no estas piezas.
 */
final class Encargos {
    private Encargos() {}

    static final class E { String orden = "", cab = "Te traigo", trae = ""; final List<String> sean = new ArrayList<>(); }

    /** Sin tildes ni mayúsculas, pero del mismo largo: así lo que se encuentra aquí se corta igual en lo que se dijo. */
    static String igual(String s) {
        StringBuilder b = new StringBuilder(s.length());
        for (int i = 0; i < s.length(); i++) { char c = Character.toLowerCase(s.charAt(i)); int k = "áéíóúüàèìòùñ".indexOf(c); b.append(k < 0 ? c : "aeiouuaeioun".charAt(k)); }
        return b.toString();
    }

    // La gente habla de tú, de usted y con rodeos: «parce búsqueme…», «mira a ver si consigues…», «ve buscándome…», «hágame una vuelta»
    private static final String MUL = "(?:oye|oiga|hey|hola|bueno|listo|ve|vea|mira|mire|parce|parcero|mano|porfa|por favor|nexa|a ver|pues|entonces|ya que (?:estas|andas) ahi|(?:hazme|hagame|haceme|me haces|me hace) (?:un|el) favor(?: y| de|,)?)";
    private static final String FIN = "(?:(?:cuando|apenas|en cuanto|ni bien|al)(?: ya)? (?:acabes?|termines?|acabar|terminar|finalices?|(?:lo |la |los |las )?(?:tengas?|encuentres?|halles?|consigas?)(?: (?:algo|todo|eso|el resultado|la respuesta|listo|list[ao]s?))?|est(?:e|en) list[oa]s?|puedas?|sepas?(?: algo)?))";
    private static final String AMI = "(?:me |nos )?(?:lo |la |los |las )?", LUEGO = "(?:luego|despues|ahi|mas tarde|ahorita|al final|al ratico|" + FIN + ")", ADORNO = "(?: (?:por favor|porfa|porfis|gracias|si|de una|" + LUEGO + "))*[ .!]*$";
    private static final String FUERTE = "(?:avis[ae]n|avisas?|aviseme|avisame|avises?|avisarme|dejas? saber|notificas?|escribes?|vas? (?:avisando|diciendo|contando|mostrando|informando))", FLOJA = "(?:cuent[ae]n|dicen|cuentas?|cuentame|cuentes?|cuenteme|dices?|dime|digame|digas?|muestras?|muestrame|traes?|traeme|pasas?|mandas?|informas?|entregas?|das?|respondes?|haces? un (?:resumen|informe)|resumes?)";
    private static final Pattern COLA_FUERTE = Pattern.compile("[ ,]+(?:y |e )?(?:" + LUEGO + "[ ,]*)?" + AMI + FUERTE + ADORNO);
    private static final Pattern COLA_FIN = Pattern.compile("[ ,]+(?:y |e )?(?:" + AMI + FLOJA + "[^,.]{0,30}? " + FIN + "|" + FIN + "[ ,]*" + AMI + FLOJA + "[^,.]{0,30})[ .!]*$");
    private static final Pattern COLA_FLOJA = Pattern.compile("[ ,]+(?:y |e )?(?:" + LUEGO + "[ ,]*)?(?:me |nos )(?:lo |la |los |las )?" + FLOJA + "(?: (?:por favor|porfa|porfis|gracias|luego|despues|mas tarde|ahorita|que (?:tal|encontraste|encuentras|hay)|lo que (?:encuentres?|encontraste|halles?|haya)|como te fue|(?:cual es )?(?:el|la|lo) (?:mejor|mas \\w+)|el resultado))*[ .!]*$");
    private static final String MIENTRAS = "(?:mientras (?:(?:yo |me |que )*(?:duermo|descanso|trabajo|manejo|estudio|cocino|como|almuerzo|salgo|entreno|bano|voy|llego|tanto|estoy [^,:]{2,24}?|hago [^,:]{2,24}?))|aunque (?:yo |se |me )?(?:apague|apago|cierre|bloquee|quede sin (?:bateria|carga|pila))(?: (?:el |la )?(?:celular|telefono|cel|app|pantalla))?|con el (?:celular|telefono|cel) apagado|(?:con|a) (?:toda la )?calma|sin (?:afan|prisa|apuro)|(?:toda|durante|por|en) la noche|esta noche|en (?:tu|la) casa|en segundo plano|cuando pueda[s]?|cuando tengas? (?:tiempo|un tiempo|un rato|un ratico))";
    private static final Pattern ALREDEDOR = Pattern.compile("(?:^|[ ,]+)" + MIENTRAS + "(?=$|[ ,.:])");
    private static final Pattern MULETILLAS = Pattern.compile("^(?:" + MUL + "[ ,:]+)+");
    private static final Pattern CABEZA = Pattern.compile("^(?:(?:tengo|te tengo|le tengo|te dejo|le dejo|dejo|quiero dejarte|quiero hacerte|quiero darte|te doy|te hago|te pido|le pido|hazme|hagame|haceme|necesito|va)(?: (?:un|este|otro|una|esta|otra))? (?:encargo|encarguito|mandado|vuelta|vueltica|trabajito|trabajo largo|tarea)(?: (?:para ti|largo|aqui))?|(?:te dejo |le dejo |va )?de tarea|tu que tienes tiempo|(?:te|le) encargo(?: (?:que|esto|algo|una cosa))?|encarg(?:ate|uese) de(?: que)?|(?:te|le) quiero encargar(?: que| algo)?|quiero encargarte(?: que| algo)?|encargo|(?:me voy|ya me voy|me toca|voy|salgo) (?:a |pa |para )?(?:dormir|acostar(?:me)?|trabajar|la cama|la calle|estudiar|almorzar|banar(?:me)?|entrenar|al gym|al gimnasio|turno|clase|salir)(?: y)?)[ ,:.]+");
    private static final String DAME = "(?:(?:puedes|podrias|podes|puede|podria|me puedes|me podrias|me puede|quiero que|necesito que|me gustaria que|quisiera que|ayudame a|ayudeme a|me ayud(?:as|a|es|e|en|an) a|ponte a|pongase a|vete a|ve y|vaya y|anda y|dejate|ve|vaya|anda|vete|quedate|dejame|dejeme|deja|vas|te vas|a ver si|si|fijate si|(?:mira|mire|revisa|revise) (?:a ver )?si) )*(?:ir )?(?:me )?(?:lo |eso )?";
    private static final String BUSCA = "(?:bus(?:c|qu)(?!ador|ada)[a-z]{1,9}|encuentr[ae][a-z]{0,4}|encontrar(?:me)?|consig(?:ue|a)[a-z]{0,4}|conseguir(?:me)?|rastre[a-z]{1,6}|hall(?:a|ar|es)(?:me)?)", SABE = "(?:averig[a-z]{1,10}|investig(?!acion|ador)[a-z]{1,10}|indag[a-z]{1,8}|estudi(?:a|ar|es|e)(?:me)?|(?:revis|mir)(?:a|as|ar|es?)(?:me)?(?= (?:cuanto|cuanta|precios|que tan|cual|donde)\\b)|(?:quiero|necesito|quisiera|me gustaria) saber)";
    private static final String BIEN = "(?:(?: (?:bien averiguado|bien|ahi|pues|por ahi|a ver si hay|a ver|eso de|lo de|sobre|acerca de))*)";
    private static final Pattern VERBO = Pattern.compile("^" + DAME + "(?:(?<compara>compar(?!aci|ti)[a-z]{1,9})|(?<cotiza>coti[zc][a-z]{1,7})|(?<busca>" + BUSCA + ")|(?<averigua>" + SABE + ")"
        + "|(?<lista>(?:haz|has|haces?|hagas?|haga|hacer|arma|armas|armar|arme|prepara|preparas|preparar|prepare|dejame|saca|sacas|sacar|saque)(?:me|nos)? (?:un|una|el|la) (?:lista|listado|tabla|cuadro|comparacion|comparativo|investigacion|resumen|informe|busqueda|cotizacion)(?: (?:completa|bien hecha|larga|detallad[oa]))?(?: (?:de|con|sobre))?))" + BIEN + "[ ,:]+");
    /** «Avísame cuando encuentres una moto barata». */
    private static final Pattern AVISA = Pattern.compile("^(?:me )?(?:avisa(?:me|s)?|aviseme|dime|digame) (?:cuando|apenas|en cuanto|si) (?:me )?(?:encuentres?|consigas?|halles?|encuentra|consigue)[ ,:]+");
    // Cosas del propio celular o de Lurveta: eso Nexa lo hace aquí y ahora, no es para la web
    private static final Pattern DE_AQUI = Pattern.compile("^(?:en |a |de |lo de )?(?:el |la |los |las |un |una |unos |unas |estos? |estas? |esos? |esas? |dos |tres )*(?:mis? (?:foto|fotos|archivos?|contactos?|mensajes?|chats?|correos?|calendario|agenda|alarmas?|recordatorios?|celular|telefono|galeria|musica|playlist|publicacion(?:es)?|proyectos?|notas?|notificaciones|citas?|llamadas?)|mensajes|contactos?|whatsapp|spotify|youtube|tiktok|instagram|facebook|cancion(?:es)?|chats?|numero de (?:mi|mam|pap)|volumen|brillo|linterna|lurveta|eso|todo|esto)\\b|^(?:el|la|en la|en el) (?:pantalla|galeria|app|aplicacion|celular|telefono)\\b(?! (?:de|para|con|bueno|barat|mas|que))|\\b(?:en|de) (?:whatsapp|spotify|youtube|tiktok|instagram|facebook|lurveta|la galeria|mi (?:galeria|celular|telefono|correo|agenda|calendario))$|^(?:estos|estas|esos|esas|ese|este|esa|esta)\\b");
    private static final Pattern VARIOS_SITIOS = Pattern.compile("\\ben (?:varias?|varios|diferentes|distint[ao]s|muchas|muchos|todas las|las (?:mejores|principales)|(?:por lo menos |al menos |unas |unos )?(?:tres|cuatro|cinco|seis|siete|ocho|diez|[3-9]|1\\d)) (?:tiendas|paginas|sitios|webs|almacenes|lugares|partes)\\b");
    private static final Pattern CANTIDAD = Pattern.compile("^(?:unos |unas )?(?:dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|quince|veinte|varios|varias|algunos|algunas|[2-9]|[1-4]\\d)\\b");
    // Donde empieza cómo lo quiere
    private static final Pattern COMO = Pattern.compile("[ ,]+(?=(?:(?:que |pero que )(?:no |se |me )*(?:pasen?|valgan?|cuesten?|sean?|tengan?|sirvan?|esten?|queden?|vendan?|traigan?|cubran?|incluyan?|salgan?|superen?)|(?:de |por )?(?:menos|mas) de \\S|por debajo de|(?:de )?hasta \\S|maximo|minimo|entre [^,]{1,28}? y |con |sin |para |cerca (?:de|a)|baratos?\\b|baratas?\\b|economic[oa]s?\\b|usad[oa]s?\\b|nuev[oa]s?\\b|de segunda|gratis\\b|gratuit[oa]s?\\b|buen[oa]s?,? bonit[oa]s|en (?!varias|varios|diferentes|distint|muchas|muchos|todas|las (?:mejores|principales)|(?:tres|cuatro|cinco|seis|siete|ocho|diez|\\d)))) *");

    /** El paso, o null si no es un encargo. */
    static String entender(String original) {
        if (original == null) return null; String t = original.replaceAll("\\s+", " ").trim(), l = igual(t);
        String q = deLosQueHay(l.replaceAll("[¿?¡!.,;:]+", " ").replaceAll("\\s+", " ").trim()); if (q != null) return Ordenes.paso("encargo", "que", q);
        E e = armar(t); return e == null ? null : Ordenes.paso("encargo", "que", "nuevo", "orden", e.orden);
    }

    /** «Búscame si hay entradas y me cuentas»: quiere la respuesta, no que se abra Google. */
    static boolean quiereOir(String original) { String l = igual(original == null ? "" : original.trim()); return COLA_FLOJA.matcher(l).find() || COLA_FUERTE.matcher(l).find(); }

    /** Lo que se dice de los que ya están: cómo van, el resultado, pausar, cancelar. */
    static String deLosQueHay(String l) {
        String en = "(?:(?:el|los|mi|mis|tu|tus|ese|este|esos|un) )?(?:encargos?|encarguitos?|mandados?)", fin = "(?: (?:por favor|porfa|nexa|ya|ahora|que te (?:di|deje|hice|pedi)|que tienes|largos?|de hoy|de ayer|de anoche))*";
        l = l.replaceAll("^(?:(?:oye|hola|bueno|y|nexa) )+", "");
        if (l.matches("(?:te encargo otro|encargame otro|hazme otro encargo|otro encargo|(?:te )?(?:tengo|dejo|quiero (?:dejarte|darte|hacerte)|quiero hacer|voy a (?:dejarte|darte)|puedo (?:dejarte|darte)) (?:un|otro) (?:encargo|encarguito|mandado)(?: para ti)?|(?:te )?(?:quiero|puedo|voy a) encarg(?:ar|arte) (?:algo|otro|otra cosa)|quiero encargarte algo)" + fin)) return "otro";
        if (l.matches("abre(?:me)? " + en + " en (?:la app|nexa)")) return "abrir";
        if (l.matches("(?:(?:como|en que) (?:vas|van|va|te va|te fue|quedo|quedaron|andas)|que (?:paso|hubo|tal)|ya (?:terminaste|acabaste|hiciste|esta|quedo)|cuanto (?:te |le )?falta|por donde vas|en que va|dame razon)(?: (?:con|del?|a|el|en))* " + en + fin)) return "como";
        if (l.matches("(?:muestra(?:me)?|abre(?:me)?|ver|quiero ver|ensena(?:me)?|cuales son|dime|lista(?:me)?|que|cuantos)(?: todos)? " + en + "(?: (?:tienes|hay|tengo|llevo|te he dado|pendientes))*" + fin) || l.equals("tus encargos") || l.equals("mis encargos") || l.equals("encargos")) return "ver";
        if (l.matches("(?:lee(?:me)?|dime|cuentame|dame|muestrame|abre(?:me)?|que (?:encontraste|hallaste|salio|dio|paso)(?: en| con)?)(?: (?:el|los|la|lo))?(?: (?:resultados?|respuesta|tabla|que (?:encontraste|hallaste)))?(?: (?:del?|en|con))? " + en + fin)) return "leer";
        if (l.matches("(?:pausa(?:me)?|pausar|para|frena|deten|detente(?: con)?|aguanta|espera con|deja quieto) " + en + fin)) return "pausar";
        if (l.matches("(?:sigue|siga|continua|reanuda|retoma|vuelve)(?: (?:con|a))? " + en + fin)) return "seguir";
        if (l.matches("(?:cancela(?:me)?|cancelar|quita|anula|olvida|olvidate de|deja|dejalo asi con|ya no hagas|no hagas|no sigas con) " + en + fin)) return "cancelar";
        if (l.matches("(?:borra(?:me)?|elimina|bota)(?: todos)? " + en + fin)) return l.contains("tod") || l.matches(".*\\b(?:mis|los|tus) (?:encargos|encarguitos|mandados)\\b.*") ? "borrar_todos" : "borrar";
        return null;
    }

    /** Lee el encargo. null si no lo es. */
    static E armar(String original) {
        String t = original.replaceAll("[¿?¡!]", "").replaceAll("\\s+", " ").trim(), l = igual(t); boolean suelta = false, floja = false, cabeza = false; Matcher m;
        for (int v = 0; v < 3; v++) {
            boolean otra = false;
            for (Pattern p : new Pattern[] { MULETILLAS, CABEZA }) { m = p.matcher(l); if (m.find() && m.end() < l.length()) { if (p == CABEZA) { suelta = true; cabeza = true; } otra = true; t = t.substring(m.end()); l = l.substring(m.end()); } }
            for (Pattern p : new Pattern[] { COLA_FUERTE, COLA_FIN }) { m = p.matcher(l); if (m.find() && m.start() > 6) { suelta = true; otra = true; t = t.substring(0, m.start()); l = l.substring(0, m.start()); } }
            m = COLA_FLOJA.matcher(l); if (m.find() && m.start() > 6) { floja = true; otra = true; if (l.substring(m.start()).matches(".*\\b(?:luego|despues|mas tarde|al ratico|cuando|apenas)\\b.*")) suelta = true; t = t.substring(0, m.start()); l = l.substring(0, m.start()); }
            m = ALREDEDOR.matcher(l); if (m.find()) { suelta = true; otra = true; t = (t.substring(0, m.start()) + " " + t.substring(m.end())).trim(); l = igual(t); String sin = l.replaceFirst("^[ ,.:]+(?:y )?", ""); t = t.substring(l.length() - sin.length()); l = sin; }
            m = Pattern.compile("[ ,.]+(?:por favor|porfa|porfis|gracias|si)?[ ,.]*$").matcher(l); if (m.find() && m.end() > m.start()) { t = t.substring(0, m.start()); l = l.substring(0, m.start()); }
            if (!otra) break;
        }
        // «Quiero saber cuál es el mejor, compáralos»: lo segundo repite lo mismo
        m = Pattern.compile("[ ,]+(?:y )?(?:comparal[oa]s?|buscal[oa]s?|averigual[oa]|investigal[oa])$").matcher(l); if (m.find()) { t = t.substring(0, m.start()); l = l.substring(0, m.start()); }
        m = AVISA.matcher(l); if (m.find()) { suelta = true; t = "Busca " + t.substring(m.end()); l = "busca " + l.substring(m.end()); }
        m = VERBO.matcher(l); boolean verbo = m.find(); if (!verbo && !(cabeza && l.length() > 0)) return null;
        String o = (verbo ? t.substring(m.end()) : t).trim().replaceFirst("(?i)^(?:unos |unas )(?=(?:dos|tres|cuatro|cinco|seis|siete|ocho|diez|\\d+) )", ""), ol = igual(o); if (ol.length() < 4 || DE_AQUI.matcher(ol).find()) return null;
        boolean compara = verbo && (m.group("compara") != null || m.group("cotiza") != null), lista = verbo && m.group("lista") != null, investiga = verbo && m.group("averigua") != null && m.group("averigua").startsWith("investig") || lista && m.group("lista").matches(".*(?:investigacion|informe|cotizacion|comparativo)\\b.*");
        if (lista && investiga) suelta = true;        // una investigación siempre es un trabajo largo
        boolean sitios = VARIOS_SITIOS.matcher(ol).find();
        // «y me dices» solo suelta el tema si es trabajo de verdad; «averigua a cómo está el dólar y me dices» se contesta ya
        if (!suelta && !(floja && (compara || lista || investiga || CANTIDAD.matcher(ol).find())) && !(sitios && verbo)) return null;
        // Sin verbo de buscar no se adivina: «te encargo a mi hermano» no es para la web
        if (!verbo && !ol.matches("(?:que )?(?:unos |unas )?(?:dos|tres|cuatro|cinco|seis|siete|ocho|diez|\\d+|una lista|una tabla|los precios|el precio|informacion|todo sobre)\\b.*")) return null;
        E e = new E(); e.orden = ""; e.cab = compara ? m.group("cotiza") != null ? "Cotizo" : "Comparo" : lista ? "Hago" : verbo && m.group("averigua") != null ? "Averiguo" : "Te traigo";
        if (lista) { String cual = l.substring(0, m.end()).replaceAll(".*?((?:una? |el |la )(?:lista|listado|tabla|cuadro|comparacion|comparativo|investigacion|resumen|informe|busqueda|cotizacion)\\b.*)", "$1").trim(); int d = l.indexOf(cual); o = t.substring(d < 0 ? m.end() : d); ol = igual(o); }
        // Al servidor va limpio y siempre igual («Buscar…»), con las palabras de la persona en lo que importa
        if (verbo && m.group("averigua") != null && !lista) o = pregunta(o);
        String que = limpia(o); e.orden = !verbo ? mayus(que) : (compara ? m.group("cotiza") != null ? "Cotizar " : "Comparar " : lista ? "Hacer " : m.group("averigua") != null ? "Averiguar " : "Buscar ") + minus(que);
        partir(e, o, ol); return e;
    }
    /** «Averigua que papeles piden»: escrito sin tilde también es pregunta, y así lo lee bien la voz. */
    private static String pregunta(String s) {
        Matcher m = Pattern.compile("^((?:(?:a|de|en|por|para|con|desde|hasta) )?)(que|cual|cuales|cuanto|cuanta|cuantos|cuantas|como|donde|cuando|quien|quienes)(?= )", Pattern.CASE_INSENSITIVE).matcher(s); if (!m.find()) return s;
        String p = m.group(2), v = p.toLowerCase(Locale.ROOT); int i = v.startsWith("quien") ? 3 : v.matches("que|cua.*") ? 2 : 1; if (v.startsWith("cual")) i = 2; char c = p.charAt(i), t = "aeiou".indexOf(c) < 0 ? c : "áéíóú".charAt("aeiou".indexOf(c));
        return s.substring(0, m.start(2)) + p.substring(0, i) + t + p.substring(i + 1) + s.substring(m.end(2));
    }
    private static String limpia(String s) { return s.replaceAll("[ ,.;:]+$", "").replaceAll("^[ ,.;:]+", "").replaceAll("\\s+", " "); }

    private static void partir(E e, String o, String ol) {
        List<Integer> cortes = new ArrayList<>(); Matcher m = COMO.matcher(ol); int minimo = 0; Matcher c = Pattern.compile("^(?:(?:unos|unas|un|una|los|las|el|la|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|\\d+|varios|varias|algunos|algunas) )*\\S+").matcher(ol); if (c.find()) minimo = c.end();
        while (m.find()) if (m.start() >= minimo && (cortes.isEmpty() || m.start() > cortes.get(cortes.size() - 1) + 3)) cortes.add(m.start());
        // «una lista de…» y lo que se averigua van completos: partirlos les quita el sentido
        if (e.cab.equals("Averiguo") || e.cab.equals("Hago")) cortes.clear();
        // «que valga» solo no dice nada: va con lo que sigue
        for (int i = cortes.size() - 2; i >= 0; i--) if (ol.substring(cortes.get(i), cortes.get(i + 1)).matches("[ ,]*(?:pero )?que (?:no |se |me )*\\S+[ ,]*") && !ol.substring(cortes.get(i), cortes.get(i + 1)).matches("[ ,]*que sean? .*")) cortes.remove(i + 1);
        int fin = cortes.isEmpty() ? o.length() : cortes.get(0); e.trae = mayus(plata(limpia(o.substring(0, fin))));
        for (int i = 0; i < cortes.size(); i++) { String s = limpia(o.substring(cortes.get(i), i + 1 < cortes.size() ? cortes.get(i + 1) : o.length())).replaceFirst("(?i)^(?:pero )?que (?:sean? )(?=\\S)", "").replaceFirst("(?i)[ ,]+[ye]$", ""); if (!s.isEmpty()) e.sean.add(mayus(plata(s))); }
        while (e.sean.size() > 3) { String z = e.sean.remove(e.sean.size() - 1); int k = e.sean.size() - 1; e.sean.set(k, e.sean.get(k) + ", " + minus(z)); }
    }

    /** «Cambiar algo»: lo nuevo se suma a la orden, y si es del mismo asunto (el precio, la cantidad) reemplaza la pieza. */
    static E cambiar(String orden, String dicho) {
        E e = armar("te encargo " + minus(orden)); if (e == null) { e = new E(); e.orden = orden; e.trae = orden; }
        String d = limpia(dicho.replaceAll("[¿?¡!]", "")), l = igual(d); Matcher m = Pattern.compile("^(?:(?:no|mejor|pero|ah|bueno|y|que|sean|tambien|agregale|ponle|cambiale|cambia|quiero|solo|solamente|entonces) +)+").matcher(l); String nuevo = m.find() ? d.substring(m.end()) : d; if (nuevo.trim().length() < 2) nuevo = d;
        String nl = igual(nuevo), pieza = mayus(plata(nuevo)); e.orden = limpia(orden) + ". " + mayus(d);
        Matcher n = Pattern.compile("^(dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|\\d{1,2})$").matcher(nl), viejo = Pattern.compile("^(?:dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|\\d{1,2})\\b").matcher(igual(e.trae));
        if (n.matches() && viejo.find()) { e.trae = mayus(nuevo) + e.trae.substring(viejo.end()); return e; }
        boolean precio = DE_PLATA.matcher(nl).find(); if (precio) e.sean.removeIf(x -> DE_PLATA.matcher(igual(x)).find()); e.sean.add(precio ? 0 : e.sean.size(), pieza);
        while (e.sean.size() > 3) e.sean.remove(0); return e;
    }
    private static final Pattern DE_PLATA = Pattern.compile("\\$|millon|\\bmil\\b|pesos|dolares|barat|economic|menos de|mas de|hasta|por debajo|maximo");

    // ── La plata, como se escribe ── (solo para mostrarla; la orden va con las palabras de la persona)
    private static final Map<String, Integer> NUM = new LinkedHashMap<>();
    static { String[] n = "un uno una dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte veinticinco treinta cuarenta cincuenta sesenta setenta ochenta noventa cien ciento doscientos trescientos cuatrocientos quinientos seiscientos setecientos ochocientos novecientos".split(" "); int[] v = { 1, 1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 25, 30, 40, 50, 60, 70, 80, 90, 100, 100, 200, 300, 400, 500, 600, 700, 800, 900 }; for (int i = 0; i < n.length; i++) NUM.put(n[i], v[i]); }
    private static final String N = "(?:\\d+(?:[.,]\\d+)?|" + String.join("|", NUM.keySet()) + ")(?: y (?:uno?|dos|tres|cuatro|cinco|seis|siete|ocho|nueve))?";
    private static final Pattern PLATA = Pattern.compile("\\$? ?\\b(?:(?<mill>" + N + ") mill(?:on|ones)(?<medio> y medio| (?<mil>" + N + ")(?: mil)?)?|(?<solo>" + N + ") mil)(?: (?:de )?(?<pesos>pesos|dolares))?\\b");
    private static double num(String s) { s = s.trim(); if (s.matches("\\d.*")) { String[] p = s.split(" y "); double d = Double.parseDouble(p[0].matches("\\d{1,3}(?:\\.\\d{3})+") ? p[0].replace(".", "") : p[0].replace(',', '.')); return p.length > 1 ? d + NUM.getOrDefault(p[1], 0) : d; } double t = 0; for (String x : s.split(" y ")) t += NUM.getOrDefault(x.trim(), 0); return t; }
    static String plata(String s) {
        Matcher m = PLATA.matcher(igual(s)); StringBuilder b = new StringBuilder(); int de = 0;
        while (m.find()) {
            double v; if (m.group("mill") != null) { v = num(m.group("mill")) * 1e6; if (" y medio".equals(m.group("medio"))) v += 5e5; else if (m.group("mil") != null) { double k = num(m.group("mil")); v += k * 1000; } } else v = num(m.group("solo")) * 1000;
            if (v < 1000 || "dolares".equals(m.group("pesos")) && v < 1000) continue; String n = String.format(Locale.US, "%,d", Math.round(v)).replace(',', '.'); int a = m.start(); while (a < m.end() && s.charAt(a) == ' ') a++;
            b.append(s, de, a).append("dolares".equals(m.group("pesos")) ? "US$" : "$").append(n); de = m.end();
        }
        return b.append(s.substring(de)).toString();
    }

    static String mayus(String s) { s = s == null ? "" : s.trim(); return s.isEmpty() ? s : s.substring(0, 1).toUpperCase(new Locale("es", "CO")) + s.substring(1); }
    private static final Set<String> SIGLAS = new HashSet<>(Arrays.asList("HP", "TV", "IA"));
    static String minus(String s) { s = s == null ? "" : s.trim(); return s.isEmpty() || SIGLAS.contains(s.split(" ")[0]) ? s : s.substring(0, 1).toLowerCase(new Locale("es", "CO")) + s.substring(1); }

    /** Lo que se repite en voz alta antes de empezar. */
    static String repite(E e) {
        StringBuilder b = new StringBuilder(e.cab.equals("Te traigo") ? "Te busco " : e.cab + " ").append(minus(e.trae)); for (int i = 0; i < e.sean.size(); i++) b.append(i == 0 ? " " : ", ").append(minus(e.sean.get(i)));
        return b.append(". Puedes apagar el celular y te aviso. ¿Lo empiezo?").toString();
    }
    /** Por qué no va, si pide plata, bancos o claves. "" si se puede. El servidor lo vuelve a revisar. */
    static String noVa(String orden) {
        String l = igual(orden);
        if (Pattern.compile("\\b(?:y )?(?:lo |la |los |las |me )*(?:compras|compralo|compramelo|compramela|comprame|pagas|pagalo|pagame|transfieres?|transfiereme|consignas?|apuestas?|reservas y pagas)\\b").matcher(l).find() || l.matches("(?:compra|paga|transfiere|consigna|apuesta)(?:me|le)?\\b.*")) return "Comprar, pagar o mover plata lo haces tú. Te puedo traer las opciones con su precio";
        if (l.matches(".*\\b(?:mi|la) (?:clave|contrasena|pin) (?:es|:).*")) return "No me des claves en un encargo. No las necesito";
        return "";
    }

    // ── Lo que trae: la tabla ──
    /** Un CSV en filas. Separa por coma, punto y coma o tabulador, según la primera línea; respeta lo que va entre comillas. */
    static List<String[]> csv(String s) {
        List<String[]> r = new ArrayList<>(); if (s == null) return r; s = s.replace("\uFEFF", "").replace("\r\n", "\n").replace('\r', '\n');
        String una = s.replaceAll("^\\n+", ""); int fin = una.indexOf('\n'); una = fin < 0 ? una : una.substring(0, fin); una = una.replaceAll("\"[^\"]*\"", "");
        char sep = una.indexOf('\t') >= 0 ? '\t' : una.chars().filter(c -> c == ';').count() > una.chars().filter(c -> c == ',').count() ? ';' : ',';
        List<String> f = new ArrayList<>(); StringBuilder b = new StringBuilder(); boolean q = false;
        for (int i = 0; i <= s.length() && r.size() < 200; i++) {
            char c = i < s.length() ? s.charAt(i) : '\n';
            if (q && i < s.length()) { if (c == '"') { if (i + 1 < s.length() && s.charAt(i + 1) == '"') { b.append('"'); i++; } else q = false; } else b.append(c == '\n' ? ' ' : c); continue; }
            if (c == '"' && b.length() == 0) { q = true; continue; }
            if (c == sep || c == '\n') { f.add(b.toString().trim()); b.setLength(0); if (c == '\n') { boolean algo = false; for (String x : f) algo |= !x.isEmpty(); if (algo) r.add(f.toArray(new String[0])); f = new ArrayList<>(); } continue; }
            b.append(c);
        }
        return r;
    }
    /** Las tres columnas que caben en la tarjeta: la primera (qué es), otra que diga algo, y el precio de última. */
    static int[] columnas(List<String[]> filas) {
        if (filas.isEmpty()) return new int[0]; String[] c = filas.get(0); int n = Math.min(c.length, 12), precio = -1;
        for (int i = 1; i < n && precio < 0; i++) if (igual(c[i]).matches(".*\\b(?:precio|valor|costo|cuesta|total|tarifa|mensualidad|arriendo)\\b.*")) precio = i;
        for (int i = 1; i < n && precio < 0; i++) if (filas.size() > 1 && i < filas.get(1).length && filas.get(1)[i].contains("$")) precio = i;
        if (n <= 3) { if (precio < 0 || precio == n - 1) { int[] r = new int[n]; for (int i = 0; i < n; i++) r[i] = i; return r; } int[] r = new int[n]; int k = 0; for (int i = 0; i < n; i++) if (i != precio) r[k++] = i; r[k] = precio; return r; }
        int medio = -1; for (int i = 1; i < n && medio < 0; i++) { if (i == precio || igual(c[i]).matches(".*\\b(?:enlace|link|url|fuente|web|pagina|fecha|nota|notas|observaciones)\\b.*")) continue; int largo = 0; for (int j = 1; j < Math.min(filas.size(), 4); j++) if (i < filas.get(j).length) largo = Math.max(largo, filas.get(j)[i].length()); if (largo > 0 && largo <= 14) medio = i; }
        if (medio < 0) for (int i = 1; i < n && medio < 0; i++) if (i != precio) medio = i;
        if (precio < 0) for (int i = medio + 1; i < n && precio < 0; i++) precio = i;
        return precio < 0 ? new int[] { 0, medio } : new int[] { 0, medio, precio };
    }
    /** La tabla en voz alta: cada fila en una frase corta. */
    static String leida(List<String[]> filas, int hasta) {
        if (filas.size() < 2) return ""; int[] c = columnas(filas); StringBuilder b = new StringBuilder(); int n = Math.min(filas.size() - 1, hasta);
        for (int i = 1; i <= n; i++) { StringBuilder x = new StringBuilder(); for (int k : c) if (k < filas.get(i).length && !filas.get(i)[k].isEmpty()) x.append(x.length() == 0 ? "" : ", ").append(filas.get(i)[k]); b.append(x).append(". "); }
        int quedan = filas.size() - 1 - n; return b.append(quedan > 0 ? quedan == 1 ? "Y hay una más en la tabla. " : "Y hay " + quedan + " más en la tabla. " : "").toString().trim();
    }

    // ── Cómo va, en palabras ──
    /** El título de uno que ya está en el servidor: lo mismo que se repitió al empezar. */
    static String titulo(String orden) { String o = orden == null ? "" : orden.trim(); int p = o.indexOf(". "); E e = armar("te encargo " + minus(p > 0 ? o.substring(0, p) : o)); String t = e == null || e.trae.isEmpty() ? mayus(o) : e.trae; return t.length() > 60 ? t.substring(0, 58).trim() + "…" : t; }
    /** Por qué está en pausa o no salió, dicho para la persona. */
    static String motivo(String estado, String m) {
        m = m == null ? "" : m;
        switch (m) {
            case "PERSONA": return "pausa".equals(estado) ? "Lo pausaste tú." : "Lo cancelaste tú.";
            case "TOPE_MINUTOS": return "Llegó a su tope de tiempo.";
            case "TOPE_CONSULTAS": return "Llegó a su tope de búsquedas.";
            case "TOPE_CENTAVOS": return "Llegó a su tope de trabajo.";
            case "TOPE_DIA": return "Hoy hay mucho trabajo. Mañana sigue solo.";
            case "SIN_PLAN": return "Quedó en pausa porque tu plan ya no trae encargos.";
            case "PERMISO_VENCIDO": return "Te pregunté algo y pasó mucho tiempo.";
            case "SE_CORTO_VARIAS": case "NO_SE_SI_SALIO": return "Se cortó varias veces y preferí parar.";
            default: return "pausa".equals(estado) ? "Está en pausa." : "fallo".equals(estado) ? "No lo logré esta vez." : "";
        }
    }
    static String minutos(double m) { long n = Math.round(m); return n == 1 ? "1 minuto" : n + " minutos"; }
    static String mes(int llevas, int mes) { return mes <= 0 ? "" : "Llevas " + llevas + " de " + mes + " encargos este mes."; }
    static String tope(int minutos) { return "Trabajo hasta " + (minutos > 0 ? minutos : 30) + " minutos y te aviso."; }
    static String topeVoy(int tope, double van) { return "Tope de este encargo: " + tope + " minutos. Van " + Math.max(0, Math.round(van)) + "."; }
    /** De todos los pasos, los tres que se ven: el que acaba de terminar, el que va y el que sigue. */
    static int ventana(int total, int va) { return total <= 3 || va <= 1 ? 0 : Math.min(va - 1, total - 3); }

    // ── «Avísame cuando termines» con uno andando (0.7.1) ──
    private static final String DE_ESTO = "(?: (?:con |de |a |en )?(?:eso|esto|ese|lo mio|todo|(?:el|ese|mi|lo del) (?:encargo|pedido|trabajo|mandado)|lo que te (?:pedi|encargue|dije|mande)(?: (?:hacer|buscar))?|la busqueda))?",
        COLITA = "(?: (?:por favor|porfa|porfavor|nexa|si|bueno|vale|ok|listo|oiste|pues|gracias|mija|amor|parce))*", INICIO_AVISO = "(?:(?:nexa|oye|ey|bueno|listo|dale|ok|okay|vale|y|entonces|ah|perfecto|gracias|pues|eso si|por favor|porfa|recuerda|no se te olvide|acuerdate de) )*",
        AVISAR = "(?:me )?(?:avis(?:a|ame|as|e|eme|ar|arme|anos)|dime|dices|digame|decirme|cuent(?:a|ame|as|eme)|notific(?:a|ame|as|eme)|habl(?:a|ame|as|eme)|grit(?:a|ame)|pasas? la voz|haces? saber|hazme saber|llamas?|llamame|mandas? (?:un )?aviso)",
        CUANDO = "(?:cuando|apenas|en cuanto|al|si|una vez(?: que)?|tan pronto(?: como)?|no mas|ni bien|asi que)",
        ACABA = "(?:(?:ya )?(?:lo |la |los |las )?(?:hayas? |haya )?(?:termin(?:es?|as|ar|ado|en)|acab(?:es?|as|ar|ado|en)|complet(?:es?|ado|ar)|finali[cz](?:es?|ado|ar)|teng(?:as?|an)(?: list[oa]s?)?|encuentr(?:es?|as)(?: algo)?|encontrado|consig(?:as|ues)|hag(?:as?)|hecho|sal(?:ga|e)|quede(?: list[oa])?|este(?: list[oa]| hech[oa])?|estes list[oa]|sepas(?: algo)?|este todo(?: listo)?))";
    private static final Pattern AVISA_AL_TERMINAR = Pattern.compile("^" + INICIO_AVISO + "(?:" + AVISAR + " " + CUANDO + " " + ACABA + DE_ESTO + "|" + CUANDO + " " + ACABA + DE_ESTO + " " + AVISAR + ")" + COLITA + "$"),
        COMO_VA = Pattern.compile("^" + INICIO_AVISO + "(?:(?:que (?:hubo|paso|tal)|y)(?: con)? )?(?:como (?:vas|van?|va eso|vamos|te va|andas)|en que (?:vas|va|andas)|por donde vas|ya (?:casi|mero)|ya (?:lo |la |los |las )?(?:termin(?:aste|o|as)|acab(?:aste|o|as)|hiciste|encontraste|conseguiste|tienes(?: list[oa]s?)?|esta(?: list[oa])?|estuvo|quedo)|(?:te )?falta mucho|cuanto (?:te |le )?falta|(?:todavia|aun) (?:no )?(?:terminas|nada|sigues)|sigues en eso|que has encontrado|dame razon|(?:en que quedo|que paso con|que hubo de))" + DE_ESTO + COLITA + "$");
    /** Con un encargo andando: "avisar" («avísame cuando termines»), "como" («¿ya terminaste?») o "" si habla de otra cosa. */
    static String sobreEste(String t) {
        String l = igual(t == null ? "" : t).replaceAll("[^a-z0-9ñ ]", " ").replaceAll(" +", " ").trim(); if (l.length() > 90) return "";
        return AVISA_AL_TERMINAR.matcher(l).matches() ? "avisar" : COMO_VA.matcher(l).matches() ? "como" : "";
    }
    /** Cuántos minutos después de empezar se vuelve a preguntar con la pantalla apagada: a los 2, 5 y 10, y luego cada 15. */
    static long faltaParaPreguntar(long van) { for (long m : new long[] { 2, 5, 10 }) if (van < m * 60000 - 5000) return Math.max(30000, m * 60000 - van); return 15 * 60000L; }

    // Lo que se contesta a «¿lo empiezo?»
    static boolean esSi(String l) { return !Callar.yaNo(l) && l.matches("(?:(?:si|claro|dale|hazlo|hagale|empieza|empiezalo|empiezala|arranca|ok|okay|listo|de una|adelante|por supuesto|correcto|esta bien|asi es|asi esta bien|perfecto|vale|bueno|hecho|va|sale|encargate|ponte en eso)\\b[ ,]*)+.{0,24}") && !l.matches(".*\\b(?:pero|mejor|cambia|que sean|menos|solo|mas)\\b.*"); }
    static boolean esNo(String l) { return l.matches("(?:no|nada|cancela|cancelar|cancelalo|olvidalo|dejalo|ya no|mejor no|todavia no|ahora no|dejalo asi|no gracias|no lo empieces|no empieces)\\b.{0,20}") && !l.matches(".*\\b(?:que sean|menos de|mejor (?!no)|sino|cambia)\\b.*"); }
    static boolean esCambio(String l) { return l.matches("(?:cambiar? algo|cambialo|cambiale(?: algo)?|quiero cambiar(?:le|lo)?(?: algo)?|corrige(?:lo)?|corregir|editar|edita(?:lo)?|hay que cambiar(?:le|lo)?(?: algo)?|espera,? cambia algo|le falta algo|falta algo)"); }
    /** «Mejor de menos de tres millones», «que sean HP», «y que tengan garantía», «cinco»: corrige lo que se acaba de repetir. */
    static boolean corrige(String l) { return l.matches("(?:no[ ,]+)?(?:pero |ah |bueno |y |mejor |tambien |solo |solamente |agregale |ponle |cambia(?:le)? |que (?:no )?(?:sean?|tengan?|pasen?|valgan?|cuesten?|vengan?|incluyan?|esten?|traigan?|sirvan?)\\b|de (?:menos|mas|hasta|segunda|la marca|marca)\\b|menos de|mas de|hasta |entre |en |con |sin |para |cerca |maximo |minimo |nuev[oa]s?$|usad[oa]s?$|barat[oa]s?$|gratis$|(?:dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|\\d{1,2})$).*"); }
}
