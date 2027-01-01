package com.lurveta.nexa;

/** El turno del micrófono, con relojes de mentira: dos oídos educados en el mismo celular y un micrófono que falla. */
public class TurnoMicroPrueba {
    static int bien, mal;
    static void v(String q, boolean ok) { if (ok) bien++; else { mal++; System.out.println("✗ " + q); } }

    /** Un oído como OidoPropio.run(): mira cada tanto si puede, abre, y suelta si ve que otro también graba. */
    static class Oido {
        final TurnoMicro t = new TurnoMicro(); final boolean nuevo; final java.util.Random azar;
        boolean abierto; long desde, mira; int aperturas; long oyo;
        Oido(boolean nuevo, long semilla) { this.nuevo = nuevo; azar = new java.util.Random(semilla); mira = azar.nextInt(400); }
        void paso(long ahora, boolean otroAbierto) {
            if (ahora < mira) return;
            if (!abierto) {
                if (otroAbierto) { t.puede(false, ahora); mira = ahora + 400; return; }
                if (nuevo && !t.puede(true, ahora)) { mira = ahora + 200; return; }
                abierto = true; desde = ahora; aperturas++; t.abrio(ahora); mira = ahora + (nuevo ? 320 : 80); return;
            }
            if (otroAbierto) { abierto = false; oyo += ahora - desde; if (nuevo) t.cerro(TurnoMicro.Cierre.OTRA_APP, ahora - desde, azar.nextDouble()); mira = ahora + (nuevo ? 200 : 400); return; }
            if (nuevo && ahora - desde > TurnoMicro.BUENA) t.seQuedo();
            mira = ahora + (nuevo ? 320 : 80);
        }
    }

    /** Diez minutos de dos oídos en el mismo celular. Android tarda unos 60 ms en anotar quién graba: por eso se pisan. */
    static int[] dos(boolean a, boolean b, long semilla) {
        Oido x = new Oido(a, semilla), y = new Oido(b, semilla * 31 + 7);
        // los dos de antes arrancan a la vez, como al volver a abrirse el servicio
        x.mira = y.mira = 0;
        boolean[] vx = new boolean[7], vy = new boolean[7];
        for (long t = 0; t < 600000; t += 10) {
            int k = (int) (t / 10 % 7);
            boolean veX = vx[k], veY = vy[k];
            x.paso(t, veY); y.paso(t, veX);
            vx[k] = x.abierto; vy[k] = y.abierto;
        }
        return new int[] { x.aperturas + y.aperturas, x.abierto || y.abierto ? 1 : 0 };
    }

    public static void main(String[] a) {
        int viejas = 0, peorNueva = 0, sinNadie = 0;
        for (int s = 1; s <= 300; s++) {
            viejas = Math.max(viejas, dos(false, false, s)[0]);
            int[] n = dos(true, true, s);
            peorNueva = Math.max(peorNueva, n[0]); sinNadie += 1 - n[1];
        }
        System.out.println("dos oídos, 10 minutos: antes hasta " + viejas + " aperturas; ahora, en 300 corridas, " + peorNueva + " como mucho");
        v("antes se peleaban sin parar", viejas > 1000);
        v("ahora uno se queda con el micrófono", peorNueva <= 12);
        v("al final siempre hay uno oyendo", sinNadie == 0);
        int mixta = 0; for (int s = 1; s <= 300; s++) mixta = Math.max(mixta, dos(true, false, s)[0]);
        System.out.println("una nueva y una vieja, 10 minutos: " + mixta + " aperturas como mucho");
        v("con una Nexa vieja al lado tampoco parpadea", mixta <= 12);

        // Un micrófono que falla siempre: no más de una apertura por minuto y medio cuando ya se sabe que falla
        TurnoMicro t = new TurnoMicro(); int veces = 0; long ahora = 0;
        for (; ahora < 3600000; ahora += 200) if (t.puede(true, ahora)) { veces++; t.abrio(ahora); t.cerro(TurnoMicro.Cierre.FALLA, 50, 0.5); }
        v("un micrófono que falla se reintenta pocas veces: " + veces + " en una hora", veces > 10 && veces < 35);
        v("y queda la cuenta de la última hora", t.enLaHora(ahora) == veces);

        // Otra app que graba 5 s cada 15 s (una nota de voz tras otra): la espera crece y deja de abrir en los huecos
        t = new TurnoMicro(); veces = 0; boolean abierto = false; long desde = 0;
        for (ahora = 0; ahora < 600000; ahora += 200) {
            boolean otra = ahora % 15000 < 5000;
            if (abierto) { if (otra) { abierto = false; t.cerro(TurnoMicro.Cierre.OTRA_APP, ahora - desde, 0.5); } continue; }
            if (t.puede(!otra, ahora)) { abierto = true; desde = ahora; veces++; t.abrio(ahora); }
        }
        v("otra app que entra y sale cada 15 s: " + veces + " aperturas en 10 minutos", veces <= 6);
        v("se sabe que hay pelea o espera", t.cortas() >= 3);

        // Lo normal no cambia: tras hablar, dictar o una llamada vuelve enseguida, todas las veces
        t = new TurnoMicro(); long peor = 0;
        for (int i = 0; i < 50; i++) { t.cerro(TurnoMicro.Cierre.PROPIO, 900, 1); long e = 0; while (!t.puede(true, 1000000L * i + e)) e += 200; peor = Math.max(peor, e); }
        v("tras su propia pausa vuelve en " + peor + " ms", peor <= 400);
        v("sus pausas no cuentan como pelea", t.cortas() == 0);
        // Una nota de voz larga después de oír un buen rato: vuelve en uno o dos segundos
        t.cerro(TurnoMicro.Cierre.OTRA_APP, 300000, 1);
        v("tras una sola grabación de otra app espera " + t.espera() + " ms", t.espera() <= 2000);
        t.cerro(TurnoMicro.Cierre.OTRA_APP, 500, 1); t.cerro(TurnoMicro.Cierre.OTRA_APP, 500, 1); t.cerro(TurnoMicro.Cierre.OTRA_APP, 500, 1);
        v("cuatro cortas seguidas son una pelea", t.pelea());
        t.seQuedo(); v("y si se queda abierto, se olvida", !t.pelea() && t.cortas() == 0);
        // El micrófono tiene que estar libre todo el rato: si en medio lo toman, la cuenta empieza otra vez
        t = new TurnoMicro(); t.cerro(TurnoMicro.Cierre.OTRA_APP, 100, 0);
        v("no abre antes", !t.puede(true, 0) && !t.puede(true, 800) && !t.puede(false, 900) && !t.puede(true, 1000) && !t.puede(true, 1900) && t.puede(true, 2000));
        System.out.println((mal == 0 ? "✓ " : "✗ ") + "turno del micrófono: " + bien + " bien, " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
