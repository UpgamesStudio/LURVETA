package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * «No apagues el wifi» no lo apaga. Lo que el teléfono no entiende solo va al servidor, y su plan puede quedarse con la orden y perder
 * el «no». Aquí se mira qué prohíbe la frase y si algún paso del plan hace justo eso: si lo hace, no se hace nada de ese plan.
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
        { "tocar", "toqu(?:es?|en)|tocar|oprim(?:as?|an|ir)|presion(?:es?|en|ar)|compr(?:es?|en|ar)|pag(?:ues?|uen|ar)|instal(?:es?|en|ar)|cierr(?:es?|en)|cerrar" },
        { "todo", "hag(?:as?|an)|hacer|muev(?:as?|an)|mover|us(?:es?|en|ar)|cambi(?:es?|en|ar)|deje?s?" },
    };
    private static final String PRON = "(?:(?:me|te|se|le|les|lo|la|los|las|nos|ya|mas|nunca|a) )*",
        PIDE = "(?:(?:quiero|necesito|hace falta|hay|es necesario|tienes|debes|puedes|vayas?|vuelvas?|vaya|vuelva|se te ocurra|dejes|permitas)(?: (?:que|a))? )?";
    private static final Pattern NO; private static final Pattern[] V = new Pattern[VERBOS.length];
    static {
        StringBuilder b = new StringBuilder(); for (int i = 0; i < VERBOS.length; i++) { b.append(i == 0 ? "" : "|").append(VERBOS[i][1]); V[i] = Pattern.compile("(?:" + VERBOS[i][1] + ")(?:me|te|se|le|les|lo|la|los|las|nos|selo|sela|melo|mela)?"); }
        NO = Pattern.compile("\\b(?:no|nunca|jamas|tampoco|ni) " + PRON + PIDE + PRON + "(?<v>(?:" + b + ")(?:me|te|se|le|les|lo|la|los|las|nos|selo|sela|melo|mela)?)\\b(?<c>.*?)(?=$| (?:zcoma|pero|sino|mejor|solo|y|e|ni|no|entonces|es que|porque)\\b)");
    }
    /** Lo que se dice por otro va con su propio «no». Hasta aquí se mira. */
    private static final Pattern DICTADO = Pattern.compile("\\b(?:dile|diles|digale|digales|decile|escribe(?:le|les)?|escriba(?:le|les)?|mandale|mandele|enviale|enviele|avisale|avisele|contestale|contestele|respondele|recuerdame|recuerdeme|acuerdame|acuerdeme|anota(?:me)?|mensaje|que diga|pon(?:le)? que|busca(?:me)?|traduce|como se dice)\\b.*");
    private static final Pattern RETIRA = Pattern.compile(".*\\b(?:ah|ay|uy|no|mejor|espera|olvidalo|perdon) no " + PRON + "(?:envi(?:es?|en)|mand(?:es?|en)|dig(?:as?|an)|escrib(?:as?|an)|hag(?:as?|an))\\b.{0,12}$");

    /** Una cosa que la frase pide que no: la clase del verbo y lo que nombra. */
    static final class N { final List<String> clases = new ArrayList<>(); String de = ""; }

    /** Sin tildes ni signos; las comas quedan como «zcoma», porque ahí termina lo que se niega. */
    private static String conComas(String f) { return Parecido.llano((f == null ? "" : f).replaceAll("[,;.:]+(?=\\s|$)", " zcoma ")).replaceAll("[^a-z0-9ñ ]", " ").replaceAll("\\s+", " ").trim(); }
    private static String llano(String f) { return conComas(f).replace("zcoma", " ").replaceAll("\\s+", " ").trim(); }
    private static String antes(String l) { Matcher m = DICTADO.matcher(l); return m.find() ? l.substring(0, m.start()) : l; }
    static List<N> prohibe(String frase) {
        List<N> r = new ArrayList<>(); String l = llano(frase), z = conComas(frase);
        if (DICTADO.matcher(l).find() && RETIRA.matcher(l).matches()) { N n = new N(); n.clases.add("enviar"); r.add(n); }      // «mándale que ya voy, ah no, no lo mandes»
        Matcher m = NO.matcher(antes(z)); while (m.find()) { N n = new N(); String v = m.group("v"); for (int i = 0; i < V.length; i++) if (V[i].matcher(v).matches()) n.clases.add(VERBOS[i][0]); n.de = m.group("c").trim(); r.add(n); }
        return r;
    }
    static boolean hay(String frase) { return !prohibe(frase).isEmpty(); }

    /** Toda la frase es un «no hagas eso»: no hay nada que hacer en ella. */
    static boolean pura(String frase) {
        List<N> n = prohibe(frase); if (n.isEmpty()) return false; String l = llano(frase), z = conComas(frase);
        if (DICTADO.matcher(l).find()) return RETIRA.matcher(l).matches(); String resto = NO.matcher(z).replaceAll(" ").replaceAll("\\s+", " ").trim();
        return resto.matches("(?:(?:nexa|oye|hey|ey|por favor|porfa|porfavor|gracias|ah|ay|uy|no|y|e|ni|pero|es que|que|si|bueno|pues|mira|todavia|aun|ahora|por ahora|entonces|mejor|solo|ok|listo|jamas|nunca|ya|mas|zcoma) ?)*");
    }

    /** «no conteste más por mí» → «deja de contestar por mí»: quizá sí es algo que ya hace y hay que apagar. null si no se deja decir así. */
    static String deja(String frase) {
        String l = llano(frase); Matcher m = Pattern.compile("(?:nexa |oye |hey |por favor )*(?:ya |nunca |jamas )?no (?:vuelvas? a |quiero que )?(?:(?:me|te|se|le|les|lo|la|los|las) )*(?<v>[a-zñ]+)(?<c>.*)").matcher(l);
        if (!m.matches()) return null; String v = m.group("v"), inf = null;
        for (String[] x : new String[][] { { "contest", "contestar" }, { "respond", "responder" }, { "le", "leer" }, { "avis", "avisar" }, { "despiert", "despertar" }, { "recuerd", "recordar" }, { "habl", "hablar" }, { "salud", "saludar" }, { "escuch", "escuchar" }, { "mand", "mandar" }, { "anunci", "anunciar" } }) if (v.matches(x[0] + "(?:es?|as?|en|an|[aei]r)")) inf = x[1];
        return inf == null ? null : ("deja de " + inf + m.group("c").replaceAll("^ mas\\b| (?:mas|nunca)$", "")).replaceAll("\\s+", " ").trim();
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
    /** El tipo del primer paso que hace lo que la frase pidió que no, o null si ninguno. */
    static String choca(List<Map<String, String>> pasos, String frase) {
        List<N> no = prohibe(frase); if (no.isEmpty()) return null; boolean pura = pura(frase);
        for (Map<String, String> p : pasos) { String h = "|" + hace(p) + "|"; if (h.equals("||")) continue; for (N n : no) {
            if (n.clases.contains("todo") && !"decir".equals(p.get("tipo")) && (pura || !otra(n.de, cosa(p)) && !n.de.isEmpty())) return p.get("tipo");
            for (String c : n.clases) if (h.contains("|" + c + "|") && !otra(n.de, cosa(p)) && (pura || !repite(frase, c) || nombra(n.de, cosa(p)) && !nombra(NO.matcher(conComas(frase)).replaceAll(" "), cosa(p)))) return p.get("tipo"); } }
        return null;
    }
    /** «no llames a Ana, llama a Luis»: esa clase también se pide sin el «no». */
    private static boolean repite(String frase, String clase) {
        String l = conComas(frase); String r = " " + NO.matcher(l).replaceAll(" ") + " "; String[][] f = { { "subir", "sub[ei]\\w*|aumenta\\w*" }, { "bajar", "baj[ae]\\w*" }, { "apagar", "apag\\w*|quita\\w*|bloquea\\w*" }, { "prender", "prend\\w*|enciend\\w*|activ\\w*|pon\\w*" }, { "enviar", "dile\\w*|mand\\w*|envi\\w*|escrib\\w*|respond\\w*|contest\\w*" }, { "publicar", "public\\w*" }, { "llamar", "llam\\w*|marca\\w*" }, { "borrar", "borr\\w*|elimin\\w*|quita\\w*" }, { "abrir", "abr\\w*|pon\\w*|busca\\w*|entra\\w*|reproduce\\w*" }, { "crear", "pon\\w*|recuerda\\w*|crea\\w*|programa\\w*|despierta\\w*" }, { "pasar", "pasa\\w*|cambia\\w*|siguiente" }, { "leer", "lee\\w*" }, { "tocar", "toca\\w*" } };
        for (String[] x : f) if (x[0].equals(clase)) return r.matches(".* (?:" + x[1] + ") .*"); return false;
    }
}
