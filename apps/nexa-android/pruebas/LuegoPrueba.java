package com.lurveta.nexa;

import java.util.*;

/** 0.7, lámina 13-4: publicar a una hora. */
public class LuegoPrueba {
    static int bien, mal; static final TimeZone TZ = TimeZone.getTimeZone("America/Bogota");
    static long en(int dia, int h, int m) { Calendar c = Calendar.getInstance(TZ); c.clear(); c.set(2026, Calendar.DECEMBER, dia, h, m); return c.getTimeInMillis(); }
    static final long AHORA = en(26, 14, 10);     // sábado, 2 y 10 de la tarde
    static void ok(String q, boolean b, Object v) { if (b) bien++; else { mal++; System.out.println("  ✗ " + q + "\n      " + v); } }
    static void vale(String f, long t) { long r = Luego.enVezDeSi(f, AHORA, TZ, new String[1]); ok("¿lo publico? «" + f + "»", r == t, r + " " + new Date(r)); }
    static void pregunta(String... fs) { for (String f : fs) { long r = Luego.enVezDeSi(f, AHORA, TZ, new String[1]); ok("«" + f + "» pregunta la hora", r == -2, r); } }
    static void otra(String... fs) { for (String f : fs) { long r = Luego.enVezDeSi(f, AHORA, TZ, new String[1]); ok("«" + f + "» no es una hora", r == 0, r); } }
    static void da(String f, String... trae) { String r = Luego.entender(f, AHORA, TZ); boolean b = r != null; for (String t : trae) b &= r != null && r.contains(t); ok("«" + f + "»", b, r); }
    static void no(String... fs) { for (String f : fs) { String r = Luego.entender(f, AHORA, TZ); ok("«" + f + "» no es de esto", r == null, r); } }
    public static void main(String[] a) throws Exception {
        // Con el borrador leído
        long seis = en(26, 18, 0), nueve = en(27, 9, 0);
        for (String f : new String[] { "publícala a las 6", "a las 6", "a las 6 de la tarde", "no, mejor a las 6", "sí, pero a las seis", "déjala para las 6", "déjala lista para las 6 de la tarde", "prográmala a las 6", "que salga a las 6 pm", "ahora no, a las 6", "mejor publícala a las 18:00", "sí, súbela a las 6", "todavía no, a las 6 de la tarde por favor", "la quiero para las 6", "a las 6 en punto" }) vale(f, seis);
        for (String f : new String[] { "mañana a las 9", "déjala para mañana a las 9 de la mañana", "mejor mañana a las nueve de la mañana", "prográmala para mañana a las 9 am", "publícala mañana a las 9 de la mañana" }) vale(f, nueve);
        vale("en una hora", AHORA + 3600000L); vale("dale, en media hora", AHORA + 1800000L); vale("publícala en dos horas", AHORA + 7200000L); vale("el lunes a las 8 de la noche", en(28, 20, 0)); vale("a las 7 y media", en(26, 19, 30));
        pregunta("más tarde", "déjala para más tarde", "no, más tarde", "después", "mejor luego", "mañana", "déjala para mañana", "el lunes", "publícala más tarde");
        otra("sí", "no", "sí, publícala", "cámbiale el título", "ponle Musicor 6", "qué hora es", "cuánto pesa", "recuérdame a las 6 pagar la luz", "llama a mamá a las 6", "cancela", "pon una alarma a las 6");
        // De una sola vez
        da("publica musicor.apk a las 6", "\"tipo\":\"publicar\"", "\"archivo\":\"musicor.apk\"", "" + seis); da("a las 6 de la tarde publica musicor.apk", "musicor.apk", "" + seis);
        da("publica musicor punto apk mañana a las 9 de la mañana en Lurveta", "musicor.apk", "" + nueve); da("quiero publicar musicor.apk a las 6 de la tarde", "musicor.apk", "" + seis);
        da("sube notas.zip a Lurveta a las 6", "notas.zip", "" + seis); da("nexa, programa publicar musicor.apk para las 6", "musicor.apk", "" + seis); da("mañana a las 9 de la mañana publicas musicor.apk", "musicor.apk", "" + nueve);
        da("publica musicor.apk y ponle Musicor a las 6", "ponle Musicor", "" + seis);
        // Las guardadas
        for (String f : new String[] { "qué tengo para publicar", "qué publicaciones tengo programadas", "tengo publicaciones pendientes", "muéstrame las publicaciones programadas", "qué hay programado para publicar", "cuáles publicaciones tengo pendientes", "a qué hora sale la publicación" }) da(f, "\"lista\"");
        for (String f : new String[] { "cancela la publicación programada", "ya no publiques Mapa de notas", "cancela la publicación de las 6", "mejor no publiques eso", "quita la publicación pendiente", "no publiques nada todavía", "borra la publicación programada" }) da(f, "\"quitar\"");
        da("ya no publiques Mapa de notas", "mapa de notas"); da("cambia la publicación para las 8 de la noche", "\"mover\"", "" + en(26, 20, 0)); da("pasa la publicación para mañana a las 9 de la mañana", "\"mover\"", "" + nueve); da("mueve la publicación programada a las 8 de la noche", "\"mover\"", "" + en(26, 20, 0));
        da("publica ya la que tengo programada", "\"ya\""); da("publica la publicación pendiente", "\"ya\""); da("saca ya la que dejé lista", "\"ya\""); da("publica la que tengo lista", "\"ya\"");
        no("publica musicor.apk", "a las 6 llama a mamá", "borra la publicación", "borra mi última publicación de Lurveta", "publica una foto en Instagram a las 6", "súbele el volumen a las 6", "recuérdame publicar a las 6", "qué publicaron los que sigo", "a las 6 salió la publicación de Nati", "cómo va mi última publicación", "sube la música a las 6", "no", "cancela", "ayúdame a publicar", "cuántas publicaciones tengo", "yo publiqué eso a las 6");
        // Guardar y decir
        List<Luego.P> l = new ArrayList<>(); Luego.P p = new Luego.P(); p.id = "a"; p.cuando = seis; p.titulo = "Mapa de notas 2"; l.add(p);
        ok("a su hora: «esta hora»", Luego.para(seis, seis + 40000, TZ).equals("esta hora"), Luego.para(seis, seis + 40000, TZ)); ok("tarde: cuál era", Luego.para(seis, seis + 70 * 60000L, TZ).equals("las 6 de la tarde"), Luego.para(seis, seis + 70 * 60000L, TZ));
        ok("la pide antes: para cuándo está", Luego.para(nueve, AHORA, TZ).equals("mañana a las 9 de la mañana"), Luego.para(nueve, AHORA, TZ));
        ok("lo dicho", Luego.dicho(seis, AHORA, TZ).equals("hoy a las 6 de la tarde") && Luego.dicho(nueve, AHORA, TZ).equals("mañana a las 9 de la mañana") && Luego.dicho(en(28, 18, 30), AHORA, TZ).equals("el lunes 28 a las 6 y media de la tarde"), Luego.dicho(en(28, 18, 30), AHORA, TZ));
        ok("la cabeza", Luego.son(seis, TZ).equals("Son las 6 de la tarde") && Luego.son(en(26, 13, 0), TZ).equals("Es la 1 de la tarde"), Luego.son(en(26, 13, 0), TZ)); ok("cuál", Luego.cual(l, "") == l.get(0) && Luego.cual(l, "mapa de notas") == l.get(0) && Luego.cual(l, "zapatos") == null, null);
        ok("lista", Luego.lista(l, AHORA, TZ).equals("Tienes una lista: «Mapa de notas 2», hoy a las 6 de la tarde. A la hora te pregunto; sin tu «sí» no sale."), Luego.lista(l, AHORA, TZ));
        System.out.println("Luego: " + bien + " bien · " + mal + " mal"); if (mal > 0) System.exit(1);
    }
}
