package com.lurveta.nexa;

import java.net.URI;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Las reglas de comprar un plan dentro de Nexa (0.7), sin Android para probarlas solas (pruebas/CompraPrueba.java).
 *
 * El pago ocurre en la ventana de Mercado Pago o PayPal, encima de Nexa: ahí paga la persona. Nexa no lee, no captura, no toca
 * ni escribe en esa ventana, y nada de lo que vuelva de ella enciende un plan: eso lo decide el servidor con el proveedor.
 */
final class Compra {
    private Compra() {}

    /** Cuánto puede quedar abierta la ventana sin que Nexa vuelva a mirar el navegador (lo que vive la compra en el servidor). */
    static final long VIVE_MS = 60 * 60_000L;
    private static final List<String> DOMINIOS = Arrays.asList("mercadopago.com", "mercadopago.com.co", "mercadopago.com.ar", "mercadopago.com.mx", "mercadopago.com.br", "mercadopago.com.pe", "mercadopago.com.uy", "mercadopago.com.ec", "mercadopago.com.ve", "mercadopago.cl", "paypal.com");
    private static final Pattern ID = Pattern.compile("[a-f0-9]{24}");
    private static final Pattern VUELTA = Pattern.compile("lurvetanexa://compra/([a-f0-9]{24})(?:\\?no=1)?/?");

    /** Solo se abre la página de pago de Mercado Pago o PayPal, por https, sin usuario ni puerto raro en la dirección. */
    static boolean ventana(String url) {
        try {
            URI u = new URI(url == null ? "" : url);
            if (!"https".equalsIgnoreCase(u.getScheme()) || u.getHost() == null || u.getRawUserInfo() != null || (u.getPort() != -1 && u.getPort() != 443)) return false;
            String h = u.getHost().toLowerCase(Locale.ROOT);
            for (String d : DOMINIOS) if (h.equals(d) || h.endsWith("." + d)) return true;
        } catch (Exception ignorada) { /* no es una dirección */ }
        return false;
    }

    static boolean id(String id) { return id != null && ID.matcher(id).matches(); }

    /** El número de compra con el que vuelve la ventana, o "" si el enlace no es de los nuestros. Volver no quiere decir «pagado». */
    static String vuelta(String enlace) {
        Matcher m = VUELTA.matcher(enlace == null ? "" : enlace);
        return m.matches() ? m.group(1) : "";
    }
    static boolean dijoQueNo(String enlace) { return !vuelta(enlace).isEmpty() && enlace.contains("?no=1"); }

    /** ¿Esta app de delante es la ventana de pago? abierta: cuándo se abrió (0 = no hay); con: el navegador que la muestra ("" = el que sea). */
    static boolean tapa(String paquete, long abierta, String con, long ahora) {
        if (abierta <= 0 || ahora < abierta || ahora - abierta > VIVE_MS || paquete == null || paquete.isEmpty()) return false;
        return paquete.equals(con) || Vetadas.navegador(paquete);
    }

    // «¿Qué trae Premium?», «quiero el plan avanzado», «cuándo se me vence el plan». Un plan para hoy, con alguien o de datos es otra cosa.
    private static final String EL = "(?:el |los |lo del |tu |tus |mi |un |ese |este )?", PLAN = "(?:plan(?:es)?|suscripcion|membresia)", PREM = "(?:premium|premiun|premiu|avanzado|avansado)";
    private static final Pattern MIO = Pattern.compile("(?:(?:cual|que|como) (?:es|va|esta|anda) mi " + PLAN + "|(?:que|cual) " + PLAN + " tengo|(?:cuando|que dia|hasta cuando) (?:se )?(?:me )?(?:vence|acaba|termina|va|dura|tengo|expira|caduca) " + EL + "(?:" + PLAN + "|" + PREM + ")(?: " + PREM + ")?|cuant[oa]s? (?:dias |tiempo )?(?:me )?(?:quedan?|falta(?:n)?)(?: dias)? (?:de|del|para que se acabe|en) " + EL + "(?:" + PLAN + "|" + PREM + ")(?: " + PREM + ")?|(?:ver|muestrame|mostrar|abre|mira) mi " + PLAN + "|(?:soy|ya soy|todavia soy|sigo siendo) " + PREM + "|(?:tengo|ya tengo|todavia tengo) " + EL + "(?:" + PLAN + " )?" + PREM + ")");
    private static final Pattern PLANES = Pattern.compile("(?:(?:que|cuales|cuantos) " + PLAN + " (?:hay|tienes|tiene nexa|tiene lurveta|ofreces|existen|son|manejas?)|cuales son " + EL + PLAN + "(?: de (?:nexa|lurveta))?|(?:ver|muestrame|mostrar|abre|dime|ensename|quiero ver|quiero comparar|compara|comparar) " + EL + "planes(?: de (?:nexa|lurveta))?|(?:que|como) (?:son|funcionan) " + EL + "planes|(?:cuanto|a como) (?:cuestan|valen|salen|estan) " + EL + "planes|planes(?: de nexa)?|(?:como |quiero )?(?:me suscribo|suscribirme|pagarte|pagar nexa)|cuanto (?:cuesta|vale|cobra) (?:nexa|usarte)|cuanto (?:cobras|cuestas|vales))");
    private static final Pattern UNO = Pattern.compile("(?:(?:que|cual) (?:trae|incluye|tiene|da|ofrece|es|gano con|beneficios tiene|ventajas tiene|ventaja tiene) " + EL + "(?:" + PLAN + " )?" + PREM + "|(?:para )?que (?:sirve|es) " + EL + "(?:" + PLAN + " )?" + PREM + "|(?:cuanto|a como|que precio|que) (?:cuesta|vale|sale|esta|tiene|es) " + EL + "(?:" + PLAN + " )?" + PREM + "|(?:quiero|dame|ver|muestrame|comprar|compra|comprame|compro|como compro|pagar|pagame|activa|activame|activar|renueva|renuevame|renovar|necesito|me interesa|quiero comprar|quiero pagar|quiero renovar|quiero ver|quiero ser|hazme|hacerme|ser|pasame a|cambiame a|subeme a|quiero pasar a|ponme) " + EL + "(?:" + PLAN + " )?" + PREM + "|(?:renueva|renuevame|renovar|quiero renovar) (?:mi |el )?" + PLAN + "|" + PREM + ")");

    /** "" si no habla de los planes de Nexa; si sí, qué pantalla: mio, planes, premium o avanzado. */
    static String pide(String original) {
        String t = Parecido.llano(original);
        for (String antes = ""; !antes.equals(t); ) { antes = t; t = t.replaceFirst("^(?:oye|hola|hey|nexa|porfa|por favor|pues|parce|gracias|eh|a ver|bueno|y|entonces) ", "").replaceFirst(" (?:porfa|por favor|pues|parce|gracias|nexa porfa|ya mismo|de una)$", ""); }
        t = t.replaceFirst("^(?:quisiera|me gustaria) ", "quiero ");
        if (MIO.matcher(t).matches()) return "mio";
        if (PLANES.matcher(t).matches()) return "planes";
        if (UNO.matcher(t).matches()) return t.matches(".*\\bavan[sz]ado\\b.*") ? "avanzado" : t.matches("(?:renueva|renuevame|renovar|quiero renovar).*") && !t.matches(".*\\b" + PREM + "\\b.*") ? "mio" : "premium";
        return "";
    }

    /** Cada cuánto se pregunta por un pago que quedó en revisión, según cuántas veces se ha preguntado. −1: ya no más (el servidor sigue). */
    static long espera(int vez) {
        long[] m = { 1, 2, 5, 10, 15, 30, 60, 120, 240, 480, 720, 720, 720, 720 };
        return vez < 0 || vez >= m.length ? -1 : m[vez] * 60_000L;
    }

    /** Lo que se avisa cuando el pago se resuelve con la persona en otra cosa; "" si aún no hay nada que decir. */
    static String[] aviso(String estado, String nombre) {
        String n = nombre == null || nombre.isEmpty() ? "tu plan" : nombre.replaceAll("\\s+(?:\\d+ días|1 año)$", "");
        if ("aprobada".equals(estado)) return new String[] { "Ya tienes " + n, "Tu pago pasó y el plan quedó encendido, aquí y en Lurveta.com." };
        if ("rechazada".equals(estado)) return new String[] { "El pago no pasó", "No compraste nada y tu asistencia sigue igual. Puedes intentarlo otra vez en Nexa." };
        return new String[] { "", "" };
    }
}
