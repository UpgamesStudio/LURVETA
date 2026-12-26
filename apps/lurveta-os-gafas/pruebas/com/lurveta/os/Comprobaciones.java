package com.lurveta.os;

/** Lo que se puede comprobar sin Android: la óptica, lo que se dibuja, qué se bloquea y que la falla de la cámara avise. */
public final class Comprobaciones {
    static int bien, mal;
    static void es(String q, boolean ok) { if (ok) bien++; else mal++; System.out.println((ok ? "✓ " : "✗ ") + q); }
    static boolean cerca(double a, double b, double e) { return Math.abs(a - b) <= e; }

    public static void main(String[] a) {
        // ── Óptica ──
        Optica o = new Optica(); double[] i = o.mira(0, .5, .5, true), d = o.mira(1, .5, .5, true); es("el centro de cada ojo mira al frente", cerca(i[0], 0, 1e-6) && cerca(i[1], 0, 1e-6) && cerca(d[0], 0, 1e-6));
        double[] l = o.mira(0, 0, .5, true), r = o.mira(0, 1, .5, true), ar = o.mira(0, .5, 0, true), ab = o.mira(0, .5, 1, true); double ancho = Math.toDegrees(Math.atan(Math.abs(l[0])) + Math.atan(Math.abs(r[0]))), alto = Math.toDegrees(Math.atan(Math.abs(ar[1])) + Math.atan(Math.abs(ab[1])));
        es("las gafas de 46° dan unos 41° × 23° (dan " + Math.round(ancho) + "° × " + Math.round(alto) + "°)", cerca(ancho, 40.6, 1.5) && cerca(alto, 23.5, 1.5)); es("la izquierda queda a la izquierda", l[0] * r[0] < 0);
        double[] c0 = o.enCamara(0, 0, 0), c1 = o.enCamara(1, 0, 0); es("lo que está al frente cae cerca del centro de cada cámara", cerca(c0[0], .5, .05) && cerca(c1[0], .5, .05) && cerca(c0[1], .5, .12));
        o.zoom = 2; double[] z = o.enCamara(0, .2, 0); o.zoom = 1; double[] n = o.enCamara(0, .2, 0); es("acercar al doble mira la mitad del ancho", cerca((z[0] - .5) * 2, n[0] - .5, .02));
        double[] pi = o.enPanel(0, 0, 0, false), pd = o.enPanel(1, 0, 0, false); es("el panel se ve un poco cruzado, a su distancia, no en el infinito", pi[0] != pd[0] && cerca(pi[0] + pd[0], 1, 1e-6)); es("el panel queda centrado", cerca(pi[1], .5, .02));
        float[] m = o.malla(0, 40, true); es("la malla trae todos sus puntos y ninguno roto", m.length == 41 * 41 * Optica.POR_PUNTO && sano(m)); short[] t = Optica.triangulos(40); boolean ok = t.length == 40 * 40 * 6; for (short x : t) ok &= x >= 0 && x < 41 * 41; es("los triángulos apuntan a puntos que existen", ok);
        Optica v = new Optica(); v.gafas = false; es("la del visor de lupas tampoco trae puntos rotos", sano(v.malla(0, 40, true)) && sano(v.malla(1, 40, true)));

        // ── Lo que se ve encima ──
        Hud h = nuevo(); h.conCamara = true; h.camaraViva = true; corre(h, 1); es("con imagen no avisa", !h.ciego() && h.vista() > .99);
        h.camaraViva = false; corre(h, 1); es("con tapas y sin imagen, avisa y casi apaga lo de atrás", h.ciego() && h.tapado() > .95 && h.vista() < .2); h.camaraViva = true; corre(h, 1.5); es("cuando vuelve la imagen, se quita el aviso", !h.ciego() && h.tapado() < .02);
        h.conCamara = false; h.transparente = true; h.camaraViva = false; corre(h, 1); es("sin tapas no hay aviso: el mundo se ve directo", !h.ciego());
        Hud e = new Hud(); e.hz.medidor(lz); corre(e, 3); es("mientras enciende no deja ver la cámara", e.vista() == 0 && e.encendiendo()); e.listo(); corre(e, 1); es("al terminar de encender, sí", e.vista() > .99 && !e.encendiendo());
        corre(e, 2); es("en reposo no hay que volver a dibujar", e.quieta()); e.aviso("Mamá", "Hola"); es("con un aviso, sí", !e.quieta()); corre(e, 9); es("el aviso se va solo", e.quieta());
        for (int k = 0; k < 50; k++) e.aviso("x", "y"); corre(e, 200); es("cincuenta avisos seguidos no lo atascan", e.quieta());

        e.aviso("Mamá", "Hola"); e.aviso("Camila", "Ya voy"); corre(e, 1); e.sinAvisos(); corre(e, 1.5); es("al bloquear el celular, los avisos dejan de verse", e.quieta());

        // ── Bancos ──
        for (String p : new String[] { "com.nequi.MobileApp", "com.davivienda.daviplataapp", "com.todo1.mobile", "com.bancolombia.app", "com.nu.production", "co.com.bbva.mb", "com.binance.dev", "com.x8bit.bitwarden", "com.google.android.apps.walletnfcrel" }) if (!p.equals("com.todo1.mobile")) es("no muestra avisos de " + p, Vetadas.paquete(p));
        for (String p : new String[] { "com.whatsapp", "com.google.android.gm", "com.lurveta.nexa", "com.android.menu", "com.spotify.music" }) es("sí muestra los de " + p, !Vetadas.paquete(p));
        System.out.println("COMPROBACIONES: " + bien + " bien · " + mal + " mal"); if (mal > 0) System.exit(1);
    }
    private static boolean sano(float[] m) { for (float x : m) if (Float.isNaN(x) || Float.isInfinite(x)) return false; return true; }
    private static LapizPC lz; private static Hud nuevo() { if (lz == null) try { lz = new LapizPC(Hud.W, Hud.H, 1, "app/src/main/assets/outfit-500.ttf"); } catch (Exception e) { throw new IllegalStateException(e); } Hud h = new Hud(); h.hz.medidor(lz); h.listo(); corre(h, 1); return h; }
    private static void corre(Hud h, double s) { for (int i = 0; i < s * 60; i++) h.tick(1 / 60.); }
}
