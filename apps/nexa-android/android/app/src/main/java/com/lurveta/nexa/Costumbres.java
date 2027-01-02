package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.TreeSet;

/**
 * Punto 34 de la 0.6: Nexa nota sus costumbres (qué app abre, a qué hora) y empieza ella algunas charlas.
 *
 * Lo que el dueño eligió (23 dic): dos al día como mucho; nunca de noche, en una llamada ni con el celular bloqueado; si
 * dice «no» tres veces a una costumbre, deja de preguntar por esa. Solo después de verla varios días pregunta si se la
 * recuerda, y desde su «sí» la propone ella. Todo queda en el teléfono; solo se guarda la app, la hora y el día.
 *
 * Esta parte no sabe de Android: guarda y decide. Quien la usa le dice qué vio y qué contestó la persona.
 */
final class Costumbres {
    /** Cuántas charlas por costumbre al día. El dueño eligió dos; se cambia aquí. */
    static final int TOPE = 2;
    /** Desde y hasta qué hora (de 8 de la mañana a 9 de la noche): de noche no habla primero. */
    static final int DESDE = 8, HASTA = 21;
    /** Días distintos en que la vio a esa hora, dentro de la ventana, para contarla como costumbre. */
    static final int DIAS_MIN = 3, VENTANA = 14;
    /** «No» que aguanta antes de dejar de preguntar por esa costumbre. */
    static final int NO_MAX = 3;
    /** Minutos del comienzo de la hora en que la propone (a las 8:00 – 8:20 para la de las 8). */
    static final int MARGEN = 20;

    // Lo guardado, en renglones de texto separados por tabuladores (sin depender de Android): vistas, tipo, nombre,
    // estado («nueva», «si», «no» con sus «no» y desde cuándo), última vez propuesta y cuántas lleva hoy.
    private final Map<String, TreeSet<Integer>> vistas = new TreeMap<>();
    private final Map<String, String> tipos = new HashMap<>(), nombres = new HashMap<>(), estados = new HashMap<>();
    private final Map<String, Integer> noes = new HashMap<>(), ultima = new HashMap<>();
    private final Map<String, Long> desdes = new HashMap<>();
    private int hoyDia = -1, hoyN = 0;

    Costumbres(String guardado) {
        if (guardado == null) return;
        for (String r : guardado.split("\n")) {
            String[] p = r.split("\t", -1);
            try {
                switch (p[0]) {
                    case "v": { TreeSet<Integer> t = new TreeSet<>(); for (String x : p[2].split(",")) if (!x.isEmpty()) t.add(Integer.parseInt(x)); vistas.put(p[1], t); break; }
                    case "t": tipos.put(p[1], p[2]); break;
                    case "n": nombres.put(p[1], p[2]); break;
                    case "e": estados.put(p[1], p[2]); noes.put(p[1], Integer.parseInt(p[3])); desdes.put(p[1], Long.parseLong(p[4])); break;
                    case "u": ultima.put(p[1], Integer.parseInt(p[2])); break;
                    case "h": hoyDia = Integer.parseInt(p[1]); hoyN = Integer.parseInt(p[2]); break;
                    default: break;
                }
            } catch (Exception ignorada) { /* un renglón dañado se salta */ }
        }
    }

    String guardar() {
        StringBuilder b = new StringBuilder();
        for (Map.Entry<String, TreeSet<Integer>> e : vistas.entrySet()) {
            b.append("v\t").append(e.getKey()).append('\t');
            boolean primero = true;
            for (int x : e.getValue()) { if (!primero) b.append(','); b.append(x); primero = false; }
            b.append('\n');
        }
        for (Map.Entry<String, String> e : tipos.entrySet()) b.append("t\t").append(e.getKey()).append('\t').append(e.getValue()).append('\n');
        for (Map.Entry<String, String> e : nombres.entrySet()) b.append("n\t").append(e.getKey()).append('\t').append(e.getValue().replace('\t', ' ').replace('\n', ' ')).append('\n');
        for (Map.Entry<String, String> e : estados.entrySet()) b.append("e\t").append(e.getKey()).append('\t').append(e.getValue()).append('\t').append(noes.getOrDefault(e.getKey(), 0)).append('\t').append(desdes.getOrDefault(e.getKey(), 0L)).append('\n');
        for (Map.Entry<String, Integer> e : ultima.entrySet()) b.append("u\t").append(e.getKey()).append('\t').append(e.getValue()).append('\n');
        if (hoyDia >= 0) b.append("h\t").append(hoyDia).append('\t').append(hoyN).append('\n');
        return b.toString();
    }

    static String clave(String paquete, int hora) { return paquete + "|" + hora; }
    static String paquete(String clave) { int i = clave.lastIndexOf('|'); return i < 0 ? clave : clave.substring(0, i); }
    static int hora(String clave) { try { return Integer.parseInt(clave.substring(clave.lastIndexOf('|') + 1)); } catch (Exception e) { return -1; } }

    /** Vio que abrió esa app ese día a esa hora. `dia`: días desde 1970 (hora local). */
    void vio(String paquete, String tipo, String nombre, int dia, int hora) {
        if (paquete == null || paquete.isEmpty() || tipo == null || hora < 0 || hora > 23) return;
        String k = clave(paquete, hora);
        TreeSet<Integer> t = vistas.computeIfAbsent(k, x -> new TreeSet<>());
        t.add(dia);
        t.removeIf(x -> x <= dia - VENTANA);
        tipos.put(k, tipo);
        if (nombre != null && !nombre.isEmpty()) nombres.put(k, nombre);
    }

    /** En cuántos días distintos, antes de `hoy` y dentro de la ventana, la vio a esa hora. */
    int dias(String k, int hoy) {
        int n = 0;
        TreeSet<Integer> t = vistas.get(k);
        if (t != null) for (int x : t) if (x < hoy && x > hoy - VENTANA) n++;
        return n;
    }

    String estado(String k) { return estados.getOrDefault(k, "nueva"); }
    int noes(String k) { return noes.getOrDefault(k, 0); }
    long desde(String k) { return desdes.getOrDefault(k, 0L); }
    String tipo(String k) { return tipos.getOrDefault(k, ""); }
    String nombre(String k) { return nombres.getOrDefault(k, paquete(k)); }

    /** Cuántas charlas por costumbre lleva hoy. */
    int dichasHoy(int hoy) { return hoyDia == hoy ? hoyN : 0; }

    /**
     * La costumbre que toca proponer ahora, o null. `delante`: la app que ya está delante (si es esa, no se propone).
     * No mira lo del teléfono (bloqueo, llamada, sonido): eso lo decide quien la usa.
     */
    String toca(int hoy, int hora, int minuto, String delante) {
        if (hora < DESDE || hora >= HASTA || minuto > MARGEN) return null;
        if (dichasHoy(hoy) >= TOPE) return null;
        String mejor = null; int max = 0;
        for (String k : vistas.keySet()) {
            if (hora(k) != hora || paquete(k).equals(delante)) continue;
            if ("no".equals(estado(k))) continue;
            if (ultima.getOrDefault(k, -1) == hoy) continue;              // una vez al día por costumbre
            int n = dias(k, hoy);
            if (n < DIAS_MIN) continue;
            if (n > max) { max = n; mejor = k; }
        }
        return mejor;
    }

    /** La propuso hoy: cuenta para el tope aunque no conteste. */
    void dicha(String k, int hoy) {
        hoyN = dichasHoy(hoy) + 1;
        hoyDia = hoy;
        ultima.put(k, hoy);
    }

    /**
     * Lo que contestó: true = «sí»; false = «no»; null (no contestó) sigue como si nada. Devuelve el estado que queda.
     * Una costumbre nueva pasa a «si» con su primer «sí»: desde ahí la propone ella. Tres «no» y deja de preguntar.
     */
    String contesto(String k, Boolean si, long ahora) {
        if (si == null) return estado(k);
        if (si) {
            if (!"si".equals(estado(k))) { estados.put(k, "si"); desdes.put(k, ahora); noes.putIfAbsent(k, 0); }
        } else {
            int n = noes(k) + 1;
            noes.put(k, n);
            estados.put(k, n >= NO_MAX ? "no" : estado(k));
            desdes.putIfAbsent(k, 0L);
        }
        return estado(k);
    }

    /** «Olvida esta»: todo lo de esa costumbre fuera. */
    void olvidar(String k) {
        vistas.remove(k); tipos.remove(k); nombres.remove(k); estados.remove(k); noes.remove(k); desdes.remove(k); ultima.remove(k);
    }

    /** Para la pantalla 3-4: las que ya cuentan como costumbre (contando hoy) o que ya propone. */
    List<String> conocidas(int hoy) {
        List<String> l = new ArrayList<>();
        for (String k : vistas.keySet()) if ("si".equals(estado(k)) || ("nueva".equals(estado(k)) && dias(k, hoy + 1) >= DIAS_MIN)) l.add(k);
        return l;
    }

    /** «a las 8 de la noche», «a las 3 de la tarde», «a la 1 de la tarde». */
    static String horaDicha(int h) {
        int h12 = h % 12 == 0 ? 12 : h % 12;
        String parte = h == 12 ? "del mediodía" : h < 6 ? "de la madrugada" : h < 12 ? "de la mañana" : h < 19 ? "de la tarde" : "de la noche";
        return (h12 == 1 ? "a la 1 " : "a las " + h12 + " ") + parte;
    }
}
