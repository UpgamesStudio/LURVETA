package com.lurveta.os;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

/** Cómo anduvo una sesión de la cámara con la mano, en palabras que se entienden. Sin Android. */
final class Medidas {
    private final long[] demoras = new long[4000]; private int n; private long miradas, conMano, cuadros, inicio, fin; double grados0 = Double.NaN, grados1 = Double.NaN, maximo = Double.NaN; int bateria0 = -1, bateria1 = -1, estado = -1; boolean cargando; String con = ""; double ms;
    void empieza(long t) { inicio = fin = t; }
    /** Una mirada a la imagen: si vio la mano, y cuánto pasó desde que la cámara la tomó hasta que se dibujó (-1 si no se sabe). */
    void mirada(long t, boolean mano, long demora) { miradas++; fin = t; if (mano) { conMano++; if (demora >= 0 && demora < 2000) demoras[n++ % demoras.length] = demora; } }
    void cuadro() { cuadros++; }
    void calor(double g, int e) { if (Double.isNaN(g)) { estado = Math.max(estado, e); return; } if (Double.isNaN(grados0)) grados0 = g; grados1 = g; maximo = Double.isNaN(maximo) ? g : Math.max(maximo, g); estado = Math.max(estado, e); }
    long dura() { return fin - inicio; }
    double porSegundo() { return dura() <= 0 ? 0 : miradas * 1000. / dura(); }
    /** La demora de en medio y la de los peores momentos (una de cada veinte). */
    long[] demora() { int k = Math.min(n, demoras.length); if (k == 0) return new long[] { -1, -1 }; long[] o = Arrays.copyOf(demoras, k); Arrays.sort(o); return new long[] { o[k / 2], o[Math.min(k - 1, k * 95 / 100)] }; }
    private static String f(String s, Object... o) { return String.format(new Locale("es", "CO"), s, o); }
    List<String[]> filas(String equipo, String camara, String paro) {
        List<String[]> l = new ArrayList<>(); long s = dura() / 1000; long[] d = demora();
        l.add(new String[] { "Celular", equipo }); l.add(new String[] { "Duró", (s >= 60 ? s / 60 + " min " : "") + s % 60 + " s" + (paro.isEmpty() ? "" : ". " + paro) });
        l.add(new String[] { "Veces que miró la mano por segundo", f("%.0f", porSegundo()) + (con.isEmpty() ? "" : ", con el procesador " + con) }); l.add(new String[] { "La mano se veía", miradas == 0 ? "Nada" : conMano * 100 / miradas + " % del tiempo" });
        l.add(new String[] { "Demora de la mano", d[0] < 0 ? "Sin dato" : d[0] + " ms; en los peores momentos, " + d[1] }); l.add(new String[] { "Imagen", camara });
        l.add(new String[] { "Calor", Double.isNaN(grados0) ? "Sin dato" : f("De %.1f a %.1f °C; máximo %.1f", grados0, grados1, maximo)  }); if (estado > 0) l.add(new String[] { "Aviso de calor de Android", "Llegó a nivel " + estado + " de 6" });
        l.add(new String[] { "Batería", bateria0 < 0 || bateria1 < 0 ? "Sin dato" : cargando ? "Estaba cargando" : "Bajó " + Math.max(0, bateria0 - bateria1) + " %, de " + bateria0 + " a " + bateria1 }); return l;
    }
}
