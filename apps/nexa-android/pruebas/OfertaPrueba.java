package com.lurveta.nexa;

import java.nio.file.*;

/** 0.7: lo que se dice cuando algo viene con un plan, y que toda oferta pase por el mismo sitio. */
public class OfertaPrueba {
    static int bien, mal;
    static void ok(String q, boolean b, Object v) { if (b) bien++; else { mal++; System.out.println("  ✗ " + q + "\n      " + v); } }
    public static void main(String[] a) throws Exception {
        for (String id : Oferta.ids()) for (boolean mejora : new boolean[] { false, true }) {
            String p = Oferta.plan(id, ""), d = Oferta.dicho(id, p, mejora);
            ok(id + ": dice con qué plan viene", d.matches("^[^.]*vienen? con " + Oferta.nombre(p) + "\\. .*"), d);
            ok(id + ": dice qué hace y qué sigue gratis", d.split("(?<=[.»]) (?=[A-ZÁÉÍÓÚ«])").length >= 3 && d.matches(".*(?:gratis|sin plan|siempre|sigue|siguen).*"), d);
            ok(id + ": cabe en la hoja", Oferta.cuerpo(id, mejora).length() <= 190, Oferta.cuerpo(id, mejora).length() + " " + d);
            ok(id + ": sin raya ni «de el»", !d.matches(".*(?:—| de el ).*"), d);
        }
        for (String id : Oferta.ids()) for (boolean mejora : new boolean[] { false, true }) { String d = Oferta.todavia(id, mejora); ok("apagada en el servidor, no se vende: " + id, d.startsWith("Todavía no") && !d.matches("(?s).*\\b(?:Premium|Avanzado)\\b.*"), d); }
        ok("el plan lo dice el servidor", Oferta.plan("alertas", "premium").equals("premium") && Oferta.dicho("alertas", "premium", false).contains("viene con Premium."), Oferta.dicho("alertas", "premium", false));
        ok("si el servidor no lo dice, el de siempre", Oferta.plan("alertas", "").equals("avanzado") && Oferta.plan("alertas", "null").equals("avanzado"), "");
        ok("en Gratis, el horario no dice que lo demás de «Contesto por ti» sigue igual", !Oferta.dicho("contesto_fino", "avanzado", false).contains("sigue igual") && Oferta.dicho("contesto_fino", "avanzado", true).endsWith("Lo demás de «Contesto por ti» sigue igual."), Oferta.dicho("contesto_fino", "avanzado", false));
        ok("en Gratis no dice que sus rutinas siguen", !Oferta.dicho("varios_equipos", "avanzado", false).contains("siguen igual"), Oferta.dicho("varios_equipos", "avanzado", false));
        ok("con la publicación lista, «di publícala»; sin preparar nada, no", Oferta.cuerpo("publicar_luego", true).contains("«publícala»") && !Oferta.cuerpo("publicar_luego", false).contains("«publícala»"), "");
        for (String id : Oferta.ids()) for (boolean mejora : new boolean[] { false, true }) ok("cabe en su hoja, seis renglones: " + id, Oferta.cuerpo(id, mejora).length() <= 154, Oferta.cuerpo(id, mejora).length() + " " + Oferta.cuerpo(id, mejora));
        // Ayudando a ver, leer o llamar no se ofrece nada; con cualquier otra orden, sí
        for (String t : "pantalla pantalla_sigue camara mirar mensajes avisos codigo estafa llamar".split(" ")) ok("ayuda: " + t, Oferta.asiste(t), "");
        for (String t : "estilo creador dia trato ausencia auto_crear publicar lurveta crear encargo brillo volumen musica decir alarma recordatorio".split(" ")) ok("no es ayuda: " + t, !Oferta.asiste(t), "");
        ok("sin nada que decir, se acaba ahí", Oferta.dura("") == 0 && Oferta.dura(null) == 0, ""); ok("lo corto dura poco", Oferta.dura("Es un billete de 20 mil pesos.") < 6000, Oferta.dura("Es un billete de 20 mil pesos."));
        String trozo = "En la pantalla dice: " + "una línea de texto. ".repeat(10); ok("lo largo, lo que tarda en leerlo", Oferta.dura(trozo) > 14000 && Oferta.dura(trozo) < 25000, Oferta.dura(trozo));
        ok("nunca más de tres minutos", Oferta.dura("x".repeat(9000)) == 180000, "");
        // La pregunta que dejó: el freno dura lo que dure abierta esa misma, sin otro reloj
        Object sigo = new Object(), otra = new Object();
        ok("mientras lo hace, ayuda", Oferta.ayudando(1, 9, 0, null, null), ""); ok("mientras lo dice, ayuda", Oferta.ayudando(0, 9, 10, null, null), ""); ok("dicho y sin pregunta, ya no", !Oferta.ayudando(0, 10, 10, null, null), "");
        ok("con «¿Sigo?» abierto sigue, por mucho que tarde", Oferta.ayudando(0, 9999999, 10, sigo, sigo), ""); ok("contestada, descartada o vencida, ya no", !Oferta.ayudando(0, 99, 10, sigo, null), "");
        ok("una orden nueva que deja otra pregunta la suelta", !Oferta.ayudando(0, 99, 10, sigo, otra), ""); ok("una pregunta que no es de ayuda no calla nada", !Oferta.ayudando(0, 99, 0, null, otra), "");
        ok("páginas: si las trae Premium, dice los dos planes", Oferta.creaciones("premium").equals("Crear páginas, modelos y archivos viene con Premium y con Avanzado."), Oferta.creaciones("premium"));
        ok("páginas: hoy el servidor las da con Avanzado, y eso dice", Oferta.creaciones("avanzado").equals("Crear páginas, modelos y archivos viene con Avanzado."), Oferta.creaciones("avanzado"));
        // El código: ninguna otra pieza arma una hoja de plan por su cuenta. Las que ofrecen algo más (encargos y creaciones) preguntan antes si se puede
        if (a.length > 0) try (DirectoryStream<Path> d = Files.newDirectoryStream(Paths.get(a[0]), "*.java")) {
            for (Path p : d) {
                String n = p.getFileName().toString(), s = new String(Files.readAllBytes(p), "UTF-8"); if (n.matches("Oferta(?:Nexa)?\\.java")) continue;
                boolean ofrece = s.contains("\"Eso viene con ") || s.matches("(?s).*\"Ver (?:Premium|Avanzado)\".*");
                if (n.equals("ManosNexa.java")) continue;      // «Contesto por ti»: lo une el hilo dueño de ese archivo
                ok(n + ": las ofertas pasan por OfertaNexa", !ofrece || s.contains("OfertaNexa.ahoraNo("), n);
            }
        }
        System.out.println("Ofertas: " + bien + " bien · " + mal + " mal"); if (mal > 0) System.exit(1);
    }
}
