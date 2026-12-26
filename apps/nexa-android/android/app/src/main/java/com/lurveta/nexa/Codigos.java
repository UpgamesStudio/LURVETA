package com.lurveta.nexa;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 0.7: los códigos que llegan por mensaje o correo, dichos en voz alta número por número: «¿qué código me llegó?», «léeme el
 * código». También los del banco: lo eligió él el 23 de diciembre («Que también lo lea»); las apps de banco siguen cerradas.
 *
 * El código no se guarda, no se escribe en el registro ni en ningún campo y no sale del teléfono. Solo se dice con el celular
 * desbloqueado y nunca durante una llamada: así es como los estafadores hacen que la gente se lo dicte. Java puro, sin
 * Android: pruebas/CuidoPrueba.java.
 */
final class Codigos {
    private Codigos() {}

    static final class Codigo {
        String codigo = "";      // tal como se teclea, sin guiones ni espacios
        String de = "";          // quién lo manda, si se sabe
        boolean pago;            // sirve para autorizar un pago o una transferencia
        String valor = "";       // el valor, si el mensaje lo dice
    }

    private static final String PALABRA = "(?:codigos?|code|clave(?: dinamica| temporal| de un solo uso)?|pin|otp|token|verificacion|verification|passcode|contrasena temporal|c[oó]d)";
    // 482913 · 482 913 · 482-913 · G-482913 · A7K2P9 (con letras, solo pegado a la palabra «código»)
    private static final Pattern CIFRAS = Pattern.compile("(?<![\\w$.,/*#+:-])(?<!\\d )(?:[A-Z]{1,3}-)?(\\d{3}[ -]\\d{3}|\\d{4,8}|\\d{2}[ -]\\d{2}[ -]\\d{2})(?![\\w/%]|[.,]\\d|-\\d| \\d{2}| (?:minutos|horas|dias|días|puntos|pesos|mil|megas|gb|mb|unidades|millas)\\b)");
    private static final Pattern LETRAS = Pattern.compile("(?i)\\b(?:c[oó]digo|code|pin|otp|token|clave)(?: (?:es|de verificaci[oó]n|de seguridad|is|temporal|de acceso))*:? ?(?-i)([A-Z0-9]{5,8})(?![a-z])");
    // Un número que no es el código: «tarjeta terminada en 4821», «pedido 482913», «llama al 018000…», «año 2026»
    private static final Pattern NO_ES = Pattern.compile("(?:terminad[ao] en|termina en|tarjeta|cuenta|cta|producto|pedido|orden|guia|factura|referencia|radicado|caso|ticket|llama(?:r|nos)? al?|linea|celular|telefono|cel|nit|cc|ending in|a[nñ]o|\\*+|\\$|cop|usd) ?(?:numero |no\\.? |n° |# ?|es |: ?)*$");
    private static final Pattern VALOR = Pattern.compile("(?:\\$|(?:COP|USD|US\\$|MXN|S/|R\\$) ?) ?(\\d[\\d.,]*\\d|\\d)");
    private static final Pattern PAGO = Pattern.compile("\\b(?:compra|pago|pagar|transferencia|transferir|retiro|retirar|autorizar|autoriza|avance|envio de dinero|giro|transaccion|payment|purchase)\\b");

    /** El código que trae ese aviso, o null si no trae ninguno. */
    static Codigo hallar(String titulo, String texto) {
        String t = ((titulo == null ? "" : titulo) + ". " + (texto == null ? "" : texto)).replace('\n', ' ').replace('\u00a0', ' ');
        String l = llano(t);
        Matcher w = Pattern.compile("\\b" + PALABRA + "\\b").matcher(l);
        java.util.List<int[]> palabras = new java.util.ArrayList<>();
        while (w.find()) palabras.add(new int[] { w.start(), w.end() });
        if (palabras.isEmpty()) return null;
        Matcher x = CIFRAS.matcher(t);
        String mejor = null;
        int lejos = Integer.MAX_VALUE;
        while (x.find()) {
            if (NO_ES.matcher(l.substring(0, x.start())).find()) continue;
            int d = Integer.MAX_VALUE;
            // Lo de después de la palabra pesa más: «tu código es 482913»; pero «482913 es tu código» también vale
            for (int[] p : palabras) d = Math.min(d, x.start() >= p[1] ? x.start() - p[1] : (p[0] - x.end()) + 6);
            if (d < lejos) { lejos = d; mejor = x.group(1); }
        }
        if (mejor == null || lejos > 90) {
            Matcher y = LETRAS.matcher(t);
            mejor = null;
            while (y.find()) if (y.group(1).matches(".*\\d.*") && y.group(1).matches(".*[A-Z].*")) { mejor = y.group(1); break; }
            if (mejor == null) return null;
        }
        Codigo c = new Codigo();
        c.codigo = mejor.replaceAll("[ -]", "");
        c.pago = PAGO.matcher(l).find();
        Matcher v = VALOR.matcher(t);
        if (c.pago && v.find()) c.valor = v.group().trim();
        c.de = quien(titulo, t);
        return c;
    }

    // Un remitente con nombre («Bancolombia», «Google») sirve; un número corto (85432) no le dice nada a nadie
    private static String quien(String titulo, String t) {
        String s = titulo == null ? "" : titulo.trim();
        if (!s.isEmpty() && s.length() <= 40 && s.matches(".*[A-Za-zÁÉÍÓÚÑáéíóúñ]{2}.*") && !llano(s).matches(".*\\b" + PALABRA + "\\b.*")) return s;
        Matcher m = Pattern.compile("^(?:\\W*\\d*\\W*)?([A-ZÁÉÍÓÚÑ][\\wÁÉÍÓÚÑáéíóúñ]{2,20})\\s?[:-]").matcher(t.replaceFirst("^[\\d +.-]*\\. ", ""));
        if (m.find() && !llano(m.group(1)).matches(PALABRA + "|hola|estimado|alerta|aviso|info")) return m.group(1);
        m = Pattern.compile("(?:c[oó]digo|clave|code|pin) (?:de (?:verificaci[oó]n|acceso|seguridad) )?(?:de|para|for) ([A-ZÁÉÍÓÚÑ][\\wÁÉÍÓÚÑáéíóúñ]{2,20})").matcher(t);
        return m.find() ? m.group(1) : "";
    }

    /** Sin tildes ni mayúsculas y con el mismo largo, para que las posiciones coincidan con las del texto original. */
    static String llano(String t) {
        StringBuilder b = new StringBuilder(t.length());
        for (int i = 0; i < t.length(); i++) {
            char k = Character.toLowerCase(t.charAt(i));
            String n = k < 128 || k == 'ñ' ? null : java.text.Normalizer.normalize(String.valueOf(k), java.text.Normalizer.Form.NFD);
            b.append(n == null || n.isEmpty() ? k : n.charAt(0));
        }
        return b.toString();
    }

    /** «4, 8, 2, 9, 1, 3»: con pausas, para poder escribirlo mientras se oye. */
    static String deletreado(String codigo) {
        StringBuilder b = new StringBuilder();
        for (char k : codigo.toCharArray()) b.append(b.length() > 0 ? ", " : "").append(k);
        return b.toString();
    }

    static final String CUIDADO = "No se lo dictes a nadie, ni al banco.";

    static String dicho(Codigo c, String por) {
        return "Te llegó un código" + (c.de.isEmpty() ? "" : " de " + c.de) + (por == null || por.isEmpty() ? "" : ", " + por) + ": " + deletreado(c.codigo) + ". "
            + (c.pago ? "Es para autorizar un pago" + (c.valor.isEmpty() ? "" : " de " + c.valor) + ": si tú no lo hiciste, no lo uses. " : "") + CUIDADO;
    }
    static String repetido(Codigo c) { return deletreado(c.codigo) + ". Otra vez: " + deletreado(c.codigo) + "."; }
    /** Con el celular bloqueado: que llegó, sin decirlo. */
    static final String BLOQUEADO = "Te llegó un código. Desbloquea y te lo digo.";
    /** En plena llamada: nunca se lee. */
    static final String EN_LLAMADA = "Te llegó un código. No se lo dictes a quien te llama. Te lo leo cuando cuelgues.";
    /** Android 15 en adelante le tapa los códigos a las apps que leen notificaciones. */
    static final String TAPADO = "Te llegó un código, pero tu Android me lo tapa. ¿Abro las notificaciones y te lo leo?";
    static boolean tapado(String texto) {
        return texto != null && llano(texto).matches(".*(?:sensitive notification content hidden|contenido (?:sensible|confidencial)[a-z ]*(?:oculto|ocultado)|se ocult[oa][a-z ]*contenido (?:sensible|confidencial)|contenido de (?:la )?notificacion(?:es)? (?:sensible|confidencial)[a-z ]*).*");
    }

    private static final Pattern PIDE = Pattern.compile("^(?:oye |a ver |bueno |porfa |por favor |nexa )*(?:"
        + "(?:que|cual)(?: es| fue| era)?(?: el| la| mi)? (?:codigo|clave|pin|token|codigo de verificacion)(?: es)?(?: (?:que )?(?:me )?(?:llego|mandaron|enviaron|mando|envio|dieron|acaba de llegar|acaban de mandar))?(?: (?:ahora|ahorita|recien|hoy|por mensaje|al correo|del banco|de verificacion|el .+|la .+|de .+))?"
        + "|(?:lee|leeme|leer|dime|dictame|dicta|repite|repiteme|cantame|dame|muestrame|lee en voz alta)(?: otra vez| de nuevo)?(?: el| la| ese| esa| los)? (?:codigos?|clave|pin|numerito|token)(?: (?:que )?(?:me )?(?:llego|mandaron|enviaron|llegaron))?(?: (?:otra vez|de nuevo|despacio|mas despacio|de verificacion|de seguridad|del .+|de .+|por favor))?"
        + "|(?:me|ya me)? ?(?:llego|mandaron|enviaron)(?: ya)? (?:el|un|algun) (?:codigo|token|pin)(?: .+)?"
        + "|(?:no alcance a (?:ver|leer|oir)|no vi|no lei) (?:el|ese) (?:codigo|numero del codigo)"
        + "|(?:me puedes|puedes|podrias|me) (?:leer|lees|decir|dices|dictar|dictas|repetir|repites) (?:el|ese) (?:codigo|pin|token)(?: .+)?"
        + ")$");
    private static final Pattern PRENDE = Pattern.compile("^(?:nexa )?(?<no>no |ya no |deja de |para de )?(?:lee|leeme|leer|leerme|leas|me leas|dime|decirme|me digas|digas)(?: en voz alta)?(?: siempre)? los codigos(?: (?:cuando|apenas|que) (?:me )?(?:lleguen|llegan|llegue))?(?: en voz alta)?$");

    /** «¿Qué código me llegó?» → el paso `codigo`; «no me leas los códigos» → apagarlo. null si no habla de eso. */
    static String entender(String l) {
        if (l == null) return null;
        l = l.replaceAll("[¿?¡!,.]+", " ").replaceAll("\\s+", " ").trim();
        Matcher x = PRENDE.matcher(l);
        if (x.matches()) return "{\"tipo\":\"codigo\",\"modo\":\"" + (x.group("no") != null ? "apagar" : "prender") + "\"}";
        // Los que no llegan por mensaje: el PIN del celular, un código postal, de barras o de descuento
        if (l.matches(".*\\b(?:postal|barras|qr|descuento|area|promocional|fuente|mi celular|del celular|desbloqueo|wifi|penal|civil|transito|policia)\\b.*")) return null;
        return PIDE.matcher(l).matches() ? "{\"tipo\":\"codigo\"}" : null;
    }
}
