package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 0.7: lo que se paga y se repite. «¿Qué pagos tengo este mes?», «¿qué me falta por pagar?», «ya pagué lo de Railway»,
 * «el arriendo ya quedó pago». Nexa solo recuerda: no paga, no abre el banco y no sabe los valores. Decir «ya lo pagué»
 * cierra esa vez y el recordatorio vuelve en la próxima. Java puro, sin Android: pruebas/RepitePrueba.java.
 */
final class Pagos {
    private Pagos() {}

    private static final String PAGA = "(?:pague|cancele|consigne|abone)";
    private static final Pattern YA = Pattern.compile("^(?:(?:oye|listo|bueno|pues|ah|si|que)[ ,]+)*(?:(?:ya|yo ya|anoche|ayer|hoy|esta manana)[ ,]+)*(?:"
        + "(?:lo |la |los |las |eso )?" + PAGA + "(?<a> .+)?"
        + "|acabo de (?:pagar(?:lo|la)?|cancelar(?:lo|la)?|consignar(?:lo)?)(?<b> .+)?"
        + "|(?:sali|salimos) (?<c>de(?:l)? .+)"
        + "|(?:hice|quedo|esta|deje) (?:listo |hecho |pago |paga |pagado |pagada |cancelado |al dia )?(?<d>(?:lo|el pago|la cuenta|el recibo|la factura) de(?:l)? .+?)"
        + "|(?:esta|quedo|deje) (?:pag[oa]|pagad[oa]|al dia) (?<e>.+)"
        + ")$");
    private static final Pattern YA_AL_REVES = Pattern.compile("^(?:oye |listo |bueno |pues )?(?<x>(?:el|la|lo|los|las|mi|mis) .+?|[a-z0-9]+(?: [a-z0-9]+)?),? (?:ya )?(?:esta|estan|quedo|quedaron|lo|la|los|las)? ?(?:ya )?(?:pag[oa]s?|pagad[oa]s?|cancelad[oa]s?|" + PAGA + ")(?: ya| hoy| ayer| esta manana)?$");

    /** «Ya pagué X»: el paso `recordatorio_hecho` con lo que dijo (vacío si fue «ya lo pagué»), o null. */
    static String hecho(String l, String original) {
        if (l == null || original == null || l.length() != original.length() || l.matches(".*\\b(?:no|cuando|si ya|recuerda|recuerdame|dile|manda|mandale|escribe|escribele|avisa|avisale)\\b.*")) return null;
        String que = null;
        Matcher x = YA.matcher(l);
        if (x.matches()) {
            // «cancelé» puede ser «pagué» o «anulé»: solo cuenta con «ya» o si se dice qué cuenta es (lo decide quien la busca)
            que = "";
            for (String g : new String[] { "a", "b", "c", "d", "e" }) if (x.group(g) != null) que = original.substring(x.start(g), x.end(g)).trim();
            if (l.matches("^(?:pague|cancele|consigne|abone)$")) que = "";
        } else if ((x = YA_AL_REVES.matcher(l)).matches() && l.matches(".*\\bya\\b.*")) que = original.substring(x.start("x"), x.end("x")).trim();
        if (que == null) return null;
        String q = Parecido.llano(que).replaceAll("\\b(?:ya|hoy|ayer|anoche|esta manana|este mes|el de este mes|por fin|gracias)\\b", " ").replaceAll("\\s+", " ").trim();
        if (q.matches("(?:en|con|por|a|al) .*")) return null;                       // «ya pagué en la caja»: eso es charla
        if (q.isEmpty() || q.matches("(?:eso|esto|todo eso|lo|la)")) que = "";
        return "{\"tipo\":\"recordatorio_hecho\",\"texto\":\"" + limpio(que) + "\"}";
    }

    private static String limpio(String t) {
        String s = t.replaceAll("(?iu)\\s+(?:ya|hoy|ayer|anoche|esta mañana|este mes|por fin|gracias)$", "").replaceAll("(?iu)^(?:el pago|la cuenta|el recibo|la factura|lo) (?:de |del )", "").replaceAll("(?iu)^(?:de |del )", "").replaceAll("(?iu)^(?:el pago|la cuenta|el recibo|la factura|lo) (?:de |del )", "").trim();
        return s.replace("\\", "\\\\").replace("\"", "\\\"");
    }

    private static final String CUANDO = "(?<cuando>este mes|(?:de |del |en el )?mes|de este mes|(?:para |de |en )?el (?:otro|proximo) mes|(?:para |de |en )?el mes que (?:viene|entra)|(?:de |para )?esta semana|(?:de |para )?la semana|(?:para )?la (?:otra|proxima) semana|(?:para )?la semana que (?:viene|entra)|hoy|manana|en diciembre|pendientes?|ahora|todavia|aun)";
    private static final Pattern PAGOS = Pattern.compile("^(?:oye |a ver |bueno |nexa )*(?:dime |cuentame |leeme |muestrame |recuerdame |me dices )?(?:"
        + "(?:que|cuales|cuantos|cuantas) (?:son )?(?:(?:los|las|mis) )?(?:pagos?|cuentas|facturas|recibos|deudas|cuotas|obligaciones)(?: (?:que )?(?:tengo|hay|son|me tocan?|me faltan?|faltan?|debo|se me vienen?|se vencen|vencen|me quedan|quedan|pendientes?))*(?: (?:por|que|para) pagar)?"
        + "|(?:que|cuanto|lo que|a quien(?:es)?)(?: cosas)?(?: es lo que)? (?:me toca|tengo que|hay que|me falta|falta|toca|debo|tengo para|me toca a mi|me queda)(?: por| que)? (?:pagar|cancelar)"
        + "|(?:que|cuanto) (?:debo|se me vence|se vence|me vence|me van a cobrar|me cobran)"
        + "|(?:(?:los|mis) )?(?:pagos|cuentas por pagar|deudas)"
        + "|(?:tengo|hay|me falta|me queda)(?: algun| algo| alguna)? ?(?:pagos?|cuentas?|facturas?|recibos?)?(?: (?:por|que|para) pagar)?"
        + ")(?: " + CUANDO + ")?(?: " + CUANDO.replace("<cuando>", "<cuando2>") + ")?$");

    /** «¿Qué pagos tengo este mes?»: el paso `agenda` con `pagos` y hasta cuándo, o null. */
    static String pagos(String l) {
        Matcher x = PAGOS.matcher(l == null ? "" : l);
        if (!x.matches() || !l.matches(".*\\b(?:pag(?:o|os|ar)|cuentas?|facturas?|recibos?|deudas?|cuotas?|obligaciones|cancelar|debo|vence|vencen|cobran|cobrar)\\b.*")) return null;
        String c = (x.group("cuando") == null ? "" : x.group("cuando")) + " " + (x.group("cuando2") == null ? "" : x.group("cuando2"));
        String r = c.matches(".*\\b(?:otro|proximo|que viene|que entra)\\b.*") ? "otro_mes" : c.matches(".*semana.*") ? (c.matches(".*\\b(?:otra|proxima|viene|entra)\\b.*") ? "otra_semana" : "semana") : c.matches(".*\\bhoy\\b.*") ? "hoy" : c.matches(".*\\bmanana\\b.*") ? "manana" : "mes";
        return "{\"tipo\":\"agenda\",\"pagos\":\"" + r + "\"" + (l.matches(".*\\bcuanto\\b.*") ? ",\"cuanto\":true" : "") + "}";
    }

    /** ¿Se paga? Porque lo dijeron al guardarlo o porque el nombre lo dice. */
    static boolean es(Recordatorios.R r) {
        String t = Parecido.llano(r.texto);
        return r.pago || t.matches(".*\\b(?:pagar|pago|pagos|factura|recibo|arriendo|alquiler|cuota|hipoteca|mensualidad|impuesto|predial|soat|tarjeta de credito|suscripcion)\\b.*")
            || !r.repite.isEmpty() && r.repite.startsWith("mes") && t.matches("(?:el |la |los |las |lo de )?(?:luz|agua|gas|internet|celular|servicios|administracion|tarjeta|credito|prestamo|seguro|pension|colegio|universidad|gimnasio|gym|netflix|spotify|disney|youtube|icetex|plan)\\b.*");
    }

    private static Calendar dia0(long t, TimeZone tz) {
        Calendar c = Calendar.getInstance(tz, new Locale("es", "CO")); c.setTimeInMillis(t);
        c.set(Calendar.HOUR_OF_DAY, 0); c.set(Calendar.MINUTE, 0); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0); return c;
    }

    private static final class Vez { Recordatorios.R r; long t; Vez(Recordatorios.R r, long t) { this.r = r; this.t = t; } }

    private static String cosa(Recordatorios.R r) { return r.texto.replaceFirst("(?iu)^(?:pagar|el pago de|pago de) (?:el |la |los |las |lo de )?(?=\\S)", ""); }

    private static String lista(List<Vez> l, long ahora, TimeZone tz) {
        StringBuilder b = new StringBuilder();
        int n = Math.min(l.size(), 6);
        for (int i = 0; i < n; i++) {
            if (i > 0) b.append(i == n - 1 && n == l.size() ? "; y " : "; ");
            b.append(Recordatorios.diaDicho(l.get(i).t, ahora, tz)).append(", ").append(cosa(l.get(i).r));
        }
        if (l.size() > n) b.append("; y ").append(l.size() - n).append(" más");
        return b.toString();
    }

    /** «la luz, del 18 de diciembre; y Railway, de ayer». */
    private static String sueltos(List<Vez> l, long ahora, TimeZone tz) {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < l.size() && i < 6; i++) { String d = Recordatorios.diaDicho(l.get(i).t, ahora, tz); b.append(i == 0 ? "" : i == l.size() - 1 ? "; y " : "; ").append(cosa(l.get(i).r)).append(d.startsWith("el ") ? ", d" + d : ", de " + d); }
        return b.append(l.size() > 6 ? "; y " + (l.size() - 6) + " más" : "").toString();
    }

    /** Los pagos de un tiempo, repartidos como en la lámina 10: los que faltan, los que sonaron sin decir que ya, los pagados y lo que se repite sin ser un pago seguro. */
    private static final class Reparto { final List<Vez> faltan = new ArrayList<>(), sinDecir = new ArrayList<>(), pagados = new ArrayList<>(), otros = new ArrayList<>(); String de; long desde; }

    private static Reparto reparte(List<Recordatorios.R> todos, String rango, long ahora, TimeZone tz) {
        Reparto x = new Reparto();
        Calendar a = dia0(ahora, tz), z = (Calendar) a.clone();
        String de;
        switch (rango == null ? "" : rango) {
            case "hoy": z.add(Calendar.DAY_OF_MONTH, 1); de = "hoy"; break;
            case "manana": a.add(Calendar.DAY_OF_MONTH, 1); z.add(Calendar.DAY_OF_MONTH, 2); de = "mañana"; break;
            case "semana": z.add(Calendar.DAY_OF_MONTH, 7); de = "en los próximos siete días"; break;
            case "otra_semana": a.setFirstDayOfWeek(Calendar.MONDAY); a.set(Calendar.DAY_OF_WEEK, Calendar.MONDAY); a.add(Calendar.DAY_OF_MONTH, 7); z = (Calendar) a.clone(); z.add(Calendar.DAY_OF_MONTH, 7); de = "la otra semana"; break;
            case "otro_mes": a.set(Calendar.DAY_OF_MONTH, 1); a.add(Calendar.MONTH, 1); z = (Calendar) a.clone(); z.add(Calendar.MONTH, 1); de = "el otro mes"; break;
            default: a.set(Calendar.DAY_OF_MONTH, 1); z = (Calendar) a.clone(); z.add(Calendar.MONTH, 1); de = "este mes";
        }
        final long desde = a.getTimeInMillis(), hasta = z.getTimeInMillis();
        x.de = de; x.desde = desde;
        List<Vez> faltan = x.faltan, sinDecir = x.sinDecir, pagados = x.pagados, otros = x.otros;
        for (Recordatorios.R r : todos) {
            if (r.pasos != null && !r.pasos.isEmpty()) continue;
            boolean pago = es(r);
            // Lo que se repite cada mes sin decir que es un pago («Railway») se cuenta aparte: no se asegura que lo sea
            if (!pago && !(r.repite.startsWith("mes:") || r.repite.startsWith("meses:"))) continue;
            List<Vez> van = pago ? faltan : otros;
            if (r.pendiente > 0) (pago ? sinDecir : otros).add(new Vez(r, r.pendiente));
            if (r.hecho >= desde && r.hecho < hasta && pago) pagados.add(new Vez(r, r.hecho));
            if (r.cuando < ahora && pago) { sinDecir.add(new Vez(r, r.cuando)); }
            else if (r.cuando >= desde && r.cuando < hasta) van.add(new Vez(r, r.cuando));
            if (r.repite.isEmpty() || r.repite.startsWith("min:")) continue;
            long t = Math.max(r.cuando, desde - 1);
            for (int i = 0; i < 6; i++) { t = Repite.proxima(r.repite, r.cuando, t, tz); if (t < 0 || t >= hasta) break; if (t >= desde) van.add(new Vez(r, t)); }
        }
        java.util.Comparator<Vez> orden = (p, q) -> Long.compare(p.t, q.t);
        faltan.sort(orden); sinDecir.sort(orden); pagados.sort(orden); otros.sort(orden);
        return x;
    }

    /** Un renglón de la pantalla «Pagos de diciembre». */
    static final class Fila { final Recordatorios.R r; final String dia, texto, sub; Fila(Recordatorios.R r, String dia, String texto, String sub) { this.r = r; this.dia = dia; this.texto = texto; this.sub = sub; } }
    static final class Vista { String titulo = "", dicho = ""; final List<Fila> queda = new ArrayList<>(), sinDecir = new ArrayList<>(), pagados = new ArrayList<>(), otros = new ArrayList<>(); }

    /** Lo mismo que se dice, para dibujarlo (lámina 10). */
    static Vista vista(List<Recordatorios.R> todos, String rango, long ahora, TimeZone tz) {
        Reparto x = reparte(todos, rango, ahora, tz);
        Vista v = new Vista();
        Calendar c = dia0(x.desde, tz);
        switch (rango == null ? "" : rango) {
            case "hoy": v.titulo = "Pagos de hoy"; break;
            case "manana": v.titulo = "Pagos de mañana"; break;
            case "semana": v.titulo = "Pagos de estos 7 días"; break;
            case "otra_semana": v.titulo = "Pagos de la otra semana"; break;
            default: v.titulo = "Pagos de " + Repite.MESES[c.get(Calendar.MONTH)];
        }
        v.dicho = dichos(todos, rango, false, ahora, tz);
        for (Vez q : x.faltan) v.queda.add(fila(q, cada(q.r) + ", a las ", tz));
        for (Vez q : x.sinDecir) {
            String d = Recordatorios.diaDicho(q.t, ahora, tz);
            v.sinDecir.add(fila(q, "Era " + d, tz));
        }
        for (Vez q : x.pagados) v.pagados.add(fila(q, q.r.repite.isEmpty() ? "Ya quedó" : "Vuelve " + Recordatorios.diaDicho(q.r.cuando, ahora, tz), tz));
        for (Vez q : x.otros) v.otros.add(fila(q, cada(q.r) + ", a las ", tz));
        return v;
    }
    private static String cada(Recordatorios.R r) { return r.repite.isEmpty() ? "Una vez" : Repite.cadaCuanto(r.repite); }
    private static Fila fila(Vez q, String sub, TimeZone tz) {
        Calendar c = Calendar.getInstance(tz, new Locale("es", "CO")); c.setTimeInMillis(q.t);
        String s = cosa(q.r); s = s.isEmpty() ? "Un pago" : s.substring(0, 1).toUpperCase(new Locale("es")) + s.substring(1);
        if (sub.endsWith(", a las ")) { String h = Recordatorios.horaCorta(q.t, tz); sub = sub.substring(0, sub.length() - 4) + (h.startsWith("1 ") || h.startsWith("1:") ? "la " : "las ") + h; }
        return new Fila(q.r, String.valueOf(c.get(Calendar.DAY_OF_MONTH)), s, sub);
    }

    /** Los pagos de ese tiempo: los que faltan, los que sonaron sin que dijeran que ya, y los ya pagados. */
    static String dichos(List<Recordatorios.R> todos, String rango, boolean cuanto, long ahora, TimeZone tz) {
        Reparto x = reparte(todos, rango, ahora, tz);
        final String de = x.de;
        final List<Vez> faltan = x.faltan, sinDecir = x.sinDecir, pagados = x.pagados, otros = x.otros;
        String D = de.substring(0, 1).toUpperCase() + de.substring(1);
        StringBuilder b = new StringBuilder();
        if (faltan.isEmpty() && sinDecir.isEmpty() && pagados.isEmpty() && otros.isEmpty())
            return "No tengo pagos anotados para " + de.replace("en los próximos", "los próximos") + ". Si quieres, dime «el 24 de cada mes, la luz, acuérdame».";
        if (!faltan.isEmpty()) b.append(D).append(faltan.size() == 1 ? " te queda un pago: " : " te quedan " + faltan.size() + " pagos: ").append(lista(faltan, ahora, tz)).append('.');
        else if (!pagados.isEmpty() && sinDecir.isEmpty()) b.append(D).append(" ya no te queda ningún pago de los que tengo anotados.");
        else if (sinDecir.isEmpty()) b.append(D).append(" no tengo ningún pago anotado.");
        if (!sinDecir.isEmpty()) b.append(b.length() > 0 ? " " : "").append("No me has dicho si ya pagaste ").append(sueltos(sinDecir, ahora, tz)).append('.');
        if (!pagados.isEmpty()) { List<String> n = new ArrayList<>(); for (Vez v : pagados) if (!n.contains(cosa(v.r))) n.add(cosa(v.r)); b.append(" Ya pagaste: ").append(String.join(", ", n)).append('.'); }
        if (!otros.isEmpty()) b.append(" También te recuerdo, cada mes: ").append(lista(otros, ahora, tz)).append('.');
        if (cuanto) b.append(" Los valores no los sé: solo guardo qué es y cuándo.");
        return b.toString().trim();
    }

    /** Lo que responde al «ya lo pagué», según lo que hizo Repite.cerrar. */
    static String cerrado(Recordatorios.R r, String como, long ahora, TimeZone tz) {
        String proximo = r.repite.isEmpty() ? "" : " Te lo vuelvo a recordar " + Recordatorios.diaDicho(r.cuando, ahora, tz) + ".";
        String q = r.texto.isEmpty() ? "eso" : r.texto;
        if ("ya".equals(como)) return "Ya lo tenía como hecho: " + q + "." + proximo;
        return "Listo, " + q + " ya quedó." + proximo;
    }
}
