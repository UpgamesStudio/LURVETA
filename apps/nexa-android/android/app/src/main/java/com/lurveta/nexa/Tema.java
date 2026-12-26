package com.lurveta.nexa;

/**
 * 0.6.10 · Los colores de Órbita para todo lo que Nexa pinta fuera de la app (la burbuja, las hojas, las tarjetas, el
 * mensaje del día…). Son una sola lista: con «Lectura clara» cambian todos a la vez por los de contraste AAA, los mismos
 * de .ob-clara en www/orbita/orbita.css. Java puro. Quien decide si va encendida es LecturaNexa.
 */
final class Tema {
    private Tema() { }

    /** fondo, crema, gris, ámbar, tarjeta, botón, apagado, borde de la burbuja, borde de las tarjetas, asa, lo que falta por decir, nota, ámbar del segundo botón, tinta sobre ámbar. */
    static volatile int BG, CR, GR, AM, CA, CA2, OS, BD, CARRIL, ASA, APAGADA, NOTA, AM2, TN, FONDO_LLAMADA, VELO;
    static volatile boolean clara;
    /** Cuánto suma el tamaño elegido en Ajustes a la letra del teléfono (1 = nada). */
    static volatile float factor = 1f;

    /** 0.7, lámina 17: el estilo de la burbuja (Estilo.java) y sus colores: relleno, borde, aro, punto, letra, apagado y lo que falta por decir. */
    static volatile int estilo; static volatile int EF, EB, EA, EP, ET, EG, EN;

    static { poner(false, 1f); }

    /** { relleno, aro, punto, borde } de un estilo, para la burbuja y para su muestra en la lámina 17-1. */
    static int[] colores(int e) {
        return e == Estilo.PAPEL ? new int[] { CR, BG, clara ? 0xFF9A4E00 : AM, clara ? 0xFF5C564F : 0xFFC9C4BB } : e == Estilo.BRASA ? new int[] { BG, AM, CR, BD } : new int[] { BG, CR, AM, BD };
    }
    static synchronized void estilo(int e) {
        int[] c = colores(estilo = e); boolean papel = e == Estilo.PAPEL; EF = c[0]; EA = c[1]; EP = c[2]; EB = c[3];
        ET = papel ? BG : CR; EG = papel ? (clara ? 0xFF5C564F : 0xFF8B857C) : OS; EN = papel ? (clara ? 0xFF4A453F : 0xFF6A655E) : APAGADA;
    }

    static synchronized void poner(boolean si, float f) {
        clara = si; factor = f;
        BG = si ? 0xFF000000 : 0xFF09090B; CR = si ? 0xFFFFFCF6 : 0xFFF4F1EC; GR = si ? 0xFFDCD6CC : 0xFFB0AAA1; AM = si ? 0xFFFFBC73 : 0xFFF2A65A;
        CA = si ? 0xFF141318 : 0xFF151418; CA2 = si ? 0xFF2B2A31 : 0xFF26252A; OS = si ? 0xFFA8A299 : 0xFF6B6660; BD = si ? 0xFF8F8980 : 0xFF2E2D33;
        CARRIL = si ? 0xFF8F8980 : 0xFF232227; ASA = si ? 0xFF8F8980 : 0xFF3A3940; APAGADA = si ? 0xFFA8A299 : 0xFF8F8980; NOTA = si ? 0xFFDCD6CC : 0xFFA8A299;
        AM2 = si ? 0xFFFFBC73 : 0xFFDB9049; TN = si ? 0xFF1C1004 : 0xFF5A3A18; FONDO_LLAMADA = si ? 0xFF000000 : 0xFF101014;
        VELO = si ? 0xF5000000 : 0xE017161A;
        estilo(estilo);
    }

    /** Con Lectura clara ninguna letra es menor de 18, contando el tamaño elegido. En sp. */
    static float z(float sp) { return clara ? Math.max(sp, 18f / factor) : sp; }

    /** El contorno de una tarjeta o un botón de ese color: solo con Lectura clara. 0 = sin contorno. */
    static int contorno(int color) { return clara && (color == BG || color == CA || color == CA2 || color == AM2 || color == VELO) ? (color == AM2 ? 0xFF000000 : BD) : 0; }
}
