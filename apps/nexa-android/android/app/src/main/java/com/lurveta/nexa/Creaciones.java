package com.lurveta.nexa;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 0.7, láminas 18, 19 y 20: páginas temporales, modelos 3D y documentos que se piden hablando. Aquí se entiende lo que se pide y lo que
 * se dice con una abierta («léemela», «ponle más ejemplos», «ábrelo»). Java puro. Quién puede y qué se hace lo decide el servidor.
 *
 * Regla: solo es una creación si se nombra la cosa (página, modelo 3D, Word, carta, Excel, presentación, PDF…). «Hazme un resumen»
 * o «hazme una lista» se contestan hablando, y «hazme un informe… y me avisas» sigue siendo un encargo.
 */
final class Creaciones {
    private Creaciones() {}
    static final String TIPO = "crear";
    /** Lo que ya hay guardado, «clase|título» y de la más nueva a la más vieja: sirve para saber si «abre el reloj» habla de una de estas. */
    static volatile String[] guardadas = {};

    private static final String MUL = "(?:oye|oiga|hey|hola|bueno|listo|ve|vea|mira|mire|parce|parcero|mano|porfa|porfis|por favor|nexa|a ver|pues|entonces|ay|eh|este|(?:hazme|hagame|haceme|me haces|me hace) (?:un|el) favor(?: y| de|,)?)";
    private static final Pattern MULETILLAS = Pattern.compile("^(?:" + MUL + "[ ,:]+)+");
    private static final Pattern CORTESIA = Pattern.compile("(?:[ ,]+(?:y |e )?(?:por favor|porfa|porfis|gracias|si|pues|parce|(?:me )?(?:avisas?|avise|avisame)(?: (?:cuando|apenas) (?:este|termines?|acabes?|la tengas?|lo tengas?)(?: list[oa])?)?|cuando puedas?|sin afan))+[ .!]*$");
    // «me puedes hacer», «quiero que me hagas», «necesito», «ayúdame a hacer», «será que me arma», «me toca hacer»
    private static final String DAME = "(?:(?:sera que|puedes|podrias|podes|puede|podria|me puedes|me podrias|me puede|me podria|quiero que|necesito que|me gustaria que|quisiera que|quiero|necesito|quisiera|me gustaria|ayudame a|ayudeme a|ayudame con|ayudeme con|me ayud(?:as|a|es|e) (?:a|con)|me toca|tengo que|toca|ve|vaya|vamos a|dejame|dejeme|a ver si|si|me|nos) )*";
    private static final String HAZ = "(?:(?:haz|has|hace|haga|hacer|hagas|haces|crea|cree|crear|crees|creas|arma|arme|armar|armes|armas|genera|genere|generar|generes|prepara|prepare|preparar|prepares|preparas|disena|disene|disenar|disenes|monta|monte|montar|elabora|elabore|elaborar|construye|construya|construir|escribe|escriba|escribir|redacta|redacte|redactar|redactes|saca|saque|sacar|dibuja|dibuje|dibujar|modela|modele|modelar|ponte a hacer|inventa|invente|regala|regale)(?:me|nos|le|les)?(?: ahi| pues| rapido| rapidito)?)";
    private static final String UN = "(?:(?:un|una|unas|unos|otra|otro|el|la|las|mi|mis|algo asi como un|algo asi como una|como un|como una|tipo) )?(?:(?:nueva|nuevo|buena|buen|bonita|bonito|pequena|pequeno|sencilla|sencillo|corta|corto|gran|super|mini) )?";

    private static final String PAGINA = "(?:paginas? (?:de )?(?:web|internet)|paginit[oa]|paginica|pagina|sitio web|sitiecito web|web|landing(?: page)?|minipagina|mini pagina|guia (?:web|interactiva)|explicacion (?:web|con dibujos|visual))(?: (?:temporal|sencilla|bonita|corta|interactiva|bien hecha|bien bonita))*";
    private static final String TRES = "(?:3 ?d|tres ?d|tres de|tridimensional(?:es)?|(?:en )?(?:tres|3) dimensiones)";
    private static final String MODELO = "(?:(?:modelo|modelito|figura|figurita|diseno|dibujo|objeto|pieza|maqueta|animacion|imagen)(?: (?:en|de))? " + TRES + "|maqueta|maquetica|modelo para imprimir|pieza para imprimir)";
    private static final String CARTA = "(?:cart(?:a|ica|ita)(?! de (?:menu|platos|comidas|vinos|bebidas))|hoja de vida|curriculum|curriculo|oficio|derecho de peticion|memorando|circular|acta|contrato|cuenta de cobro|constancia|solicitud|permiso|renuncia|ensayo|trabajo escrito|trabajo para (?:el colegio|la universidad|la u)|autorizacion|certificado|reclamo|queja|tutela)";
    private static final String WORD = "(?:(?:documento|documentico|archivo|escrito|informe|trabajo|reporte|resumen)?(?: ?(?:de|en|del?) )?(?:word|guord|wor|uord)|documento|documentico|" + CARTA + ")";
    private static final String PDF = "(?:(?:documento|archivo|informe|trabajo|reporte|resumen|carta|volante|folleto)?(?: ?(?:de|en) )?(?:pdf|pe de efe|pedeefe)|volante|folleto|plegable|afiche)";
    private static final String EXCEL = "(?:(?:documento|archivo|hoja|tabla|lista|informe|reporte|cuadro|planilla|libro)?(?: ?(?:de|en) )?(?:excel|exel|eccel|exels|excels|ecsel)|hoja de calculo|planilla|(?:tabla|cuadro|hoja|lista|control|registro) (?:de|con|para) (?:mis |los |las |el |la )?(?:gastos|cuentas|ventas|ingresos|deudas|presupuesto|inventario|notas|turnos|horario)|presupuesto|inventario)";
    private static final String PRES = "(?:presentacion|presentacioncita|presentasion|power ?point|pogüer point|pauer point|pawer point|diapositivas?|diapos|laminas|slides|exposicion|expo|(?:presentacion|documento|archivo) (?:de|en) power ?point)";
    // El de archivo dicho de último: «una carta para mi jefe en PDF», «mis notas en Excel»
    private static final Pattern EN = Pattern.compile("[ ,]+(?:en|como|en un|en una|a|en formato) (?:(?:archivo|documento|hoja)(?: de)? )?(?:(?<p>pdf|pe de efe)|(?<w>word|guord)|(?<e>excel|exel|eccel|hoja de calculo)|(?<s>power ?point|diapositivas|presentacion)|(?<w3>pagina web|una pagina|web)|(?<m>" + TRES + "))\\b");
    private static final Pattern PIDE = Pattern.compile("^" + DAME + "(?:" + HAZ + " )?" + UN + "(?:(?<m>" + MODELO + ")|(?<w3>" + PAGINA + ")|(?<s>" + PRES + ")|(?<e>" + EXCEL + ")|(?<p>" + PDF + ")|(?<w>" + WORD + "))(?=$|[ ,:.])");
    private static final Pattern VERBO = Pattern.compile("^" + DAME + HAZ + " ");
    private static final Pattern QUIERE = Pattern.compile("^(?:" + DAME + HAZ + " |(?:(?:quiero|necesito|quisiera|me gustaria|regalame|regaleme|dame|deme|ayudame con|ayudeme con|me ayudas? con|vamos con|me toca|tengo que hacer|toca hacer)(?: tener)? ))");
    // «un reloj por dentro», «muéstrame cómo es un motor por dentro», «un carro en 3D»
    private static final Pattern DENTRO = Pattern.compile("^" + DAME + "(?:" + HAZ + " |(?:muestra|muestre|ensena|ensene|mostrar)(?:me)? |(?:quiero )?ver )?(?:como (?:es|se ve|funciona) )?(?<que>(?:un|una|el|la|mi|los|las|unos|unas) [^,]{2,60}?) (?:por dentro|desarmad[oa]|despiezad[oa]|(?:por|con) (?:sus )?piezas|pieza por pieza)(?=$|[ ,.])");
    // Cosas que se llaman igual y no son esto: las redes, lo que se envía a alguien, lo que se busca o se abre, el celular
    private static final Pattern NO_ES = Pattern.compile("\\b(?:pagina(?: web)? de (?:facebook|instagram|lurveta|inicio|configuracion|ajustes|whatsapp)|captura|pantallazo|foto de (?:la|esta) pagina|nota de voz|solicitud de amistad|pagina (?:siguiente|anterior|\\d+)|documento de identidad|lista de (?:mercado|reproduccion)|cuenta (?:nueva|de (?:correo|gmail|instagram)))\\b");
    private static final Pattern CONECTOR = Pattern.compile("^(?:(?:temporal|web|digital|en 3d|bien (?:bonit|hech|explicad|sencill|chever)[ao]s?|que (?:me |le |nos |se )?(?:expliquen?|muestren?|ensenen?|hablen? (?:de|sobre)|trat[ea]n? (?:de|sobre)|sea (?:de|sobre)|digan?|sirvan? para(?: explicar| ensenar)?|vea[n]?)|explicando(?:me|le)?|mostrando|ensenando|donde (?:se )?(?:explique|muestre|expliques)|sobre|acerca de|para explicar(?:le|les|me)?|para explicar(?:le|les)? a \\S+(?: \\S+)?|con el tema (?:de|del)|del? tema(?: de| del)?|de lo de|para lo de|de como es|con|de|del|al?|:)(?=$|[ ,:]) ?[,:]? ?)+");

    /** El paso, o null si no es de esto. */
    static String entender(String original) {
        if (original == null) return null; String t = original.replaceAll("[¿?¡!]", "").replaceAll("\\s+", " ").trim(), l = Encargos.igual(t);
        Matcher m = MULETILLAS.matcher(l); if (m.find() && m.end() < l.length()) { t = t.substring(m.end()); l = l.substring(m.end()); }
        String de = deLasQueHay(l.replaceAll("[.,;:]+", " ").replaceAll("\\s+", " ").trim(), t); if (de != null) return de;
        String[] n = nueva(t); return n == null ? null : n[1].isEmpty() ? Ordenes.paso(TIPO, "que", "tema", "clase", n[0]) : Ordenes.paso(TIPO, "que", "nueva", "clase", n[0], "pedido", n[1]);
    }

    /** { clase, pedido } si se pide una nueva. El pedido va con las palabras de la persona; vacío si no dijo de qué. */
    static String[] nueva(String t) {
        String l = Encargos.igual(t); if (NO_ES.matcher(l).find()) return null;
        Matcher c = CORTESIA.matcher(l); if (c.find() && c.start() > 4) { t = t.substring(0, c.start()); l = l.substring(0, c.start()); }
        String clase = null; int fin = 0; Matcher p = PIDE.matcher(l), q = QUIERE.matcher(l);
        if (p.find() && q.find()) { clase = p.group("m") != null ? "modelo" : p.group("w3") != null ? "pagina" : p.group("s") != null ? "presentacion" : p.group("e") != null ? "excel" : p.group("p") != null ? "pdf" : "word"; fin = p.end(); }
        Matcher e = EN.matcher(l); boolean en = e.find() && (clase != null || VERBO.matcher(l).find() || l.matches("^(?:pasa|pase|pon|ponga|convierte|convierta|deja|deje|dame|deme|quiero|necesito)(?:me|le)?\\b.*"));
        if (en) { String k = e.group("p") != null ? "pdf" : e.group("w") != null ? "word" : e.group("e") != null ? "excel" : e.group("s") != null ? "presentacion" : e.group("m") != null ? "modelo" : "pagina"; if (clase == null || !"modelo".equals(clase) && !"pagina".equals(clase)) clase = k; }
        // «Mis gastos del mes en Excel y que me sume»: sin verbo, pero dice qué y en qué lo quiere
        if (clase == null && l.matches("(?:mis?|el|la|los|las|un|una|unos|unas) .*") && !l.matches(".*\\b(?:est[ae]n?|tengo|tiene|hay|lleg[oa]\\w*|mand\\w+|envi\\w+|era|es|son|vi|quedo|abri\\w*|sali\\w+|piden?|necesita|archivos?|fotos?|correos?|mensajes?|libros?|foto|video|canal|cancion|pelicula|cine|gafas|serie|abr[ea]|le[ea]|busca\\w*|que (?!me |se |le |sume|tenga|diga|lleve|quede))\\b.*")) { e.reset(); if (e.find() && e.start() > 5) clase = e.group("p") != null ? "pdf" : e.group("w") != null ? "word" : e.group("e") != null ? "excel" : e.group("s") != null ? "presentacion" : e.group("m") != null ? "modelo" : null; if (clase != null) return new String[] { clase, t }; }
        if (clase == null) { Matcher d = DENTRO.matcher(l); if (!d.find() || d.group("que").matches("(?:el|la|mi|los|las) (?:celular|telefono|casa|app|carpeta|galeria|whatsapp|archivos?)")) return null; return new String[] { "modelo", t }; }
        String resto = resto(t, l, fin); String rl = Encargos.igual(resto);
        if (rl.replaceAll("[ ,.:]+", " ").trim().matches("|esto|eso|algo|lo que (?:te )?(?:dije|digo)|ya|ahora|rapido|una|un|(?:para|pa) (?:mi|el|la)|nuev[ao]|bonit[ao]|temporal")) return new String[] { clase, "" };
        return new String[] { clase, t };
    }
    /** Lo que queda al quitar «hazme una página de…». */
    private static String resto(String t, String l, int fin) {
        if (fin == 0) { Matcher v = VERBO.matcher(l); if (v.find()) fin = v.end(); else { Matcher w = Pattern.compile("^(?:pasa|pase|pon|ponga|convierte|convierta|deja|deje|dame|deme|quiero|necesito)(?:me|le)? ").matcher(l); if (w.find()) fin = w.end(); } }
        String r = t.substring(Math.min(fin, t.length())).replaceFirst("^[ ,:.]+", ""), rl = Encargos.igual(r); boolean del = rl.startsWith("del ") || rl.startsWith("al ");
        Matcher k = CONECTOR.matcher(rl); if (k.find()) { String g = rl.substring(0, Math.min(k.end(), rl.length())); r = r.substring(Math.min(k.end(), r.length())); if (del || g.trim().endsWith(" del") || g.trim().equals("del")) r = "el " + r; }
        Matcher e = EN.matcher(Encargos.igual(r)); if (e.find() && e.end() >= r.length() - 1) r = r.substring(0, e.start());
        return r.trim();
    }
    /** Lo que se le muestra a la persona bajo «Me pediste»: sin el «hazme una página de…». */
    static String tema(String pedido) {
        String t = pedido == null ? "" : pedido.trim(), l = Encargos.igual(t); Matcher m = MULETILLAS.matcher(l); if (m.find() && m.end() < l.length()) { t = t.substring(m.end()); l = l.substring(m.end()); }
        Matcher p = PIDE.matcher(l); int fin = p.find() ? p.end() : 0;
        // En una carta o un contrato, qué es forma parte de lo pedido: «Carta para mi jefe»
        if (fin > 0 && p.group("w") != null && !p.group("w").matches(".*(?:word|guord|wor|uord|documento|documentico)")) fin = p.start("w"); else if (fin > 0 && p.group("e") != null && !p.group("e").matches(".*(?:excel|exel|eccel|exels|excels|ecsel|calculo)")) fin = p.start("e");
        String r = resto(t, l, fin); return Encargos.mayus(r.isEmpty() ? t : r);
    }

    // ── Las que ya hay ──
    private static final String COSA = "(?:pagina(?: web)?|paginita|modelo(?: (?:en )?3 ?d)?|documentos?|carta|excel|word|pdf|presentacion|diapositivas|archivo)";
    private static final String MIAS = "(?:mis? |tus? )(?:ultim[ao]s? )?(?:creaci(?:on|ones)|cosas creadas|paginas?(?: web)?|modelos?(?: (?:en )?3 ?d)?|documentos? (?:hechos|creados|de nexa))";
    private static final String HICISTE = "(?: (?:que (?:me )?(?:hiciste|creaste|armaste|hizo|te pedi|le pedi|estas haciendo|hicimos)|de (?:ahorita|hace rato|ayer|antes|recien|hoy)))";
    /** «¿Qué tengo guardado?», «abre la página del agua», «borra el Excel de los gastos», «¿cómo va la página?». */
    private static String deLasQueHay(String l, String t) {
        if (l.matches("(?:que|cuales|cuantas?) (?:cosas )?(?:tengo|hay|tienes|me tienes|me has|he) (?:guardad[oa]s?|cread[oa]s?|hech[oa]s?)(?: (?:ahi|en nexa|contigo))?|(?:que|cuales|cuantas?|cuantos?) (?:paginas|modelos(?: 3d)?|creaciones|documentos) (?:tengo|hay|me has hecho|he hecho|llevo)(?: guardad[oa]s)?|que (?:me )?has (?:creado|hecho)(?: para mi)?|(?:(?:muestra|muestre|abre|abra|ver|quiero ver|ensena|dime|dame|lista)(?:me)? )?(?:todas |todos )?" + MIAS.replace("mis? |tus? ", "mis |tus |las |los ").replace("pagina", "pagina").replace("paginas?", "paginas").replace("modelos?", "modelos").replace("documentos?", "documentos").replace("creaci(?:on|ones)", "creaciones"))) return Ordenes.paso(TIPO, "que", "ver");
        if (l.matches("(?:como|en que) (?:va|vas|quedo|van)(?: (?:con|con el|con la))? (?:el|la|mi|lo de la|lo del) " + COSA + HICISTE + "?(?: que te pedi)?|ya (?:esta|termino|terminaste|quedo|acabaste)(?: list[oa])?(?: con)? (?:el|la|mi) " + COSA + HICISTE + "?|(?:falta mucho|cuanto falta) (?:para|con) (?:el|la|mi) " + COSA)) return Ordenes.paso(TIPO, "que", "como");
        if (l.matches("(?:cancela|ya no hagas|no hagas|deja de hacer|para) (?:el|la|mi|esa|ese) " + COSA + "|ya no quiero (?:el|la) " + COSA)) return Ordenes.paso(TIPO, "que", "cancelar", "cual", l);
        if (l.matches("(?:borra|elimina|bota|quita)(?:me)? (?:todas? |todos? )?(?:las |los |mis |tus )(?:creaciones|paginas(?: web)?|modelos 3 ?d)(?: guardadas)?|borra todo lo que (?:me )?has creado")) return Ordenes.paso(TIPO, "que", "borrar_todas");
        Matcher m = Pattern.compile("^(?<v>abre|abra|abreme|muestra|muestrame|muestreme|ver|quiero ver|vuelve a abrir|vuelve a|lee|leeme|leame|corrige|corregir|corrigele|cambia|cambiale|borra|borrame|elimina|bota|comparte|comparteme|compartir|envia|enviame|manda|guarda|guardame|descarga|cierra|deshaz) (?:a |en )?(?<a>el|la|los|las|mi|tu|lo) (?<r>.+)$").matcher(l);
        if (!m.matches()) return null; String r = m.group("r"), v = m.group("v"), a = m.group("a"); boolean enlace = r.matches("enlace|link") || r.matches("(?:enlace|link) de(?:l| la| mi)? .*") && (r.matches(".* " + COSA + "\\b.*") || cual(r, 2) >= 0);
        boolean mia = a.matches("mi|tu") && r.matches(COSA + "(?: .*)?") && !r.matches("documento de identidad.*|archivos?\\b.*") || r.matches(COSA + HICISTE + "(?: .*)?") || r.matches("(?:ultim[oa] )" + COSA + ".*");
        // «Abre la página de Lurveta» es otra cosa: sin decir «mi» ni «que hiciste», tiene que parecerse al título de una guardada
        if (!mia && !enlace && cual(r, 2) < 0) return null; if (enlace && guardadas.length == 0) return null;
        String que = v.matches("abre|abra|abreme|muestra.*|muestreme|ver|quiero ver|vuelve.*") ? "abrir" : v.matches("lee.*|lea.*") ? "leer" : v.matches("corri.*|corre.*|cambia.*") ? "corregir" : v.matches("borra.*|elimina|bota") ? "borrar" : v.matches("compart.*") ? "compartir" : v.matches("envia.*|manda") ? "enviar" : v.matches("guarda.*|descarga") ? "guardar" : v.equals("deshaz") ? "deshacer" : enlace ? "cerrar_enlace" : null;
        if (que == null || r.contains(" a las ") || que.equals("cerrar_enlace") && !v.equals("cierra")) return null;
        String cambio = ""; if (que.equals("corregir")) { Matcher k = Pattern.compile("(?:,|:| y )\\s*(.{3,})$").matcher(t); if (k.find()) cambio = k.group(1); }
        return Ordenes.paso(TIPO, "que", que, "cual", r, "cambio", cambio);
    }
    /** De qué clase habla: «mi página» → pagina; vacío si no la nombra. Para borrar o enviar, nunca se toma una de otra clase. */
    static String claseDe(String dicho) { String l = " " + Encargos.igual(dicho == null ? "" : dicho).replaceAll("[^a-z0-9 ]", " ") + " "; return l.matches(".*\\bpaginas?\\b.*") ? "pagina" : l.matches(".*\\b(?:modelo|3d)\\b.*") ? "modelo" : l.contains(" excel ") ? "excel" : l.contains(" pdf ") ? "pdf" : l.matches(".*\\b(?:carta|word)\\b.*") ? "word" : l.matches(".*\\b(?:presentacion|diapositivas)\\b.*") ? "presentacion" : ""; }
    /** Cuál de las guardadas se nombra (su puesto), o -1. `minimo`: puntos que hacen falta (2: una palabra del título). */
    static int cual(String dicho, int minimo) { return cual(dicho, minimo, guardadas); }
    static int cual(String dicho, int minimo, String[] g) {
        String l = " " + Encargos.igual(dicho == null ? "" : dicho).replaceAll("[^a-z0-9 ]", " ") + " "; int mejor = -1, pts = minimo - 1;
        String clase = claseDe(l);
        for (int i = 0; i < g.length; i++) {
            int k = g[i].indexOf('|'); String c = g[i].substring(0, Math.max(0, k)); int n = 0; if (!clase.isEmpty() && !clase.equals(c)) continue; if (!clase.isEmpty()) n = 1;
            for (String w : Encargos.igual(g[i].substring(k + 1)).split("[^a-z0-9]+")) if (w.length() > 3 && !w.matches("para|como|sobre|desde|entre|pagina|modelo|carta|documento") && l.contains(" " + (w.length() > 5 ? w.substring(0, w.length() - 1) : w))) n += 2;
            if (n > pts) { pts = n; mejor = i; }
        }
        if (mejor < 0 && minimo <= 1 && g.length > 0) { Matcher o = Pattern.compile("\\b(?:(primer[ao]?|1|uno)|(segund[ao]|2|dos)|(tercer[ao]?|3|tres)|(cuart[ao]|4|cuatro)|(ultim[ao]|mas reciente))\\b").matcher(l); if (o.find()) { int n = o.group(1) != null || o.group(5) != null ? 0 : o.group(2) != null ? 1 : o.group(3) != null ? 2 : 3; if (n < g.length) return n; } }
        return mejor;
    }

    // ── Con una abierta ──
    static boolean documento(String clase) { return clase.matches("word|pdf|excel|presentacion"); }
    private static final String LA = "(?:l[oa]s?|esta|este|eso|esa|ese)?";
    /**
     * Lo que se dice con una abierta: { qué, dato } o null si es una orden que no tiene que ver. `piezas`: los nombres del modelo.
     * qué: leer, corregir, deshacer, bien, compartir, cerrar_enlace, guardar, enviar, archivo, ensayar, sigue, atras, repite, abrir_piezas,
     * cerrar_piezas, girar, pieza, borrar, cerrar, nueva, tema.
     */
    static String[] sobre(String dicho, String clase, String[] piezas) {
        String t = (dicho == null ? "" : dicho).replaceAll("[¿?¡!]", "").replaceAll("\\s+", " ").trim(), l = Encargos.igual(t); Matcher m = MULETILLAS.matcher(l); if (m.find() && m.end() < l.length()) { t = t.substring(m.end()); l = l.substring(m.end()); }
        Matcher c = Pattern.compile("(?:[ ,]+(?:por favor|porfa|porfis|gracias|pues|parce))+[ .]*$").matcher(l); if (c.find() && c.start() > 0) { t = t.substring(0, c.start()); l = l.substring(0, c.start()); } l = l.replaceAll("[ .,]+$", ""); String s = l.replaceAll("[,.:;]+", " ").replaceAll("\\s+", " ").trim(); boolean modelo = "modelo".equals(clase);
        if (s.matches("(?:si )?(?:(?:lee|lea)(?:me|nos)?" + LA + "(?: tod[oa])?(?: (?:completa?o?|enter[oa]|otra vez|de nuevo|en voz alta))?|que dice|cuentame(?: que dice| de que trata)?|describe(?:me)?" + LA + "|describel[oa]|descripcion|como quedo|que tiene|(?:que|cuantas) (?:piezas|partes) (?:tiene|son|hay)|explicame(?:l[oa])?)")) return r("leer", "");
        if (s.matches("deshacer|deshaz(?:l[oa])?(?: (?:eso|el cambio|lo ultimo))?|(?:deja|vuelve a dejar)(?:l[oa])? como estaba(?: antes)?|como estaba(?: antes)?|(?:devuelve|quita|echa para atras) (?:el|ese|ultimo|lo) ?(?:ultimo )?(?:cambio)?|asi no|no me gusto(?: (?:el|ese) cambio)?|mejor como estaba")) return r("deshacer", "");
        if (s.matches("(?:asi )?(?:esta|quedo) (?:bien|perfect[oa]|excelente|genial|bacan[oa]?|cheveres?|listo|buen[ao])(?: asi)?|perfecto|asi (?:esta|quedo) bien|me gusta|me gusto|excelente|genial|chevere|bacano")) return r("bien", "");
        if (s.matches("(?:cierra|quita|borra|apaga|cancela|desactiva)(?:me)? (?:el |ese |mi )?(?:enlace|link)|ya no (?:la|lo) comparta[s]?|deja de compartir" + LA)) return r("cerrar_enlace", "");
        // «Gira», «ábrelo por piezas», «¿qué es el rotor?»
        if (modelo) {
            if (s.matches("(?:abr|desarm|despiez|separ|explot)[a-z]{0,4}(?:me)?" + LA + "(?: (?:las|sus|en|por|con))?(?: (?:piezas|partes))?|(?:ver|muestrame|quiero ver|ensename)(?: (?:las|sus|por))? (?:piezas|partes|dentro|lo de adentro)|por (?:piezas|dentro)|abre el modelo")) return r("abrir_piezas", "");
            if (s.matches("(?:cierr|arm|junt|une)[a-z]{0,3}(?:me)?" + LA + "(?: (?:las|sus|otra vez|de nuevo|el))?(?: (?:piezas|partes|modelo|otra vez))?|vuelve(?:l[oa])? a (?:armar|cerrar|juntar)" + LA)) return r("cerrar_piezas", "");
            if (s.matches("(?:gir|rot|volte|mueve|muev|dale)[a-z]{0,3}(?:me)?" + LA + "(?: .{0,30})?|da(?:le)? (?:la|una|media) vuelta|(?:miralo|muestral[oa]|ver)? ?(?:por|desde|de) (?:arriba|abajo|atras|detras|el lado|un lado|el frente|al frente|encima|debajo)|(?:la )?vuelta|del otro lado")) return r("girar", s.matches(".*\\b(?:arriba|encima)\\b.*") ? "arriba" : s.matches(".*\\b(?:abajo|debajo)\\b.*") ? "abajo" : s.matches(".*\\b(?:atras|detras|otro lado|media)\\b.*") ? "atras" : s.contains("frente") ? "frente" : s.matches(".*\\b(?:izquierda)\\b.*") ? "izquierda" : "derecha");
            int p = pieza(s, piezas); if (p >= 0 && !CAMBIA.matcher(s).find()) return r("pieza", String.valueOf(p));
        }
        if ("presentacion".equals(clase)) { if (s.matches("(?:ensay|practi[cq])[a-z]{0,6}(?: (?:la|conmigo|la exposicion|la presentacion))?|(?:quiero|vamos a|ayudame a) (?:ensayar|practicar)(?:la)?(?: (?:la exposicion|la presentacion))?")) return r("ensayar", ""); if (s.matches("(?:la )?(?:que sigue|siguiente|sigue|dale|otra|continua|proxima|lista|listo|ya)(?: lamina)?")) return r("sigue", ""); if (s.matches("(?:la )?(?:anterior|de antes|atras|devuelvete)(?: lamina)?")) return r("atras", ""); if (s.matches("repite(?:la|lo)?|otra vez|de nuevo|como era|que digo(?: ahi| aqui)?|que tengo que decir")) return r("repite", ""); }
        Matcher k = Pattern.compile("^(?:(?:comparte|envia|manda|pasa|comparti|envie|mande|pase|enviar|mandar|pasar|compartir)(?:se|me)?" + LA + "|(?:quiero |puedes )?(?:enviar|mandar|compartir|pasar)(?:se|le)?" + LA + ")(?: (?:l[oa]s?|el|la) ?" + "(?:" + COSA + "|modelo|enlace|link|archivo)?)? (?:a|al|con) (.+)$").matcher(s);
        if (k.find() && !k.group(1).matches("(?:impresora|excel|word|pdf|ingles|espanol)")) return r("enviar", t.substring(Math.max(0, t.length() - (l.length() - Math.max(0, l.lastIndexOf(k.group(1).split(" ")[0]))))));
        if (s.matches("(?:si )?(?:comparte|compartir|compartir|crea|dame|pasame|hazme|quiero)(?:me)?" + LA + "(?: (?:el|un|la|lo|con))? ?(?:enlace|link|pagina|modelo)?|(?:el|un) (?:enlace|link)|para que otro l[oa] gire|un enlace que vence en 7 dias") && !s.matches("(?:dame|crea|hazme|quiero|si|pasame)(?:me)?" + LA)) return r(documento(clase) ? "archivo" : "compartir", "");
        if (modelo && s.matches(".*\\b(?:stl|imprimir|imprimirlo|impresora|impresion)\\b.*")) return r("guardar", "stl"); if (modelo && s.matches(".*\\b(?:glb|otro programa|blender|con sus piezas)\\b.*")) return r("guardar", "glb");
        if (modelo && s.matches("(?:guarda(?:me)?|toma(?:le)?|saca(?:le)?|mandar?|para mandar|dame|quiero)?(?:l[oa])? ?(?:una |la |en |como )?(?:foto|imagen)(?: (?:de(?:l)? .*|como .*))?")) return r("guardar", "png");
        if (s.matches("(?:guard|descarg|baj)(?:a|ar|e|alo|ala|arlo|arla|ame|amelo|amela|melo)(?: (?:en|al?) (?:el |mi )?(?:celular|telefono|cel|descargas))?|guardar o (?:compartir|enviar)|enviar(?:l[oa])?|mandar(?:l[oa])?|compartir")) return r(documento(clase) ? "archivo" : modelo ? "guardar" : s.startsWith("comp") || s.startsWith("envi") || s.startsWith("mand") ? "compartir" : "guardar", "");
        if (documento(clase) && s.matches("abr(?:e|ir|a)(?:me)?" + LA + "(?: (?:en|con) (?:word|excel|power ?point|otra app|el celular|google docs|drive))?")) return r("abrir_archivo", "");
        if (s.matches("volver(?: al modelo| a la pagina)?|vuelve(?: al modelo| a la pagina)?|atras")) return r("volver", "");
        if (s.matches("(?:borra|borre|elimina|bota|bórra)(?:me)?" + LA + "(?: (?:la|el|mi|tu|esta|este|esa|ese) (?:" + COSA + "|creacion)(?: complet[oa]| enter[oa])?)?") && !s.matches("borra|elimina|bota")) return r("borrar", "");
        if (s.matches("(?:cierra|quita|sal|salir|cerrar)" + LA + "(?: (?:la pagina|el modelo|el documento|de ahi))?|no mas|ya no mas|eso es todo|nada mas|ya|listo|no")) return r("cerrar", "");
        if (s.matches("(?:hazme|haceme|hagame|crea|quiero|dame) otr[oa]|otr[oa]")) return r("otra", "");
        if (s.matches("corregir" + LA + "|corrige" + LA + "|corrigel[oa]|(?:quiero )?(?:cambiar|corregir)(?:le)? (?:algo|una cosa)|cambia(?:le)? algo|cambiar(?:l[oa])?|cambial[oa]")) return r("corregir", "");
        String[] n = nueva(t); if (n != null && !s.startsWith("pon")) return r(n[1].isEmpty() ? "tema" : "nueva", n[0]);
        // «Súbele el volumen», «pon música» o «prende la linterna» son del celular, aunque haya una abierta
        if (s.matches("(?:(?:sub|baj|pon|quit|apag|prend|enciend|cambi|par|paus|silenci|activ|desactiv|aument|reduc|dale|dej)[a-z]*) (?:mas |menos |a |un poco )?(?:(?:el|la|los|las|mi|una|un|al) )?(?:volumen|brillo|musica|cancion(?:es)?|linterna|wi ?fi|bluetooth|alarma|temporizador|modo avion|datos(?: moviles)?|celular|telefono|radio|reguet\\w*|vallenato|spotify|youtube|pantalla del celular|sonido|vibracion|tele(?:visor|vision)?)\\b.*")) return null;
        return CAMBIA.matcher(s).find() || modelo && s.matches("(?:mas|un poco mas|menos|en|con|sin|de) .+") || s.matches("(?:mas|un poco mas|menos|con mas|con menos|sin|en vez de) .+") ? r("corregir", t) : null;
    }
    private static String[] r(String a, String b) { return new String[] { a, b }; }
    // «ponle…», «le falta…», «no es X, es Y», «me llamo…», «hazla más corta», «que diga…», «el total está mal»
    private static final Pattern CAMBIA = Pattern.compile("^(?:(?:no|mejor|pero|ah|bueno|y|tambien|ademas|ahora|eso no|espera|ojo|oye|si) )*(?:(?:pon|agrega|anade|adiciona|suma|mete|incluye|quita|saca|borra|elimina|cambia|corrige|reemplaza|resalta|explica|traduce|usa|arregla|acorta|alarga|resume|actualiza|escribe|aumenta|reduce|dale|baja|sube|separa|divide|ordena|completa|ponga|agregue|quite|cambie|corrija)(?:le|les|l[oa]s?|me|melo|mela|selo|sela)? \\S|(?:haz|haga|deja|deje)(?:l[oa]s?|me|melo|mela)? \\S|(?:le |les |me |te )?(?:falta|falto|faltan|faltaron|sobra|sobran|equivocaste|equivoque)\\b|(?:esta|estan|quedo|quedaron) (?:mal|muy|equivocad|malo|al reves|chueco|feo|larg|cort)|(?:mi (?:nombre|cargo|jefe|cedula|telefono|correo|direccion|empresa|ciudad)|(?:la|el) (?:ciudad|empresa|jefe|fecha|total|titulo|precio|nombre|color|valor|cargo|colegio|profesor[a]?|cliente)|la empresa donde trabajo) .*(?:es|son|se llama|esta mal|debe|deberia|va)\\b|(?:me llamo|soy|vivo en|trabajo en|se llama|son|es para|es de|era|eran)\\b|que (?:diga|sea|tenga|lleve|vaya|quede|muestre|explique|se vea|salga|incluya|no)\\b|(?:quiero|necesito) que (?:diga|sea|tenga|lleve|vaya|quede|muestre|explique|se vea|salga|incluya|no)\\b|(?:el|la|los|las|mi) .+ (?:no (?:es|son|era|eran) .+|(?:esta|estan|quedo|quedaron) (?:mal|equivocad[oa]s?))$|no (?:es|son|era|eran|me gust|diga|pongas|quiero que)|(?:en|donde) (?:vez de|lugar de|dice|la parte))");
    /** «¿Qué es el rotor?», «¿para qué sirve el volante?», «¿cuánto mide el eje?», «el rotor»: el puesto de esa pieza, o -1. */
    static int pieza(String l, String[] piezas) {
        if (piezas == null) return -1; String s = l.replaceFirst("^(?:y )?(?:que (?:es|son|hace|hacen)|para que (?:sirve|sirven|es)|cuanto (?:mide|miden)|de que (?:es|esta hech[oa])|como (?:es|funciona)|(?:muestra|ensena|senala|resalta|dime)(?:me)?(?: (?:que es|cual es|donde esta))?|cual es|donde (?:esta|queda|va)|hablame de(?:l)?|explicame) ", "").replaceFirst("^(?:el|la|los|las|esa|ese|un|una) ", "");
        boolean pregunta = !s.equals(l); int mejor = -1, pts = 0;
        for (int i = 0; i < piezas.length; i++) { int n = 0; String p = Encargos.igual(piezas[i]); if (s.equals(p)) return i; for (String w : p.split("[^a-z0-9]+")) if (w.length() > 2 && !w.matches("del|los|las|con|para") && (" " + s + " ").contains(" " + (w.length() > 4 ? w.substring(0, w.length() - 1) : w))) n += w.length(); if (n > pts) { pts = n; mejor = i; } }
        return mejor >= 0 && (pregunta || s.split(" ").length <= 4) ? mejor : -1;
    }

    /** «Laura por WhatsApp» → { Laura, whatsapp }. */
    static String[] aQuien(String d) { Matcher m = Pattern.compile("(?i)^(.+?)(?: (?:por|en|al) (?:el |su )?(whats?app(?: business)?|wasap|guasap|business|correo|telegram))?[ .]*$").matcher(d == null ? "" : d.trim()); if (!m.matches()) return new String[] { "", "" }; String a = m.group(2) == null ? "" : m.group(2).toLowerCase(Locale.ROOT); return new String[] { m.group(1).trim(), a.contains("business") ? "business" : a.matches("wasap|guasap|whats?app") ? "whatsapp" : a }; }

    // ── Cómo se nombran ──
    static String nombre(String clase) { switch (clase) { case "pagina": return "página"; case "modelo": return "modelo 3D"; case "excel": return "Excel"; case "pdf": return "PDF"; case "presentacion": return "presentación"; default: return "Word"; } }
    /** Cómo se llama en la pantalla: una carta es «carta», no «documento». */
    static String cosa(String clase, String pedido) { return clase.equals("modelo") ? "modelo" : !clase.equals("word") ? nombre(clase) : Encargos.igual(pedido == null ? "" : pedido).matches(".*\\b(?:carta|cartica|cartita)\\b.*") ? "carta" : "documento"; }
    static boolean fem(String clase) { return clase.matches("pagina|presentacion"); }
    static String una(String clase) { return (fem(clase) ? "una " : "un ") + (clase.equals("word") ? "documento en Word" : clase.equals("pdf") || clase.equals("excel") ? nombre(clase) : nombre(clase)); }
    /** «del sistema solar», «de gastos del mes». */
    static String del(String titulo) { String t = Encargos.minus(titulo); return t.startsWith("el ") ? "del " + t.substring(3) : "de " + t; }
    /** Una carta se nombra en femenino aunque sea un Word: «ya la estoy haciendo». */
    static boolean fem(String clase, String pedido) { return fem(clase) || cosa(clase, pedido).equals("carta"); }
    static String la(String clase, String pedido) { return fem(clase, pedido) ? "la" : "lo"; }
    /** Lo que cambió, para la caja y para la voz, sin repetir el nombre de cada columna: «Celular, $45.000» y «Total: $1.460.000». */
    static String paraVer(String t) { return t.replaceAll("\\$[ \\u00a0]", "\\$").replaceAll("\\b(Agregué|Quité): [^,:.$\\d]{1,28}: (?=[^,.:]+, [^,:]+: )", "$1: ").replaceAll(", [^,:.$]{1,28}: (?=\\$?\\d)", ", ").replaceAll("\\bTotal de [^:]{1,28}:", "Total:").replaceAll("(\\d)\\.(?=\\s|$)", "$1"); }
    static String paraDecir(String t) { return paraVer(t).replaceAll("(\\d) (?=Y ahora|Agregué|Quité|Cambié|Ahora dice)", "$1. ").replaceAll("Y ahora: Total: (\\S+)", "El total ahora es $1").replaceAll("([^.!?])$", "$1."); }
    static String la(String clase) { return fem(clase) ? "la" : "lo"; }
    static String tipo(String clase) { switch (clase) { case "pagina": return "Página"; case "modelo": return "Modelo 3D"; case "presentacion": return "PowerPoint"; case "word": return "Word"; case "pdf": return "PDF"; default: return "Excel"; } }
    static String deQue(String clase) { return clase.equals("pagina") ? "¿De qué hago la página?" : clase.equals("modelo") ? "¿Qué quieres que arme en 3D?" : clase.equals("presentacion") ? "¿De qué hago la presentación?" : clase.equals("excel") ? "¿Qué pongo en el Excel?" : "¿Qué documento es y para qué lo quieres?"; }
    /** Los tres pasos de la lámina. */
    static String[] pasos(String clase) { return clase.equals("modelo") ? new String[] { "Pensar las piezas", "Ponerles medidas", "Revisar que encajen" } : clase.equals("excel") ? new String[] { "Entender lo que quieres", "Armar las cuentas", "Revisar los totales" } : new String[] { "Entender lo que quieres", fem(clase) ? "Escribirla" : "Escribirlo", fem(clase) ? "Revisarla" : "Revisarlo" }; }
    /** En cuál paso va, según los segundos que lleva y las vueltas de revisión que dice el servidor (1, 2 o 3). */
    static int paso(long segundos, int vuelta) { return vuelta > 1 ? 3 : segundos < 3 ? 1 : 2; }
    static String numero(int n) { String[] u = { "cero", "una", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez" }; return n >= 0 && n < u.length ? u[n] : String.valueOf(n); }
    /** «Van 6 de 100 páginas este mes y 2 de 30 modelos.» en dos renglones. */
    static String[] llevas(int p, int mp, int m, int mm, int d, int md) { return mp <= 0 ? new String[] { "", "" } : new String[] { "Van " + p + " de " + mp + " páginas este mes,", m + " de " + mm + " modelos y " + d + " de " + md + " documentos." }; }
}
