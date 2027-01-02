package com.lurveta.nexa;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * El aviso de Android «WhatsApp no responde»: sale solo, tapa todo y quien no ve la pantalla se queda sin saber qué pasó.
 * Nexa dice cuál app es y pregunta si la cierra. Nunca la cierra sin que se lo digan.
 * Java puro, sin Android: pruebas/NoRespondePrueba.java.
 */
final class NoResponde {
    private NoResponde() {}

    private static final Pattern AVISO = Pattern.compile("(?iu)^(?:la (?:aplicaci[oó]n|app) )?[«\"“]?(.{1,40}?)[»\"”]?\\s+(?:no (?:est[aá] )?respond(?:e|iendo)|(?:isn['’]t|is not) responding)\\.?$");
    static final Pattern CERRAR = Pattern.compile("^(?:cerrar(?: (?:la )?(?:app|aplicacion))?|forzar (?:cierre|detencion)|close(?: app)?|force (?:close|stop))$");
    static final Pattern ESPERAR = Pattern.compile("^(?:esperar|wait)$");

    /** El nombre de la app que no responde, o "" si ese texto no es el aviso. Un mensaje que diga «Juan no responde» no lo es: eso lo decide la ventana. */
    static String app(String titulo) {
        Matcher m = AVISO.matcher(titulo == null ? "" : titulo.trim());
        return m.matches() ? m.group(1).trim() : "";
    }

    static String pregunta(String app) { return app + " no responde. ¿La cierro? Si dices que no, la espero."; }

    private static final String V = "(?:cierr|cerr|mat|quit|sac|tumb|apag|fuerc|forz|elimin|termin|finaliz|det[ei]n|bot|par)";
    private static final Pattern NO_CIERRA = Pattern.compile(".*\\b(?:no|nada|esper\\w*|aguant\\w*|dej[ae]\\w*|todavia|aun|tiempo|chance|rat[oi]\\w*|moment\\w*|segund\\w*|minut\\w*|paciencia|tranquil\\w*|wait)\\b.*");
    private static final Pattern OTRA_VEZ = Pattern.compile(".*\\b(?:reinici\\w*|reabr\\w*|(?:abr|abre|abra|abrir|abrela|abrala|entra|vuelv)\\w*|otra vez|de nuevo|nuevamente)\\b.*");
    private static final Pattern SI = Pattern.compile("^(?:(?:ay|pues|bueno|ok|listo|claro|que|si|dale|ya|nexa|por favor|porfa|mejor) )*(?:si|sip|sisas|claro|dale|hagale|hazlo|de una|listo|ok|okay|bueno|por favor|porfa|obvio|vale|ya|" + V + "\\w*)(?: .{0,40})?$");

    /** Lo que contestó: "cerrar", "esperar", "reiniciar" (cerrarla y abrirla otra vez) o "" si habló de otra cosa. */
    static String que(String dicho) {
        String d = Parecido.llano(dicho);
        if (d.isEmpty()) return "";
        boolean cierra = d.matches(".*\\b" + V + "\\w*\\b.*");
        // «No, ciérrala», «no espero más, ciérrala»: lo último que pide es cerrarla. «No la cierres» es lo contrario
        if (d.matches(".*\\bno (?:me |la |lo |se )*(?:vayas a |quiero que (?:la |lo )?)?(?!" + V + "\\w*l[ao]\\b)" + V + "\\w*.*")) return "esperar";
        if (cierra && d.matches("^(?:no|ya no|no (?:la |lo )?esper\\w*(?: mas)?|no espero mas|que va|ash|uy|ay no)[ ,]+.*" + V + "\\w*.*")) return OTRA_VEZ.matcher(d).matches() ? "reiniciar" : "cerrar";
        if (cierra && OTRA_VEZ.matcher(d).matches() || d.matches(".*\\b(?:reinici|reabr)\\w*.*")) return "reiniciar";
        if (NO_CIERRA.matcher(d).matches()) return "esperar";
        return SI.matcher(d).matches() || cierra ? "cerrar" : "";
    }
}
