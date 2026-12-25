package com.lurveta.os;

/** Cuándo bajar el ritmo y cuándo apagar la cámara por calor. Los estados son los de Android (0 normal … 3 fuerte … 6 apagado). Sin Android. */
final class Calor {
    enum Que { SIGUE, MAS_LENTO, AVISA, APAGA }
    static final double AVISO = 41, TOPE = 44, VUELVE = 39; private boolean apagada;
    /** estado: -1 si el celular no lo dice; grados de la batería: NaN si no los dice. */
    Que mira(int estado, double grados) {
        boolean g = !Double.isNaN(grados) && grados > 0 && grados < 100;
        if (apagada) { if (estado <= 1 && (!g || grados < VUELVE)) apagada = false; else return Que.APAGA; }
        if (estado >= 3 || g && grados >= TOPE) { apagada = true; return Que.APAGA; }
        if (estado == 2 || g && grados >= AVISO) return Que.AVISA;
        return estado == 1 ? Que.MAS_LENTO : Que.SIGUE;
    }
    /** Milisegundos entre una mirada a la mano y la siguiente. */
    static long pausa(Que q) { return q == Que.SIGUE ? 33 : q == Que.MAS_LENTO ? 50 : q == Que.AVISA ? 80 : Long.MAX_VALUE; }
}
