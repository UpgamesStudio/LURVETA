package com.lurveta.nexa;

import java.util.List;
import java.util.TimeZone;

/** 0.7, láminas 13 y 15: su día, comparar, alertas y su semana, dicho como habla la gente. Sin Android. */
public class CreadorPrueba {
    static int bien, mal;
    static void ok(String que, boolean v, Object dio) { if (v) bien++; else { mal++; System.out.println("  ✗ " + que + "\n      " + dio); } }
    static void da(String f, String... trae) { String r = Ordenes.entender(f); boolean b = r != null && r.contains("\"tipo\":\"creador\""); for (String t : trae) b &= r != null && r.contains(t); ok("«" + f + "»", b, r); }
    static void no(String... fs) { for (String f : fs) { String r = Ordenes.entender(f); ok("«" + f + "» no es de esto", r == null || !r.contains("\"creador\""), r); } }
    static String k(String a, String b) { return "\"" + a + "\":\"" + b + "\""; }

    static Creador.A alerta(String cosa, String pub, long meta) { Creador.A a = new Creador.A(); a.cosa = cosa; a.pub = pub; a.meta = meta; return a; }
    static String van(java.util.List<Creador.A> l) { StringBuilder b = new StringBuilder(); for (Creador.A a : l) b.append(a.cosa.charAt(0)).append(a.pub).append(':').append(a.meta).append(' '); return b.toString().trim(); }
    static java.util.List<Creador.A> de(Creador.A... a) { return new java.util.ArrayList<>(java.util.Arrays.asList(a)); }
    /** Lo que no se alcanzó a decir a su hora, y las alertas que cambian mientras se miran. */
    static void aSuHora() {
        TimeZone co = TimeZone.getTimeZone("America/Bogota"); long ocho = 1798228800000L + 5 * 3600000L;      // viernes 25, 8 de la noche
        ok("encendió 20 minutos tarde: todavía lo dice", Creador.alcanza(ocho, ocho + 20 * 60000L, co), ""); ok("a las 10:59, todavía", Creador.alcanza(ocho, ocho + 179 * 60000L, co), ""); ok("cuatro horas después, no", !Creador.alcanza(ocho, ocho + 4 * 3600000L, co), "");
        ok("pasada la medianoche ya es otro día", !Creador.alcanza(ocho + 3 * 3600000L, ocho + 3 * 3600000L + 90 * 60000L, co), ""); ok("lo que aún no llega no se adelanta", !Creador.alcanza(ocho, ocho - 1000, co), ""); ok("sin nada guardado, nada", !Creador.alcanza(0, ocho, co), "");
        Creador.A f100 = alerta("descargas", "f", 100), f200 = alerta("descargas", "f", 200), m50 = alerta("vistas", "m", 50), s9 = alerta("seguidores", "", 9);
        java.util.List<Creador.A> ll = de(f100); String r = van(Creador.alMirar(de(f100, m50), de(m50), ll, de(f100, m50))); ok("llegó una: se va y queda la otra", r.equals("vm:50") && van(ll).equals("df:100"), r + " / " + van(ll));
        ll = de(f100); r = van(Creador.alMirar(de(f100, m50), de(m50), ll, de(f200, m50))); ok("la cambió a 200 mientras miraba: queda una sola, con 200, y no avisa la de 100", r.equals("vm:50 df:200") && ll.isEmpty(), r + " / " + van(ll));
        ll = de(); r = van(Creador.alMirar(de(f100), de(f100), ll, de(f200))); ok("cambiada sin haber llegado: una sola", r.equals("df:200"), r);
        ll = de(f100); r = van(Creador.alMirar(de(f100, m50), de(m50), ll, de(s9))); ok("quitadas mientras miraba no vuelven, y la nueva no se pierde", r.equals("s:9") && ll.isEmpty(), r);
        ll = de(); r = van(Creador.alMirar(de(f100, m50), de(m50), ll, de(f100, m50))); ok("la publicación ya no está: se deja de vigilar", r.equals("vm:50"), r);
    }
    static void lasAlertas() {
        java.util.List<Creador.A> al = new java.util.ArrayList<>(); for (String[] x : new String[][] { { "descargas", "Focus Timer" }, { "vistas", "Focus Timer" }, { "descargas", "Calculadora" }, { "seguidores", "" } }) { Creador.A z = new Creador.A(); z.cosa = x[0]; z.de = x[1]; al.add(z); }
        for (Object[] x : new Object[][] { { "descargas de Focus", 1 }, { "Focus Timer", 2 }, { "las descargas", 2 }, { "seguidores", 1 }, { "vistas de la calculadora", 0 }, { "calculadora", 1 }, { "otra cosa", 0 } }) ok("alertas de «" + x[0] + "»", Creador.cuales(al, (String) x[0]).size() == (Integer) x[1], Creador.cuales(al, (String) x[0]).size());
    }
    public static void main(String[] a) {
        OrdenInicio.hay = false;
        // Alertas
        for (String f : new String[] { "avísame cuando Focus Timer llegue a 100 descargas", "nexa, avísame cuando Focus Timer llegue a cien descargas", "cuando Focus Timer tenga 100 descargas me avisas", "me avisas cuando Focus Timer pase de 100 descargas", "dime cuando Focus Timer llegue a las 100 descargas",
            "ponme una alerta para cuando Focus Timer llegue a 100 descargas", "apenas Focus Timer alcance 100 descargas avísame", "quiero que me avises cuando Focus Timer llegue a 100 descargas", "avísame si Focus Timer llega a 100 descargas", "avísame cuando mi app Focus Timer tenga 100 descargas" }) da(f, k("que", "alerta"), k("de", "Focus Timer"), k("cosa", "descargas"), k("meta", "100"));
        for (String f : new String[] { "avísame cuando llegue a 100 descargas", "avísame cuando mi proyecto llegue a 100 descargas", "cuando mi publicación tenga cien descargas me avisas", "avísame cuando mi última publicación llegue a 100 descargas", "me avisas cuando llegue a las cien descargas", "avísame cuando mi proyecto llegue a 100" .concat(" descargas"), "avíseme cuando llegue a 100 descargas" })
            { da(f, k("que", "alerta"), k("meta", "100")); ok("«" + f + "» sin nombre", !String.valueOf(Ordenes.entender(f)).contains("\"de\""), Ordenes.entender(f)); }
        da("avísame cuando llegue a mil vistas", k("cosa", "vistas"), k("meta", "1000")); da("avísame cuando tenga 50 comentarios", k("cosa", "comentarios"), k("meta", "50")); da("avísame cuando llegue a quinientos seguidores", k("cosa", "seguidores"), k("meta", "500"));
        da("cuando tenga mil quinientas descargas me avisas", k("meta", "1500")); da("avísame cuando Mapa de notas pase de 10 mil descargas", k("de", "Mapa de notas"), k("meta", "10000")); da("avísame cuando llegue a 1.500 descargas", k("meta", "1500")); da("avísame cuando tenga 200 likes", k("cosa", "favoritos"));
        da("¿qué alertas tengo?", k("que", "alertas")); da("mis alertas", k("que", "alertas")); da("quita la alerta de Focus Timer", k("que", "alerta_quitar"), k("de", "Focus Timer")); da("borra todas mis alertas", k("todas", "si")); da("cancela la alerta", k("que", "alerta_quitar"));
        // Su día y su semana
        for (String f : new String[] { "mi día en Lurveta", "cuéntame mi día en Lurveta", "¿cómo me fue hoy en Lurveta?", "cómo me fue hoy con mis publicaciones", "nexa cómo estuvo hoy en lurveta", "cómo cerró el día en Lurveta" }) da(f, k("que", "dia"));
        for (String f : new String[] { "dime todos los días a las 8 cómo me fue en Lurveta", "todas las noches a las ocho cuéntame cómo me fue en Lurveta", "cada día a las 8 dame el resumen de Lurveta", "cuéntame a diario a las 8 mi día en Lurveta", "todos los días a las ocho de la noche dime cómo va Lurveta" }) da(f, k("que", "hora"), k("cual", "dia"), k("min", "1200"));
        da("cuéntame cada noche cómo me fue en Lurveta", k("cual", "dia")); da("dime mi día en Lurveta a las 9 y media", k("min", "1290")); da("dime siempre a las 7 de la mañana cómo me fue en Lurveta", k("min", "420"));
        for (String f : new String[] { "ya no me digas mi día en Lurveta", "no me cuentes más cómo me fue en Lurveta", "deja de decirme el resumen de Lurveta", "quita el resumen diario" }) da(f, k("que", "apagar"), k("cual", "dia"));
        for (String f : new String[] { "dame el informe semanal", "informe de la semana", "¿cómo me fue esta semana en Lurveta?", "cómo me fue la semana pasada en Lurveta", "el resumen de la semana de Lurveta", "cuéntame cómo me ha ido esta semana en lurveta", "dame el reporte de esta semana" }) da(f, k("que", "semana"));
        da("los domingos a las 6 dame el informe de la semana", k("que", "hora"), k("cual", "semana"), k("min", "1080"), k("dia", "7")); da("cada lunes a las 8 de la mañana cuéntame cómo me fue en Lurveta", k("cual", "semana"), k("min", "480"), k("dia", "1")); da("quiero el informe todas las semanas", k("cual", "semana"));
        da("ya no me des el informe semanal", k("que", "apagar"), k("cual", "semana"));
        // Comparar
        for (String f : new String[] { "¿cuál va mejor, Focus Timer o Mapa de notas?", "compara Focus Timer con Mapa de notas", "compárame Focus Timer y Mapa de notas", "cuál me va mejor Focus Timer o Mapa de notas", "compara mi app Focus Timer contra Mapa de notas", "cuál ha ido mejor, Focus Timer o Mapa de notas", "compara las descargas de Focus Timer con Mapa de notas" }) da(f, k("que", "comparar"), k("a", "Focus Timer"), k("b", "Mapa de notas"));
        da("¿cuál va mejor, esta o la otra?", k("que", "comparar"), k("segura", "si")); da("cuál va mejor, la última o la anterior", k("que", "comparar"));
        // Lo que no es de esto

        no("compara tu carro con el mio y me avisas cuando llegues", "compara este con el tuyo", "compara mi celular con el de ella", "los domingos a las 6 vamos a misa y miramos como nos fue");        no("avísame cuando la batería llegue a 30%", "avísame cuando llegue Nati", "avísame cuando llegue a la casa", "avísame si escribe mamá", "avísame a las 8", "avísame cuando sean las 8", "compara precios de celulares", "compara el iPhone con el Samsung en precio", "¿cómo me fue en el examen?", "cómo estuvo tu día", "mi día estuvo pesado", "esta semana me fue mal", "el informe de la semana lo entrego el lunes",
            "recuérdame el informe de la semana", "dile a Nati que me avise cuando llegue a 100", "pon una alarma a las 8", "todos los días a las 8 pon mi música", "cuando llegue a la casa prende el wifi", "¿cómo va mi última publicación?", "¿qué me comentaron?", "avísame si me comentan en Lurveta", "cuéntame un chiste cada noche", "hoy me fue bien", "ya llegué a cien descargas", "mi app llegó a mil vistas", "el dólar pasó de cuatro mil", "cuál te gusta más, el rojo o el azul");
        // Números y horas
        Object[][] ns = { { "cien", 100L }, { "mil", 1000L }, { "mil quinientas", 1500L }, { "10 mil", 10000L }, { "1.500", 1500L }, { "ciento veinte", 120L }, { "dos mil", 2000L }, { "veinticinco", 25L }, { "treinta y cinco", 35L }, { "un millon", 1000000L }, { "doscientas", 200L }, { "nada", -1L } };
        for (Object[] n : ns) ok("número «" + n[0] + "»", Creador.numero((String) n[0]) == (Long) n[1], Creador.numero((String) n[0]));
        Object[][] hs = { { "a las 8", 1200 }, { "a las 8 de la manana", 480 }, { "a las 9 y media", 1290 }, { "a la una", 780 }, { "a las 12", 720 }, { "a las 12 de la noche", 0 }, { "a las 20", 1200 }, { "a las 6 y cuarto", 1095 }, { "al mediodia", 720 }, { "luego", -1 } };
        for (Object[] h : hs) ok("hora «" + h[0] + "»", Creador.hora((String) h[0]) == (Integer) h[1], Creador.hora((String) h[0]));
        ok("la hora dicha", Creador.horaDicha(1200).equals("las 8 de la noche") && Creador.horaDicha(1080).equals("las 6 de la tarde") && Creador.horaDicha(780).equals("la 1 de la tarde") && Creador.horaDicha(485).equals("las 8:05 de la mañana"), Creador.horaDicha(485));
        TimeZone co = TimeZone.getTimeZone("America/Bogota"); long v = 1798228800000L;       // viernes 25 de diciembre de 2026, 3 p. m. en Colombia
        ok("hoy a las 8", Creador.proxima(1200, 0, v, co) == v + 5 * 3600000L, Creador.proxima(1200, 0, v, co) - v); ok("si ya pasó, mañana", Creador.proxima(840, 0, v, co) == v + 23 * 3600000L, Creador.proxima(840, 0, v, co) - v);
        ok("el domingo a las 6", Creador.proxima(1080, 7, v, co) == v + 51 * 3600000L, (Creador.proxima(1080, 7, v, co) - v) / 3600000.0);
        for (Object[] c : new Object[][] { { "mejor 200", 200L }, { "que sean doscientas", 200L }, { "cámbialo a 500", 500L }, { "no, mejor mil", 1000L }, { "300 descargas", 300L }, { "mejor no", -1L }, { "sí", -1L } }) ok("cambio «" + c[0] + "»", Creador.cambio((String) c[0]) == (Long) c[1], Creador.cambio((String) c[0]));
        Creador.A x = new Creador.A(); x.de = "Focus Timer"; x.pub = "0123"; x.meta = 100; x.van = 62; Creador.A s = new Creador.A(); s.cosa = "seguidores"; s.meta = 1500; List<Creador.A> l = java.util.Arrays.asList(x, s), l2 = Creador.leer(Creador.guardar(l));
        ok("se guardan y se leen", l2.size() == 2 && l2.get(0).de.equals("Focus Timer") && l2.get(0).van == 62 && l2.get(1).meta == 1500 && Creador.leer("dañado\n\n").isEmpty(), Creador.guardar(l2));
        ok("la lista dicha", Creador.lista(l).equals("Tienes 2 alertas: cuando «Focus Timer» llegue a 100 descargas, y cuando llegue a 1.500 seguidores."), Creador.lista(l));
        ok("cumplida", Creador.cumplida(x, 101).equals("¡«Focus Timer» ya tiene 101 descargas! Querías que te avisara a las 100."), Creador.cumplida(x, 101));
        lasAlertas();
        aSuHora();
        System.out.println("Creador: " + bien + " bien · " + mal + " mal"); if (mal > 0) System.exit(1);
    }
}
