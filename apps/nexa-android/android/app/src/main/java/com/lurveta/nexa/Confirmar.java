package com.lurveta.nexa;

// 0.6.11: la segunda comprobación callada de «nexa». Un trozo de 80 ms que pasa el umbral es solo un candidato: no suena
// nada, no sale la burbuja y no habla. Se confirma si en los trozos siguientes el detector sigue oyendo «nexa» con fuerza
// (y, si se pide, si antes del nombre hubo una pausa: al llamar a alguien se empieza a hablar; al nombrarlo en una charla,
// no). Si no se confirma, se olvida en silencio y no vuelve a mirar durante un rato. Con música sonando, la regla es más
// exigente. Es la misma regla que se midió con audio de verdad (.github/nexa-oido/medir-ruido.py), trozo por trozo.
// Reglas puras (sin Android) para poder probarlas.
final class Confirmar {
    /** Una regla: mirar hasta k trozos; al menos n con el detector ≥ u y el verificador ≥ v; el más alto ≥ m; pausa antes (< 0: no se mira). */
    static final class Regla {
        final int k, n; final float u, v, m, pausa;
        Regla(int k, int n, float u, float v, float m, float pausa) { this.k = k; this.n = n; this.u = u; this.v = v; this.m = m; this.pausa = pausa; }
        @Override public String toString() { return "K=" + k + " n=" + n + " u=" + u + " v=" + v + " m=" + m + (pausa >= 0 ? " pausa<" + pausa : ""); }
    }

    static final float UMBRAL = 0.85f, VERIFICADOR = 0.5f;
    /** Trozos que no mira tras un despertar o tras un candidato que no se confirmó (2 s). */
    static final int DESCANSO = 25;
    /**
     * Medición del 26 dic (13 h de audio con licencia libre: MUSAN sin las partes no comerciales, español de Colombia,
     * VoxPopuli y MLS; 936 llamadas de 9 voces sintéticas, 4 de ellas de mujer, en silencio, con música y con tele).
     * Si antes del nombre el cuarto estaba en calma (lo de antes, por debajo de TRANQUILO veces lo más alto del nombre),
     * vale la regla tranquila; si había música, tele o charla, la exigente. Con música en el teléfono, siempre la exigente.
     *  · como antes (0.6.10): 65 falsos por hora con música o tele y 1,6 con habla; oye 227 de 234 llamadas en silencio.
     *  · así: 0,8 por hora con música o tele y 0 con habla; oye 220 de 234 en silencio, 151 de 234 con música a 10 dB,
     *    103 con música fuerte y 114 con la tele.
     * null en las dos: como antes, el primer trozo basta (las pruebas lo usan).
     */
    static volatile Regla tranquila = new Regla(4, 2, 0.85f, 0.50f, 0.90f, -1f), ruidosa = new Regla(6, 5, 0.92f, 0.50f, 0.90f, -1f);
    static volatile float TRANQUILO = 0.05f;

    private final float[] energia = new float[32];
    private int nE;
    private int quedan = -1, cuenta, descanso;
    private float maximo;
    private Regla regla;
    /** El último candidato que no se confirmó (para el registro y las pruebas). */
    int descartados;

    /** Un trozo más: el puntaje del detector, el del verificador y el nivel del audio. true: ahora sí, despierta. */
    boolean paso(float sd, float sv, float nivel, boolean musica) {
        energia[nE % energia.length] = nivel; nE++;
        if (descanso > 0) { descanso--; return false; }
        if (quedan < 0) {
            if (!(sd >= UMBRAL && sv >= VERIFICADOR)) return false;
            regla = musica || !huboPausa(TRANQUILO) ? ruidosa : tranquila;
            if (regla == null) { descanso = DESCANSO; return true; }
            quedan = regla.k; cuenta = 0; maximo = 0;
        }
        quedan--;
        if (sd >= regla.u && sv >= regla.v) cuenta++;
        maximo = Math.max(maximo, sd);
        if (cuenta >= regla.n && maximo >= regla.m) {
            int pasados = regla.k - quedan;           // trozos desde el candidato, este incluido
            quedan = -1;
            if (regla.pausa >= 0 && !huboPausa(regla.pausa)) { descanso = Math.max(0, DESCANSO - pasados); descartados++; return false; }
            descanso = DESCANSO;
            return true;
        }
        if (quedan == 0) { quedan = -1; descanso = Math.max(0, DESCANSO - regla.k); descartados++; }
        return false;
    }

    /** 0.7.2: ¿el cuarto estaba en calma justo antes de este trozo? Con la misma regla de arriba; con música en el teléfono, nunca. */
    boolean calma(boolean musica) { return !musica && huboPausa(TRANQUILO); }
    /** Lo mismo, pero segundo y medio antes: «oye, Nexa» no tiene pausa justo antes del nombre, y el cuarto sí estaba callado. */
    boolean calmaAntes(boolean musica) { return !musica && (nE < 25 || pausa(24, TRANQUILO)); }

    /**
     * ¿Ya se calló? Los últimos tres trozos (0,24 s), muy por debajo de lo más alto de los últimos dos segundos. Quien dice solo «Nexa» se calla;
     * «el examen es la próxima semana», que empieza igual, sigue hablando.
     */
    boolean callo() {
        float alto = 0, ahora = 0;
        for (int i = 0; i < 25; i++) { float e = i < nE ? energia[(nE - 1 - i) % energia.length] : 0; alto = Math.max(alto, e); if (i < 3) ahora = Math.max(ahora, e); }
        return ahora < CALLADO * alto;
    }
    static final float CALLADO = 0.2f;

    /** Vuelve a empezar (al soltar y abrir el micrófono). */
    void reiniciar() { quedan = -1; descanso = 0; nE = 0; java.util.Arrays.fill(energia, 0f); }

    // Antes del nombre: la mediana del nivel entre 1,04 y 0,72 s atrás, contra lo más alto del último 0,72 s
    private boolean huboPausa(float f) {
        return nE < 14 || pausa(13, f);
    }

    // La mediana de los cuatro trozos que empiezan `atras` trozos antes, contra lo más alto del último 0,72 s
    private boolean pausa(int atras, float f) {
        float[] pre = new float[4];
        for (int i = 0; i < 4; i++) pre[i] = energia[(nE - 1 - atras + i) % energia.length];
        java.util.Arrays.sort(pre);
        float med = (pre[1] + pre[2]) / 2f, alto = 0;
        for (int i = 0; i <= 8; i++) alto = Math.max(alto, energia[(nE - 1 - i) % energia.length]);
        return med < f * alto;
    }
}
