package com.lurveta.nexa;

// La segunda comprobación callada de «nexa» (0.6.11), trozo por trozo, igual que la regla medida en medir-ruido.py.
//   javac -d /tmp/o android/app/src/main/java/com/lurveta/nexa/Confirmar.java pruebas/ConfirmarPrueba.java && java -cp /tmp/o com.lurveta.nexa.ConfirmarPrueba
public class ConfirmarPrueba {
    static int bien, mal;
    static void ok(String que, boolean si) { if (si) bien++; else { mal++; System.out.println("  ✗ " + que); } }

    /** Pasa los puntajes (detector, verificador = 0,9 si el detector pasa) y devuelve en qué trozos despertó. */
    static java.util.List<Integer> correr(Confirmar c, float[] sd, float[] nivel, boolean musica) {
        java.util.List<Integer> r = new java.util.ArrayList<>();
        for (int i = 0; i < sd.length; i++) if (c.paso(sd[i], sd[i] >= 0.5f ? 0.9f : 0.1f, nivel == null ? 0.1f : nivel[i], musica)) r.add(i);
        return r;
    }
    static float[] serie(int n, int[] en, float[] vale) { float[] x = new float[n]; for (int i = 0; i < en.length; i++) x[en[i]] = vale[i]; return x; }

    public static void main(String[] a) {
        Confirmar.Regla muda = new Confirmar.Regla(4, 2, 0.85f, 0.5f, 0.9f, -1f);
        Confirmar.Regla dura = new Confirmar.Regla(6, 3, 0.92f, 0.7f, 0.95f, -1f);

        // Sin regla: como antes, el primer trozo que pasa despierta, y luego descansa 2 s
        Confirmar.tranquila = null; Confirmar.ruidosa = null;
        Confirmar c = new Confirmar();
        java.util.List<Integer> r = correr(c, serie(60, new int[] { 10, 11, 20, 40 }, new float[] { .9f, .9f, .9f, .9f }), null, false);
        ok("sin regla: despierta en el primer trozo (" + r + ")", r.size() == 2 && r.get(0) == 10 && r.get(1) == 40);

        // Con la regla callada: un trozo suelto (un ruido parecido) no despierta y no suena nada
        Confirmar.tranquila = muda; Confirmar.ruidosa = muda;
        c = new Confirmar();
        r = correr(c, serie(40, new int[] { 10 }, new float[] { .9f }), null, false);
        ok("un trozo suelto que pasa no despierta (" + r + ")", r.isEmpty() && c.descartados == 1);
        // «nexa» de verdad: varios trozos seguidos y uno bien alto: despierta en cuanto se confirma (2 trozos, 80 ms después)
        c = new Confirmar();
        r = correr(c, serie(40, new int[] { 10, 11, 12 }, new float[] { .88f, .96f, .9f }), null, false);
        ok("«nexa» de verdad despierta al segundo trozo (" + r + ")", r.size() == 1 && r.get(0) == 11);
        // Dos trozos que pasan pero ninguno llega a 0,9: no
        c = new Confirmar();
        r = correr(c, serie(40, new int[] { 10, 11 }, new float[] { .86f, .87f }), null, false);
        ok("sin un trozo bien alto no despierta (" + r + ")", r.isEmpty());
        // Tras un candidato que no se confirmó descansa: lo que pase justo después no cuenta
        c = new Confirmar();
        r = correr(c, serie(60, new int[] { 10, 16, 17, 40, 41 }, new float[] { .9f, .95f, .95f, .95f, .95f }), null, false);
        ok("tras un falso descansa 2 s y luego vuelve a oír (" + r + ")", r.size() == 1 && r.get(0) == 41);
        // Tras despertar, el mismo «nexa» no la despierta otra vez
        c = new Confirmar();
        r = correr(c, serie(60, new int[] { 10, 11, 12, 13, 14, 15, 16 }, new float[] { .95f, .95f, .95f, .95f, .95f, .95f, .95f }), null, false);
        ok("el mismo «nexa» despierta una sola vez (" + r + ")", r.size() == 1);

        // Con música: la regla más exigente
        Confirmar.ruidosa = dura;
        c = new Confirmar();
        r = correr(c, serie(40, new int[] { 10, 11 }, new float[] { .9f, .93f }), null, true);
        ok("con música, dos trozos no bastan (" + r + ")", r.isEmpty());
        c = new Confirmar();
        r = correr(c, serie(40, new int[] { 10, 11, 12, 13 }, new float[] { .93f, .96f, .95f, .9f }), null, true);
        ok("con música, tres trozos fuertes sí (" + r + ")", r.size() == 1 && r.get(0) == 12);
        c = new Confirmar();
        r = correr(c, serie(40, new int[] { 10, 11 }, new float[] { .9f, .93f }), null, false);
        ok("sin música, los mismos dos trozos sí (" + r + ")", r.size() == 1);

        // Con pausa antes del nombre: al llamarla se empieza a hablar; nombrada en mitad de una charla, no
        Confirmar.tranquila = new Confirmar.Regla(4, 2, 0.85f, 0.5f, 0.9f, 0.35f); Confirmar.ruidosa = Confirmar.tranquila;
        float[] charla = new float[40], llamada = new float[40];
        for (int i = 0; i < 40; i++) { charla[i] = 0.2f; llamada[i] = i < 5 ? 0.01f : 0.2f; }
        float[] sd = serie(40, new int[] { 12, 13 }, new float[] { .9f, .95f });
        c = new Confirmar();
        r = correr(c, sd, charla, false);
        ok("nombrada en mitad de una charla (sin pausa antes) no despierta (" + r + ")", r.isEmpty() && c.descartados == 1);
        c = new Confirmar();
        r = correr(c, sd, llamada, false);
        ok("llamada tras un silencio sí despierta (" + r + ")", r.size() == 1 && r.get(0) == 13);
        // La regla se escoge por lo de antes del nombre: en calma, la tranquila; con ruido de fondo, la exigente
        Confirmar.tranquila = muda; Confirmar.ruidosa = dura;
        float[] calma = new float[40], fondo = new float[40];
        for (int i = 0; i < 40; i++) { calma[i] = i < 13 ? 0.002f : 0.2f; fondo[i] = 0.15f; }
        float[] dos = serie(40, new int[] { 20, 21 }, new float[] { .9f, .93f });
        c = new Confirmar(); r = correr(c, dos, calma, false);
        ok("en un cuarto en calma, dos trozos bastan (" + r + ")", r.size() == 1);
        c = new Confirmar(); r = correr(c, dos, fondo, false);
        ok("con ruido de fondo antes del nombre, dos trozos no bastan (" + r + ")", r.isEmpty());
        c = new Confirmar(); r = correr(c, dos, calma, true);
        ok("con música en el teléfono, siempre la exigente (" + r + ")", r.isEmpty());
        Confirmar.tranquila = null; Confirmar.ruidosa = null;
        // Quien dice solo «Nexa» se calla; quien empieza una frase, sigue
        float[] sola = new float[40], frase = new float[40];
        for (int i = 0; i < 40; i++) { sola[i] = i >= 13 && i < 22 ? 0.2f : 0.004f; frase[i] = i < 13 ? 0.004f : i % 5 == 0 ? 0.03f : 0.2f; }
        c = new Confirmar(); correr(c, new float[40], sola, false); ok("«Nexa» y silencio: se calló", c.callo());
        c = new Confirmar(); correr(c, new float[40], frase, false); ok("una frase que sigue: no se calló", !c.callo());
        c = new Confirmar(); ok("recién abierto el micrófono: no se sabe, no", !c.callo());

        System.out.println("CONFIRMAR: " + bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
