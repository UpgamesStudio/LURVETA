package com.lurveta.nexa;

import java.util.List;
import java.util.regex.Pattern;

/**
 * 0.7, lámina 16: «¿qué hago aquí?». Nexa dice dónde está la persona y la lleva de a un paso, con palabras que sirven sin mirar la
 * pantalla. Aquí se entiende lo que pide, dónde queda cada cosa y qué pasos son solo de la persona. Java puro: pruebas/GuiaPrueba.java.
 */
final class Guia {
    private Guia() {}
    private static String paso(String... x) { return "[" + Ordenes.paso("guia_paso", x) + "]"; }
    private static final String AQUI = "(?:aqui|aca|ahi|en esto|con esto|en esta (?:pantalla|parte|app|aplicacion|pagina|ventana)|con esta (?:pantalla|app|aplicacion|vaina)|esta (?:pantalla|parte|app|aplicacion|pagina|vaina|cosa))";

    /** «¿Qué hago aquí?», «no entiendo esta pantalla», «enséñame a cambiar la foto», «llévame paso a paso». null si no es de esto. */
    static String entender(String original) {
        String o = original == null ? "" : original.trim(), l = Parecido.llano(o).replaceAll("^(?:nexa |oye |hey |hola |bueno |ay |uy |y |pero |es que |por favor |porfa |mira |mija )+", "").replaceAll("(?: por favor| porfa| nexa| ps| pues)+$", "").trim();
        if (l.isEmpty()) return null;
        if (l.matches("(?:y )?(?:ahora )?(?:(?:que|como) (?:hago|le hago|se hace|toca hacer|tengo que hacer|debo hacer|hay que hacer|me toca hacer)|para que (?:sirve|es)|como (?:se )?(?:usa|maneja|funciona|sigo)|que sigue|por donde (?:empiezo|sigo)) (?:ahora )?" + AQUI + "(?: ahora)?")
            || l.matches("(?:y )?(?:ahora )?que (?:hago|sigue|toco|oprimo|presiono)(?: ahora| yo)?") && !l.equals("que hago") || l.matches("(?:no (?:entiendo|se usar|se manejar|le entiendo a|comprendo)|estoy perdid[oa]|me perdi)(?: (?:nada |que hacer )?(?:de |en )?" + AQUI + ")?") && l.length() > 8
            || l.matches("no se (?:que hacer|como seguir|por donde seguir|que tocar|como se hace|que oprimir)(?: " + AQUI + ")?") || l.matches("(?:ayudame|orientame|guiame|explicame|ubicame) (?:con |en )?" + AQUI) || l.matches("(?:en )?(?:donde|que pantalla|en que parte|en que pantalla) (?:estoy|es esta|me encuentro|ando) (?:parad[oa] )?(?:en (?:el celular|el telefono|la app|la aplicacion|esta app|la pantalla))")
            || l.matches("que (?:es|pantalla es|app es) esta (?:pantalla|app|aplicacion|parte)")) return paso("que", "aqui");
        if (l.matches("(?:llevame|guiame|ayudame|vamos|ve|enseñame|ensename|explicame|dime)(?: tu| despacio)? (?:paso a paso|pasito a pasito|paso por paso|de a poquitos|de a poquito)(?: " + AQUI + ")?")) return paso("que", "meta");
        java.util.regex.Matcher x = Pattern.compile("^(?:(?:llevame|guiame|ayudame|explicame|enseñame|ensename|dime|muestrame|quiero aprender|me enseñas|me ensenas|me explicas|me guias)(?: (?:paso a paso|tu|a mi|bien))*(?: (?:a|para|como|como se|como se hace para|en como))+|como (?:hago|le hago|se hace) (?:aqui |ahi )?para|(?:como|donde) (?:puedo )(?=.* (?:aqui|aca|en esta (?:pantalla|app|aplicacion))$)|(?:como|donde) (?=(?:cambio|pongo|quito|activo|desactivo|agrego|subo|envio|mando|busco|configuro|creo|guardo|edito|borro|elimino) .*(?:aqui|aca|en esta (?:pantalla|app|aplicacion)|paso a paso)$))\\s*(.{4,120})$").matcher(l);
        if (x.matches()) {
            String meta = x.group(1).replaceAll(" (?:paso a paso|aqui|aca|en esta (?:pantalla|app|aplicacion))$", "").replaceAll("^(?:como|a|para|se) ", "").trim();
            if (!l.matches("^(?:como|donde) .*|.*\\b(?:como|en como) .*") && !meta.matches("\\w+[aei]r(?:me|se|lo|la|le|los|las|les)?\\b.*")) return null;      // «llévame a la casa» es ir a un sitio
            // Lo que Nexa hace de una vez no se enseña a palancazos, salvo que pida aprender: «enséñame a…» sí
            if (meta.length() < 4 || meta.matches("(?:publicar|publico|subir)\\b.*") || meta.matches("(?:ingles|frances|matematicas?|cocinar|bailar|cantar|hablar|leer|escribir|programar|dibujar|tocar guitarra|rezar|meditar|estudiar|dormir|respirar|ser |vivir|querer|la foto|las fotos|los mensajes|mis |tus |el clima|que ).*")) return null;
            if (l.matches("^(?:como (?:hago|le hago|se hace) para|dime como|explicame como|ayudame a)\\b.*") && !meta.matches(".*\\b(?:foto|perfil|nombre|contrasena|clave|cuenta|correo|configuracion|ajustes?|letra|tamano|idioma|notificacion(?:es)?|estado|grupo|chat|contacto|whatsapp|facebook|instagram|tiktok|youtube|gmail|google|spotify|app|aplicacion|celular|telefono|pantalla|fondo|tono|wifi|bluetooth|boton|menu|pestana|archivo|documento|pdf|video|ubicacion|privacidad|permiso|actualizar|instalar|desinstalar|bloquear|silenciar)\\b.*")) return null;
            return paso("que", "meta", "meta", meta);
        }
        return null;
    }
    /** Con la guía andando: "otra", "hazlo", "ya", "salir", "leer", "atras" o "" si dijo otra cosa. */
    static String sigue(String dicho) {
        String l = Parecido.llano(dicho);
        if (l.matches("(?:otra vez|repite(?:lo|melo)?|de nuevo|como(?: asi| fue| dijiste)?|que dijiste|no (?:te )?(?:oi|escuche|entendi)|donde(?: esta| queda| es)?(?: eso)?|no lo (?:veo|encuentro)|cual(?: es)?|otra vez por favor|dimelo otra vez)")) return "otra";
        if (l.matches("(?:(?:toca|hac|has|haz|hag|toque|oprim|presion)\\w*(?:lo|la)? (?:tu|usted|vos)|hazlo(?: tu)?|tocalo(?: tu)?|tocala(?: tu)?|dale tu|tu|hagalo(?: usted)?|toquelo(?: usted)?|oprimelo tu|si,? tocalo|yo no puedo(?: tocalo)?|no puedo|no soy capaz)")) return "hazlo";
        if (l.matches("(?:si |ya )?(?:ya|ya (?:lo |la )?(?:toque|hice|puse|oprimi|escribi|esta|quedo|estuvo|entre|abri)|ya la puse|ya esta|listo|hecho|siguiente|sigue|que sigue|y ahora|ahora que|y ahora que|ok|okay|dale|continua|sigamos|ya termine)(?: ya)?")) return "ya";
        if (l.matches("(?:salir|salte|sal|para|parale|no mas|ya no(?: mas)?|dejalo(?: asi)?|deja asi|cancela|cancelar|terminar|termina|olvidalo|no|no gracias|gracias|no quiero mas|quiero parar|ya no quiero)")) return "salir";
        if (l.matches("(?:lee(?:melo|lo|me)?|leeme (?:lo que (?:hay|dice|entiendes)|la pantalla)|que dice)")) return "leer";
        if (l.matches("(?:devolvernos|devolvamonos|devuelvete|devuelveme|atras|volver|vuelve|volvamos|regresa|regresar)(?: atras)?")) return "atras";
        return "";
    }

    // ── Dónde queda ──────────────────────────────────────────────────────────────
    /** En qué parte de la pantalla está: «arriba, a la derecha», «en el centro», «abajo, a la izquierda». */
    static String donde(int izq, int arr, int der, int aba, int ancho, int alto) {
        float x = (izq + der) / 2f / Math.max(1, ancho), y = (arr + aba) / 2f / Math.max(1, alto); boolean todo = der - izq > ancho * .7f;
        String v = y < .24f ? "arriba" : y > .76f ? "abajo" : y < .42f ? "más arriba de la mitad" : y > .6f ? "más abajo de la mitad" : "en el centro", h = todo ? "" : x < .34f ? "a la izquierda" : x > .66f ? "a la derecha" : "";
        if (v.equals("en el centro") && !h.isEmpty()) return "en la mitad, " + h;
        if (v.matches("arriba|abajo") && h.isEmpty() && !todo) return v + ", en el centro";
        return h.isEmpty() ? v : v + ", " + h;
    }

    // ── Lo delicado ──────────────────────────────────────────────────────────────
    /** Por qué ese paso es solo de la persona: "clave", "codigo", "pago", "borrar" o "" si lo puede tocar Nexa. */
    static String delicado(boolean campoClave, String nombre, String cerca) {
        String n = Parecido.llano(nombre), c = Parecido.llano(cerca);
        if (campoClave || n.matches(".*\\b(?:contrasena|password|clave|pin|passcode|huella)\\b.*")) return "clave";
        if (n.matches(".*\\b(?:codigo de (?:verificacion|seguridad|acceso)|codigo|otp|cvv|cvc|token|verification code|security code)\\b.*")) return "codigo";
        if (n.matches(".*\\b(?:pagar|paga|pago|comprar|compra|transferir|transferencia|enviar dinero|retirar|recargar|suscribir\\w*|numero de tarjeta|tarjeta|pay|buy|purchase|subscribe|checkout|place order|hacer pedido|pedir ya|confirmar (?:pago|compra|pedido))\\b.*") || n.matches("(?:confirmar|continuar|aceptar|confirm|continue|accept)") && c.matches(".*(?:total a pagar|valor a pagar|\\bpagar\\b|\\bpago\\b).*")) return "pago";
        if (n.matches(".*\\b(?:borrar|eliminar|desinstalar|restablecer|formatear|vaciar|delete|remove account|erase|uninstall|factory reset|reset)\\b.*")) return "borrar";
        return "";
    }
    static String dichoDelicado(String cual, String nombre, String donde) {
        switch (cual) {
            case "clave": return "Aquí va tu clave. Escríbela tú: yo no la leo ni la guardo.";
            case "codigo": return "Aquí va el código que te llegó. Escríbelo tú y no se lo dictes a nadie.";
            case "pago": return "Aquí se paga. Si estás de acuerdo, toca tú «" + nombre + "», " + donde + ".";
            default: return "Esto borra y puede que no se pueda deshacer. Si estás de acuerdo, toca tú «" + nombre + "», " + donde + ".";
        }
    }

    // ── Dónde estás ──────────────────────────────────────────────────────────────
    private static final Pattern DE_PASO = Pattern.compile("^(?:atras|volver|navegar hacia arriba|subir|mas opciones|menu|cerrar|abrir (?:el )?menu(?: de navegacion)?|navigate up|back|more options|close|search|buscar|inicio|home|open navigation(?: drawer| menu)?|omitir|skip|ayuda|help|\\d+)$");
    /** Lo que vale la pena ofrecer de esta pantalla: hasta tres, sin «atrás», «menú» ni repetidos. */
    static List<String> loUtil(List<String> nombres) {
        List<String> l = new java.util.ArrayList<>();
        for (String n : nombres) { String t = n == null ? "" : n.replaceAll("\\s+", " ").trim(), q = Parecido.llano(t); if (q.length() < 2 || t.length() > 34 || DE_PASO.matcher(q).matches()) continue; boolean ya = false; for (String m : l) ya |= Parecido.llano(m).equals(q); if (!ya) l.add(t); if (l.size() == 3) break; }
        return l;
    }
    static String aqui(String titulo, String app, List<String> util) {
        String t = titulo == null ? "" : titulo.trim(), a = app == null ? "" : app.trim();
        String d = t.isEmpty() || Parecido.llano(t).equals(Parecido.llano(a)) ? a.isEmpty() ? "" : "Estás en " + a : "Estás en «" + t + "»" + (a.isEmpty() ? "" : ", de " + a);
        if (util.isEmpty()) return (d.isEmpty() ? "" : d + ". ") + "No veo botones con nombre, así que no te digo qué tocar. ¿Qué quieres lograr?";
        StringBuilder b = new StringBuilder(); for (int i = 0; i < util.size(); i++) b.append(i == 0 ? "" : i == util.size() - 1 ? " o " : ", ").append("«").append(util.get(i)).append("»");
        return (d.isEmpty() ? "" : d + ". ") + "Aquí puedes tocar " + b + ". ¿Qué quieres hacer?";
    }
}
