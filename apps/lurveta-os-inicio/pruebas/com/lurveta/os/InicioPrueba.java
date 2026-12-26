package com.lurveta.os;

import java.util.ArrayList;
import java.util.List;

/** El inicio del celular sin Android: el dedo, el dial, la lista, buscar, Nexa y que nada se salga ni se tape. Uso: InicioPrueba <letra.ttf> */
public final class InicioPrueba {
    static int bien, mal; static void ok(String q, boolean v) { if (v) bien++; else mal++; System.out.println((v ? "✓ " : "✗ ") + q); }
    static List<String> pasa = new ArrayList<>(); static LapizInicioPC lz;
    static Inicio nuevo(double h) {
        Inicio i = InicioPantallas.nuevo(); i.H = h; i.al = new InicioPantallas.Nadie() {
            @Override public void abrir(Inicio.App a) { pasa.add("abrir " + a.nombre); } @Override public void opciones(Inicio.App a) { pasa.add("opciones " + a.nombre); } @Override public void llamar() { pasa.add("llamar"); } @Override public void hablar() { pasa.add("hablar"); }
            @Override public void cancelar() { pasa.add("cancelar"); } @Override public void elige(int k, String s) { pasa.add("elige " + k + " " + s); } @Override public void ajuste(String c) { pasa.add("ajuste " + c); } @Override public void usar(boolean si) { pasa.add("usar " + si); } @Override public void leer() { pasa.add("leer"); } };
        pasa.clear(); i.dibuja(lz); return i;
    }
    static double s = 0;
    static void toca(Inicio i, double x, double y) { i.baja(x, y, s += 1); i.sube(x, y, s += .05); i.tick(.016); i.dibuja(lz); }
    static void toca(Inicio i, String id) { Inicio.Zona z = zona(i, id); toca(i, z.x + z.w / 2, z.y + z.h / 2); }
    static void arrastra(Inicio i, double x, double y, double x1, double y1, double t) { i.baja(x, y, s += 1); int n = 12; for (int k = 1; k <= n; k++) i.corre(x + (x1 - x) * k / n, y + (y1 - y) * k / n, s += t / n); i.sube(x1, y1, s += .001); for (int k = 0; k < 200; k++) i.tick(.016); i.dibuja(lz); }
    static Inicio.Zona zona(Inicio i, String id) { for (Inicio.Zona z : i.zonas) if (z.id.equals(id)) return z; return null; }
    static String ult() { return pasa.isEmpty() ? "" : pasa.get(pasa.size() - 1); }

    public static void main(String[] a) throws Exception {
        lz = new LapizInicioPC(Inicio.W, 960, 1, a[0]); Inicio i = nuevo(857);
        ok("empieza en WhatsApp", i.opcion(i.elegida()).nombre.equals("WhatsApp")); toca(i, 250, 441); ok("tocar la grande la abre", ult().equals("abrir WhatsApp")); toca(i, 260, 521); ok("tocar la de abajo la trae al centro, sin abrirla", i.opcion(i.elegida()).nombre.equals("YouTube") && pasa.size() == 1); toca(i, 260, 361); toca(i, 260, 361); ok("y las de arriba también", i.opcion(i.elegida()).nombre.equals("TikTok"));
        arrastra(i, 260, 400, 260, 474, .5); ok("arrastrar gira el dial", i.opcion(i.elegida()).nombre.equals("Cámara")); arrastra(i, 260, 400, 260, 474, .5); ok("y da la vuelta", i.opcion(i.elegida()).nombre.equals("Lurveta"));
        i.baja(250, 441, s += 1); ok("mantener abre las opciones", i.mantiene() && ult().equals("opciones Lurveta")); i.sube(250, 441, s += 1); ok("y al soltar no abre la app", ult().equals("opciones Lurveta"));
        { String r = i.cortoConHora("Siguiente: llamar al taller de la moto, 4:30 p. m.", 200); ok("lo que sigue se recorta sin perder la hora: " + r, r.endsWith("…, 4:30 p. m.") && lz.ancho(r, 15) <= 201 && i.cortoConHora("Siguiente: turno, 6:00 p. m.", 300).equals("Siguiente: turno, 6:00 p. m.")); }
        java.util.function.Predicate<String> si = n -> true, no = n -> false, gsm = n -> n.equals("112") || n.equals("911");
        ok("emergencia en Colombia: 123, con SIM o si Android lo confirma", Emergencia.numero("co", true, gsm).equals("123") && Emergencia.numero("co", false, si).equals("123"));
        ok("de viaje, el del país donde está", Emergencia.numero("us", true, si).equals("911") && Emergencia.numero("cl", true, gsm).equals("133"));
        ok("sin señal, o sin SIM y sin confirmar: el teclado de Android, no un número adivinado", Emergencia.numero("co", false, gsm).isEmpty() && Emergencia.numero("", true, si).isEmpty() && Emergencia.numero(null, false, si).isEmpty() && Emergencia.numero("zz", false, no).isEmpty());
        toca(i, "tel"); ok("el teléfono llama", ult().equals("llamar")); toca(i, "mic"); ok("el micrófono le habla a Nexa", ult().equals("hablar"));
        arrastra(i, 60, 700, 60, 500, .2); ok("subir el dedo abre todas las apps", i.pantalla.equals("todas")); toca(i, "cerrar"); ok("la equis las cierra", i.pantalla.equals("inicio")); toca(i, "campo"); ok("la caja abre todas para buscar", i.pantalla.equals("todas"));
        i.buscar("camara"); i.dibuja(lz); ok("buscar sin tilde encuentra", i.primera() != null && i.primera().nombre.equals("Cámara")); i.buscar("zzz"); i.dibuja(lz); ok("si no está, lo dice", zona(i, "vacio") != null && i.primera() == null); i.buscar("");
        for (int k = 0; k < 60; k++) i.apps.add(new Inicio.App("z" + k, (char) ('T' + k / 10) + "app " + k, null)); i.dibuja(lz); arrastra(i, 150, 600, 150, 300, .1); ok("la lista corre con impulso", zona(i, "app:Ajustes") == null); toca(i, 372, 740); ok("la Z lleva al final", zona(i, "app:z59") != null); toca(i, 372, 126); ok("y la A al principio", zona(i, "app:Ajustes") != null);
        toca(i, "app:Mapas"); ok("tocar una la abre", ult().equals("abrir Mapas")); ok("atrás vuelve al inicio", i.atras() && i.pantalla.equals("inicio") && !i.atras());
        i.dibuja(lz); i.baja(100, 100, s += 1); ok("mantener la hora abre «Tu inicio»", i.mantiene() && i.pantalla.equals("ajustes")); i.sube(100, 100, s += 1); i.dibuja(lz); toca(i, "volver"); ok("el botón devuelve el inicio de siempre", ult().equals("usar false"));
        toca(i, "fila:casa"); toca(i, "fila:casa"); i.ir("inicio"); i.dibuja(lz); ok("letra grande: hablar", i.modo.equals("grande") && zona(i, "hablar") != null); toca(i, 250, i.H * 398 / 844); ok("y sus cuatro opciones", ult().equals("ajuste chats"));

        { Inicio n = nuevo(857); boolean quieta = n.atiende(); n.nexa("oir", "", "", null, -1); boolean oye = n.atiende(); n.nexa("hacer", "Busco", "", null, .3); boolean hace = n.atiende(); n.nexa("preguntar", "¿Sí?", "", new String[] { "Sí", "No" }, -1); ok("sabe cuándo Nexa espera a la persona, y no la corta si está haciendo algo", !quieta && oye && !hace && n.atiende()); }
        i = nuevo(857); i.nexa("oir", "", "", null, -1); i.nexa("palabras", "llama a mamá", "", null, -1); i.dibuja(lz); ok("Nexa oyendo muestra lo que entiende", i.visible().equals("oye") && zona(i, "dicho").nombre.equals("llama a mamá")); i.nexa("hacer", "Busco a mamá", "", null, .3); i.nexa("hacer", "Marco", "", null, .6); i.nexa("hacer", "Marco", "", null, .7); i.dibuja(lz); ok("y cada paso una sola vez", i.pasos.size() == 2); toca(i, "cancelar"); ok("cancelar le avisa", ult().equals("cancelar"));
        i.nexa("preguntar", "¿Vienes hoy?", "Rosa te escribió", new String[] { "Responder", "Ahora no" }, -1); i.dibuja(lz); toca(i, "op1"); ok("contestar una pregunta", ult().equals("elige 1 Ahora no")); toca(i, 250, 600); ok("lo que tapa la tarjeta no se toca", ult().equals("elige 1 Ahora no")); i.nexa("cosa-nueva", "", "", null, -1); ok("una orden desconocida no rompe nada", i.est.equals("pregunta"));
        i.nexa("decir", "palabra ".repeat(200), "", null, -1); i.dibuja(lz); ok("una respuesta muy larga cabe en la tarjeta", zona(i, "tarjeta").y > 200);

        // Nada se sale ni se tapa, en celulares cortos y largos, en todas las pantallas
        StringBuilder fuera = new StringBuilder(); for (double h : new double[] { 640, 693, 740, 780, 844, 857, 900, 953 }) for (String q : new String[] { "inicio", "todas", "hoy", "ajustes", "grande", "oye", "pregunta" }) {
            i = nuevo(h); if (q.equals("grande")) i.modo = q; else if (q.equals("oye")) i.nexa("oir", "", "", null, -1); else if (q.equals("pregunta")) i.nexa(q.equals("pregunta") ? "preguntar" : q, "¿Sí?", "", new String[] { "Sí", "No" }, -1); else i.pantalla = q; i.dibuja(lz);
            for (Inicio.Zona z : i.zonas) if (z.w > 0 && (z.x < -1 || z.y < -1 || z.x + z.w > Inicio.W + 1 || z.y + z.h > h + 1) && !z.dial) fuera.append(' ').append(q).append(h).append(z.id);
            if (h >= 740) for (Inicio.Zona z : i.zonas) for (Inicio.Zona w : i.zonas) if (z != w && z.boton && w.boton && !z.dial && !w.dial && z.w > 0 && w.w > 0 && !(q.equals("pregunta")) && z.x < w.x + w.w - 1 && w.x < z.x + z.w - 1 && z.y < w.y + w.h - 1 && w.y < z.y + z.h - 1) fuera.append(' ').append(q).append(h).append(z.id).append('×').append(w.id);
            for (Inicio.Zona z : i.zonas) if (z.nombre.trim().isEmpty()) fuera.append(" sin nombre:").append(z.id);
        } ok("nada se sale ni se tapa, y todo tiene nombre" + fuera, fuera.length() == 0);
        i = nuevo(857); i.quieto = false; i.sucio(); i.tick(.016); ok("quieto no vuelve a pintar", !i.vivo()); i.ir("hoy"); i.tick(.016); ok("al cambiar de pantalla sí", i.vivo());
        i = nuevo(857); i.dial = new ArrayList<>(); i.apps = new ArrayList<>(); i.dibuja(lz); toca(i, 250, 441); arrastra(i, 260, 400, 260, 474, .5); i.ir("todas"); i.dibuja(lz); ok("sin apps todavía, no se cae", true);
        for (String k : Inicio.ICONOS.keySet()) if (Inicio.Trazo.leer(Inicio.ICONOS.get(k)).length == 0) ok("icono " + k, false);
        ok("la hora se dice bien", Inicio.decirHora(0).equals("12:00 a. m.") && Inicio.decirHora(12.5).equals("12:30 p. m.") && Inicio.decirHora(16.5).equals("4:30 p. m.") && Inicio.decirHora(23.999).endsWith("a. m."));
        System.out.println("INICIO: " + bien + " bien · " + mal + " mal"); if (mal > 0) System.exit(1);
    }
}
