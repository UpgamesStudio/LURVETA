package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * «No apagues el wifi» no lo apaga. Lo que el teléfono no entiende solo va al servidor, y su plan puede quedarse con la orden y perder
 * el «no». Aquí se mira qué prohíbe la frase y si algún paso del plan hace justo eso: si lo hace, no se hace nada de ese plan.
 * Qué es un «no» lo decide Negacion, el mismo criterio de Ordenes: aquí solo se mira si un paso lo contradice.
 * Solo cuentan las formas de pedir que no («no subas», «no lo mande», «no quiero que llames»): «no sube el volumen» es una queja, no un
 * «no lo hagas». Lo que va dentro de un mensaje o un recordatorio («dile que no me llame») tampoco cuenta.
 * Java puro, sin Android: pruebas/PlanNoPrueba.java.
 */
final class PlanNo {
    private PlanNo() {}

    // clase → raíces, en las formas de prohibir (subas, suba, suban) y en infinitivo (no quiero subir, no vayas a subir)
    private static final String[][] VERBOS = {
        { "subir", "sub(?:as?|an|ir)|aument(?:es?|en|ar)" }, { "bajar", "baj(?:es?|en|ar)|disminuy(?:as?|an)|disminuir|reduzc(?:as?|an)|reducir" },
        { "apagar", "apag(?:ues?|uen|ar)|desactiv(?:es?|en|ar)|desconect(?:es?|en|ar)|quit(?:es?|en|ar)|reinici(?:es?|en|ar)|bloque(?:es?|en|ar)|cuelgu(?:es?|en)|colgar" },
        { "prender", "prend(?:as?|an|er)|enciend(?:as?|an)|encender|activ(?:es?|en|ar)|conect(?:es?|en|ar)|pong(?:as?|an)|poner" },
        { "enviar", "envi(?:es?|en|ar)|mand(?:es?|en|ar)|escrib(?:as?|an|ir)|dig(?:as?|an)|decir|respond(?:as?|an|er)|contest(?:es?|en|ar)|reenvi(?:es?|en|ar)|avis(?:es?|en|ar)" },
        { "publicar", "publiqu(?:es?|en)|publicar|sub(?:as?|an|ir)|comparta?s?|compartir" }, { "llamar", "llam(?:es?|en|ar)|marqu(?:es?|en)|marcar|timbr(?:es?|en|ar)" },
        { "borrar", "borr(?:es?|en|ar)|elimin(?:es?|en|ar)|quit(?:es?|en|ar)|cancel(?:es?|en|ar)" },
        { "abrir", "abr(?:as?|an|ir)|entr(?:es?|en|ar)|busqu(?:es?|en)|buscar|lleves?|llevar|naveg(?:ues?|uen|ar)|muestr(?:es?|en)|mostrar|pong(?:as?|an)|poner|reproduzc(?:as?|an)|reproducir|toqu(?:es?|en)|tocar" },
        { "crear", "pong(?:as?|an)|poner|cre(?:es?|en|ar)|program(?:es?|en|ar)|despiert(?:es?|en)|despertar|recuerd(?:es?|en)|recordar|anot(?:es?|en|ar)|guard(?:es?|en|ar)|agend(?:es?|en|ar)" },
        { "pausar", "paus(?:es?|en|ar)|par(?:es?|en|ar)|deteng(?:as?|an)|detener|quit(?:es?|en|ar)" }, { "pasar", "pas(?:es?|en|ar)|cambi(?:es?|en|ar)|adelant(?:es?|en|ar)|salt(?:es?|en|ar)" },
        { "leer", "le(?:as?|an|er)|describ(?:as?|an|ir)|traduzc(?:as?|an)|traducir" }, { "foto", "tom(?:es?|en|ar)|saqu(?:es?|en)|sacar|captur(?:es?|en|ar)" },
        { "tocar", "toqu(?:es?|en)|tocar|oprim(?:as?|an|ir)|hund(?:as?|an|ir)|presion(?:es?|en|ar)|compr(?:es?|en|ar)|pag(?:ues?|uen|ar)|instal(?:es?|en|ar)|cierr(?:es?|en)|cerrar" },
        { "todo", "hag(?:as?|an)|hacer|muev(?:as?|an)|mover|us(?:es?|en|ar)|cambi(?:es?|en|ar)|deje?s?" },
        { "prender", "corr(?:as?|an|er)|ejecut(?:es?|en|ar)|inici(?:es?|en|ar)|empiec(?:es?|en)|empezar|arranqu(?:es?|en)|arrancar" },
    };
    private static final Pattern[] V = new Pattern[VERBOS.length];
    static { for (int i = 0; i < VERBOS.length; i++) V[i] = Pattern.compile("(?:" + VERBOS[i][1] + ")"); }
    /** Pedir que algo se quede como está es pedir que no se cambie: «deje el wifi prendido», «no quiero música». */
    private static final Pattern QUEDA = Pattern.compile("(?<![a-zñ])(?:dej[ae]|manten|mantenga)(?:me|lo|la|le)? (?<c>(?:el|la|los|las|mi) [a-zñ ]+?) (?<e>prendid[oa]s?|encendid[oa]s?|activad[oa]s?|puest[oa]s?|conectad[oa]s?|abiert[oa]s?|apagad[oa]s?|quiet[oa]s?|asi|como esta|igual)(?![a-zñ])"),
        SIN_GANAS = Pattern.compile("(?<![a-zñ])(?:no quiero|nada de|no mas|ya no mas) (?:(?:mas|ninguna|ningun|nada de|el|la|los|las|esa|ese|oir|escuchar|ver) )*(?<c>musica|canciones|cancion|videos?|wifi|bluetooth|linterna|alarmas?|llamadas?)(?![a-zñ])"),
        DALE = Pattern.compile("(?<![a-zñ])(?:no|sin|nunca) (?:(?:me|le|les|lo|la|se) )*(?:(?:vayas?|vuelvas?) a |quiero (?:que )?(?:(?:le|les) )?)?(?:des|de|den|dar(?:le)?|hagas?|hacer(?:le)?) (?:(?:clic|click|tap) )?(?:a|al|en|sobre) (?<c>.+)"),
        SIN = Pattern.compile("(?<![a-zñ])sin (?<v>llamar|marcar|escribir|enviar|mandar|avisar|decir|publicar|compartir|pagar|comprar|borrar|eliminar|apagar)(?:me|le|les|lo|la|los|las|se)?(?![a-zñ])(?<c>.*)"),
        // Lo que se cuenta, se piensa o se deja para después. Para enviar, llamar, publicar, pagar, borrar o apagar no alcanza
        CUENTA = Pattern.compile("(?<![a-zñ])(?:(?:cuando|que dia|a que hora) fue|la ultima vez que|cuantas veces|deberia(?:mos|n|s)?|tendria(?:mos)? que|(?:le |les |lo |la |los |las )?(?:voy|vamos|iba|ibamos|pienso|pensaba) a (?:llam|escrib|mand|envi|dec|public|pag|compr|borr|apag|quit)[a-zñ]*|(?:me|nos) (?:pidio|dijo|pregunto|conto|recordo) (?:que|si)|(?:mas tarde|luego|despues|ahorita|manana|mas rato) (?:yo )?(?:le |les |lo |la )?(?:llamo|escribo|mando|envio|digo|publico|pago|compro|borro|apago))(?![a-zñ])|^(?:el|la) (?:wifi|internet|bluetooth|celular|telefono|pantalla|volumen|linterna) (?:esta|anda|sigue|se puso) (?:mal[oa]?|lent[oa]|danad[oa]|raro|fallando|muy [a-z]+)$|^si (?:yo )?(?:apago|prendo|borro|llamo|quito|mando|envio|publico|pago|compro) .*"),
        LE_DIJE = Pattern.compile("(?<![a-zñ])(?:le|te) (?:dije|pedi|he dicho|estoy diciendo) que no (?:(?:me|te|se|le|les|lo|la|los|las|nos) )*(?<v>[a-zñ]+?)(?:ara|iera|era|yera|ase|iese)s?(?![a-zñ])(?<c>.*)"),
        CUENTO = Pattern.compile("^(?:(?:nexa|oye|y|una pregunta|por curiosidad)[ ,]+)*(?:que (?:pasa|pasaria|sucede|ocurre|hace|hago)|como (?:es|seria)|es malo|puedo|hay problema) si .*|^(?:(?:nexa|oye|y)[ ,]+)*si (?:yo )?(?:apago|prendo|borro|llamo|envio|mando|subo|bajo|quito|cierro|pago|compro|reinicio) .* (?:que pasa|pasa algo|se (?:borra|pierde|apaga|dana|cae|desconecta).*)$");
    private static final String[][] LEXEMA = { { "llam", "llamar" }, { "mand", "enviar" }, { "envi", "enviar" }, { "escrib", "enviar" }, { "dij", "enviar" }, { "avis", "enviar" }, { "sub", "subir" }, { "baj", "bajar" }, { "apag", "apagar" }, { "quit", "apagar borrar" }, { "prend", "prender" }, { "encend", "prender" }, { "borr", "borrar" }, { "elimin", "borrar" }, { "public", "publicar" }, { "pag", "tocar" }, { "compr", "tocar" }, { "abr", "abrir" }, { "pus", "abrir crear prender" }, { "h?ic", "todo" }, { "toc", "tocar" } };

    /** Una cosa que la frase pide que no: la clase del verbo y lo que nombra. */
    static final class N { final List<String> clases = new ArrayList<>(); String de = ""; N(String de, String... c) { this.de = de; clases.addAll(java.util.Arrays.asList(c)); } }

    private static String llano(String f) { return Parecido.llano((f == null ? "" : f).replaceAll("[,;.:]+(?=\\s|$)", " ")).replaceAll("[^a-z0-9ñ ]", " ").replaceAll("\\s+", " ").trim(); }
    static List<N> prohibe(String frase) {
        List<N> r = new ArrayList<>(); String f = frase == null ? "" : frase, l = llano(f);
        for (String[] c : Negacion.niega(f)) {
            if (c[0].equals("hacer") && c[1].startsWith("caso")) continue;      // «no me hagas caso, pon una alarma»
            N n = new N(c[1]); for (int i = 0; i < V.length; i++) if (V[i].matcher(c[0]).matches()) n.clases.add(VERBOS[i][0]);
            r.add(n);
        }
        if (Negacion.dictado(f)) return r; Matcher m = QUEDA.matcher(l); if (m.find()) r.add(m.group("e").matches("apagad.*") ? new N(m.group("c"), "prender") : m.group("e").matches("quiet.*|asi|como.*|igual") ? new N(m.group("c"), "apagar", "prender", "subir", "bajar", "borrar", "pausar", "abrir") : new N(m.group("c"), "apagar", "pausar", "borrar"));
        m = SIN_GANAS.matcher(l); if (m.find()) r.add(m.group("c").startsWith("llamada") ? new N(m.group("c"), "llamar") : new N(m.group("c"), "abrir", "prender", "crear"));
        // «No le dé a comprar», «no le vaya a dar a pagar»: el botón es lo que no se toca
        m = DALE.matcher(l); if (m.find()) r.add(new N(m.group("c"), "tocar"));
        m = SIN.matcher(l); if (m.find()) { N n = new N(m.group("c").trim()); for (int i = 0; i < V.length; i++) if (V[i].matcher(m.group("v")).matches()) n.clases.add(VERBOS[i][0]); r.add(n); }
        m = LE_DIJE.matcher(l); if (m.find()) for (String[] x : LEXEMA) if (m.group("v").matches(x[0] + "[a-z]{0,2}")) { r.add(new N(m.group("c").trim(), x[1].split(" "))); break; }
        return r;
    }
    static boolean hay(String frase) { return !prohibe(frase).isEmpty() || Negacion.retirada(frase) || CUENTO.matcher(llano(frase)).matches(); }

    /** Toda la frase es un «no hagas eso»: no hay nada que hacer en ella. */
    static boolean pura(String frase) {
        if (frase == null) return false; if (Negacion.retirada(frase)) return true;
        for (String[] c : Negacion.niega(frase)) if (c[0].equals("dejar") && c[1].matches("(?:dormir|olvidar|pasar|que ).*")) return false;      // «no me dejes dormir más de las 7» sí pide algo
        return !Negacion.niega(frase).isEmpty() && Negacion.nadaMas(Negacion.resto(frase));
    }

    /** «no conteste más por mí» → «deja de contestar por mí»: quizá sí es algo que ya hace y hay que apagar. null si no se deja decir así. */
    static String deja(String frase) {
        String l = llano(frase); Matcher m = Pattern.compile("(?:nexa |oye |hey |por favor )*(?:ya |nunca |jamas )?no (?:vuelvas? a |quiero que )?(?:(?:me|te|se|le|les|lo|la|los|las) )*(?<v>[a-zñ]+)(?<c>.*)").matcher(l);
        if (!m.matches()) return null; String v = m.group("v"), inf = null;
        for (String[] x : new String[][] { { "contest", "contestar" }, { "respond", "responder" }, { "le", "leer" }, { "avis", "avisar" }, { "despiert", "despertar" }, { "recuerd", "recordar" }, { "habl", "hablar" }, { "salud", "saludar" }, { "escuch", "escuchar" }, { "mand", "mandar" }, { "anunci", "anunciar" } }) if (v.matches(x[0] + "(?:es?|as?|en|an|[aei]r)")) inf = x[1];
        String c = m.group("c").replaceAll("^ mas\\b| (?:mas|nunca)$", "").replaceAll("\\s+", " ").trim();
        // «No me avise más del carro» es solo eso: «deja de avisar» apagaría todos los avisos
        if (inf == null || inf.matches("avisar|anunciar|leer|recordar|despertar") && !c.matches("|(?:de |todas |todos |las |los |mis )*(?:notificaciones|mensajes|avisos|whatsapps?|chats)(?: de whatsapp(?: business)?| en voz alta)?|lo que (?:llega|llegue)")) return null;
        return ("deja de " + inf + " " + c).trim();
    }

    // De qué habla cada paso, para no frenar «no apagues el wifi, apaga el bluetooth»
    private static final String[][] COSAS = { { "wifi", "wifi|wi fi|internet" }, { "bluetooth", "bluetooth|blutu\\w*|bluetuth" }, { "linterna", "linterna|lampara|flash" }, { "volumen", "volumen|sonido|audio" }, { "brillo", "brillo" }, { "celular", "celular|cel|telefono|movil|equipo" }, { "pantalla", "pantalla" }, { "alarma", "alarma" }, { "musica", "musica|cancion|canciones|spotify" }, { "video", "video|videos|youtube|tiktok" }, { "mensaje", "mensajes?|whatsapp|chat" } };
    private static String cosa(Map<String, String> p) {
        String t = p.get("tipo"); if (t.equals("ajuste")) return p.get("cual") == null ? "" : p.get("cual"); if (t.equals("apagar")) return "celular"; if (t.equals("bloquear")) return "pantalla"; if (t.equals("whatsapp") || t.equals("responder") || t.equals("mensajes")) return "mensaje"; if (t.equals("media")) return "musica"; return t;
    }
    private static boolean nombra(String t, String cosa) { for (String[] c : COSAS) if (c[0].equals(cosa) && (" " + t + " ").matches(".* (?:" + c[1] + ") .*")) return true; return false; }
    private static boolean otra(String de, String cosa) { boolean nombra = false; for (String[] c : COSAS) if ((" " + de + " ").matches(".* (?:" + c[1] + ") .*")) { nombra = true; if (c[0].equals(cosa) || cosa.equals("musica") && c[0].equals("video")) return false; } return nombra && java.util.Arrays.stream(COSAS).anyMatch(c -> c[0].equals(cosa)); }
    /** Las clases que ese paso haría. */
    private static String hace(Map<String, String> p) {
        String e = String.valueOf(p.get("estado")), d = String.valueOf(p.get("direccion"));
        switch (String.valueOf(p.get("tipo"))) {
            case "volumen": case "brillo": return d.equals("subir") ? "subir" : d.equals("bajar") ? "bajar" : "subir|bajar|prender";
            case "ajuste": case "linterna": return e.equals("apagar") ? "apagar" : e.equals("encender") ? "prender" : "apagar|prender|abrir";
            case "apagar": case "bloquear": return "apagar"; case "whatsapp": case "responder": case "escribir": return "enviar"; case "publicar": return "publicar"; case "llamar": return "llamar";
            case "media": return "pausa".equals(p.get("tecla")) ? "pausar" : "play".equals(p.get("tecla")) ? "abrir|prender" : "pasar"; case "colgar": return "apagar|pausar|tocar";
            case "alarma": case "temporizador": case "recordatorio": case "rutina": return "crear|prender"; case "recordatorio_quitar": return "borrar"; case "mensajes": case "pantalla": return "leer|abrir"; case "captura": return "foto";
            case "abrir_app": case "buscar": case "elegir": case "video": case "musica": case "chat": case "navegar": case "notificaciones": case "recientes": case "ubicacion": return "abrir"; case "tocar": return "tocar|abrir|apagar|prender|enviar|publicar|borrar|llamar|subir|bajar"; default: return "";
        }
    }
    private static final Pattern DELICADO = Pattern.compile("(?:llamar|whatsapp|responder|publicar|tocar|apagar|recordatorio_quitar) .*|ajuste apagar");
    /** Lo que se le dice a la persona cuando se frena: solo «me dijiste que no» si de verdad lo dijo. */
    static String dicho(String frase) { return Negacion.retirada(frase) || !prohibe(frase).isEmpty() ? "Me dijiste que no, así que no hice nada." : "No hice nada: no me quedó claro que me lo estuvieras pidiendo."; }
    /** El tipo del primer paso que hace lo que la frase pidió que no, o null si ninguno. */
    static String choca(List<Map<String, String>> pasos, String frase) {
        // Lo que se retiró al final, y lo que solo se pregunta («¿qué pasa si apago el celular?»), no se hace
        if (Negacion.retirada(frase) || CUENTO.matcher(llano(frase)).matches()) { for (Map<String, String> p : pasos) if (!hace(p).isEmpty() && (!llano(frase).endsWith("un momento") || DELICADO.matcher(p.get("tipo") + " " + p.get("estado")).matches()) && !hace(p).matches("leer\\|abrir") && !"buscar".equals(p.get("tipo"))) return p.get("tipo"); return null; }
        // «Llama a Nati, no no, llama a mamita»: solo vale lo último
        String fin = Negacion.ultima(frase);
        if (!fin.isEmpty()) for (Map<String, String> p : pasos) { String h = hace(p), quien = llano(p.get("contacto")); boolean pide = h.isEmpty(); for (String c : h.split("\\|")) pide |= repite(fin, c); if (!pide || !quien.isEmpty() && llano(frase).contains(quien) && !llano(fin).contains(quien)) return p.get("tipo"); }
        if (CUENTA.matcher(llano(frase)).find() && !Negacion.manda(frase)) for (Map<String, String> p : pasos) if (DELICADO.matcher(p.get("tipo") + " " + p.get("estado")).matches()) return p.get("tipo");
        List<N> no = prohibe(frase); if (no.isEmpty()) return null; boolean pura = pura(frase); String resto = SIN.matcher(LE_DIJE.matcher(llano(Negacion.resto(frase))).replaceAll(" ")).replaceAll(" ");
        for (Map<String, String> p : pasos) { String h = "|" + hace(p) + "|"; if (h.equals("||")) continue; String quien = llano(p.get("contacto")); for (N n : no) {
            if (!quien.isEmpty() && (" " + n.de + " ").contains(" " + quien + " ") && !(" " + llano(resto) + " ").contains(" " + quien + " ") && n.clases.stream().anyMatch(c -> h.contains("|" + c + "|"))) return p.get("tipo");      // «no le escribas a mamita, escríbele a Nati»
            if (n.clases.contains("todo") && !"decir".equals(p.get("tipo")) && (pura || !otra(n.de, cosa(p)) && !n.de.isEmpty())) return p.get("tipo");
            for (String c : n.clases) if (h.contains("|" + c + "|") && !otra(n.de, cosa(p)) && (pura || !repite(resto, c) || nombra(n.de, cosa(p)) && !nombra(resto, cosa(p)))) return p.get("tipo"); } }
        return null;
    }
    /** «no llames a Ana, llama a Luis»: esa clase también se pide sin el «no». */
    private static boolean repite(String resto, String clase) {
        String r = " " + llano(resto) + " "; String[][] f = { { "subir", "sub[aei]\\w*|aument\\w*" }, { "bajar", "baj[ae]\\w*" }, { "apagar", "apag\\w*|quit\\w*|bloque\\w*" }, { "prender", "prend\\w*|enciend\\w*|activ\\w*|pon\\w*" }, { "enviar", "dile\\w*|dig\\w*|avis\\w*|mand\\w*|envi\\w*|escrib\\w*|respond\\w*|contest\\w*" }, { "publicar", "public\\w*" }, { "llamar", "llam\\w*|marc\\w*|marqu\\w*" }, { "borrar", "borr\\w*|elimin\\w*|quit\\w*" }, { "abrir", "abr\\w*|pon\\w*|busc\\w*|busqu\\w*|entr[ae]\\w*|reprodu\\w*" }, { "crear", "pon\\w*|recuerd\\w*|cre[ae]\\w*|program\\w*|despiert\\w*" }, { "pasar", "pasa\\w*|cambia\\w*|siguiente" }, { "leer", "lee\\w*" }, { "tocar", "toca\\w*" } };
        for (String[] x : f) if (x[0].equals(clase)) return r.matches(".* (?:" + x[1] + ") .*"); return false;
    }
}
