package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.List;

/**
 * Los avisos de Lurveta que faltan por decir (AvisosLurveta.java), con un servidor y un celular de mentira que avanzan segundo a segundo como los
 * de verdad: consulta cada dos minutos, el servidor responde lo que hay después del cursor, y lo consultado espera a que se pueda hablar.
 */
public class AvisosLurvetaPrueba {
    static int bien = 0, mal = 0;
    static void ok(String que, boolean v, Object d) { if (v) bien++; else { mal++; System.out.println("  ✗ " + que + "  → " + d); } }

    static final class Aviso { long t; String quien; boolean leido; Aviso(long t, String q) { this.t = t; quien = q; } }
    static String iso(long t) { java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", java.util.Locale.ROOT); f.setTimeZone(java.util.TimeZone.getTimeZone("UTC")); return f.format(new java.util.Date(t)); }

    static final class Celular {
        long ahora = 1798300000000L, cursor = ahora, consulta = ahora, luego; boolean bloqueado, llamada, silencio, ocupada, voz = true, sinRed; String cuenta = "ana";
        final List<Aviso> servidor = new ArrayList<>(); final List<String> dicho = new ArrayList<>();
        AvisosLurveta q = new AvisosLurveta();
        List<String> espera; long desde, hasta, pedido; String de;                      // lo consultado que espera su momento
        void llega(String quien) { ahora += 500; servidor.add(new Aviso(ahora, quien)); }
        void consultar() {
            consulta = ahora + 120000;
            if (!voz || sinRed) return;
            List<String> l = new ArrayList<>(); long c = cursor;
            for (Aviso a : servidor) if (a.t > cursor) { c = a.t; if (q.falta(a.leido, "comentario", "Musicor", a.quien, "p1", iso(a.t))) l.add(a.quien); }
            if (l.isEmpty()) { cursor = c; return; }
            espera = null;
            if (!silencio) { espera = l; desde = cursor; hasta = c; pedido = ahora; de = cuenta; luego = ahora + 1000; }
        }
        void pasan(int segundos) {
            for (int i = 0; i < segundos; i++) {
                ahora += 1000;
                if (ahora >= consulta) consultar();
                if (espera == null || ahora < luego || ocupada) continue;
                if (silencio) { espera = null; continue; }
                switch (q.paso(desde, cursor, voz && de.equals(cuenta), llamada, bloqueado, ahora - pedido)) {
                    case SOLTAR: espera = null; break;
                    case ESPERAR: break;
                    case AVISAR: dicho.add("algo"); break;
                    case MIRAR: espera = null; consultar(); break;
                    default: cursor = hasta; dicho.add(String.join("+", espera)); espera = null;
                }
            }
        }
        /** Se reinicia: solo queda lo guardado, que es el cursor. */
        void reinicia() { q = new AvisosLurveta(); espera = null; consulta = ahora + 20000; }
        final java.util.Map<String, String> guardado = new java.util.HashMap<>();
        void otra(String c) {
            cuenta = c;
            Boolean v = q.entra(c, voz, new AvisosLurveta.Guardado() { public String lee(String k) { return guardado.getOrDefault(k, ""); } public void pon(String k, String x) { guardado.put(k, x); } });
            if (v != null) { voz = v; cursor = ahora; }
        }
        String todo() { return String.join(" / ", dicho); }
    }
    static void es(String que, Celular c, String espero) { ok(que, c.todo().equals(espero), c.todo()); }

    public static void main(String[] a) {
        Celular c = new Celular(); c.llega("beto"); c.pasan(300); es("uno solo: se dice una vez", c, "beto");
        c = new Celular(); c.bloqueado = true; c.llega("beto"); c.pasan(200); c.llega("carla"); c.pasan(600); es("bloqueado: «Te llegó algo» una vez, no con cada consulta", c, "algo");
        c.bloqueado = false; c.pasan(400); es("al desbloquear salen los dos, juntos y una vez", c, "algo / beto+carla");
        c.bloqueado = true; c.llega("dora"); c.pasan(300); es("lo de después de decirlos vuelve a avisar una vez", c, "algo / beto+carla / algo"); c.bloqueado = false; c.pasan(300); es("y se dice", c, "algo / beto+carla / algo / dora");
        c = new Celular(); c.bloqueado = true; c.llega("beto"); c.pasan(3600); c.bloqueado = false; c.pasan(20); es("una hora bloqueado: no se pierde a los diez minutos", c, "algo / beto");
        c = new Celular(); c.silencio = true; c.llega("beto"); c.pasan(1500); c.llega("carla"); c.pasan(1500); es("en silencio no habla", c, ""); c.silencio = false; c.pasan(125); es("al quitar el silencio, los dos juntos", c, "beto+carla");
        c = new Celular(); c.llega("beto"); c.pasan(120); c.silencio = true; c.pasan(400); c.silencio = false; c.pasan(125); es("el silencio llega entre la consulta y la voz", c, "beto");
        c = new Celular(); c.llamada = true; c.llega("beto"); c.pasan(900); es("en llamada no dice nada", c, ""); c.llamada = false; c.pasan(125); es("al colgar lo dice", c, "beto");
        c = new Celular(); c.ocupada = true; c.llega("beto"); c.pasan(200); c.llega("carla"); c.pasan(200); c.ocupada = false; c.pasan(300); es("mientras hablaba llegaron dos: un grupo", c, "beto+carla");
        c = new Celular(); c.silencio = true; c.llega("beto"); c.pasan(300); c.reinicia(); c.silencio = false; c.pasan(400); es("sobrevive a un reinicio", c, "beto");
        c = new Celular(); c.bloqueado = true; c.llega("beto"); c.pasan(300); c.reinicia(); c.bloqueado = false; c.pasan(400); es("reinicio con el celular bloqueado", c, "algo / beto");
        c = new Celular(); c.bloqueado = true; c.llega("beto"); c.llega("carla"); c.pasan(300); for (Aviso x : c.servidor) x.leido = true; c.bloqueado = false; c.pasan(400); es("los leyó en la app justo antes de desbloquear", c, "algo");
        c = new Celular(); c.bloqueado = true; c.llega("beto"); c.pasan(5); c.llega("carla"); c.pasan(300); c.servidor.get(0).leido = true; c.bloqueado = false; c.pasan(400); es("leyó uno: solo dice el otro", c, "algo / carla");
        c = new Celular(); c.silencio = true; c.llega("beto"); c.pasan(300); c.q.oyo("Beto", "p1", iso(c.servidor.get(0).t - 300)); c.silencio = false; c.llega("beto"); c.pasan(300); es("ya le leí el primer comentario de beto; el segundo sí se dice", c, "beto");
        c = new Celular(); c.bloqueado = true; c.llega("beto"); c.pasan(300); c.cursor = c.servidor.get(0).t; c.bloqueado = false; c.pasan(400); es("los pidió hablando mientras esperaban: no se repiten", c, "algo");
        c = new Celular(); c.bloqueado = true; c.llega("beto"); c.pasan(300); c.voz = false; c.bloqueado = false; c.pasan(400); es("apagó los avisos: lo pendiente se olvida", c, "algo");
        c.voz = true; c.cursor = c.ahora; c.pasan(400); es("y al prenderlos otra vez no vuelve", c, "algo"); c.llega("carla"); c.pasan(200); es("lo nuevo sí", c, "algo / carla");
        c = new Celular(); c.bloqueado = true; c.llega("beto"); c.pasan(300); c.otra("ana"); c.otra("luis"); c.bloqueado = false; c.pasan(400); es("cambió de cuenta: lo de la otra se olvida", c, "algo");
        ok("la otra persona empieza con los avisos apagados", !c.voz, ""); c.llega("carla"); c.pasan(400); es("y no oye nada", c, "algo"); c.voz = true; c.cursor = c.ahora; c.llega("dora"); c.pasan(200); es("si los prende, solo lo de ahí en adelante", c, "algo / dora");
        c.llega("eva"); c.silencio = true; c.pasan(200); c.otra("ana"); c.silencio = false; ok("vuelve la primera: los conserva prendidos", c.voz, ""); c.pasan(300); es("sin soltarle de golpe lo viejo", c, "algo / dora"); c.llega("fabio"); c.pasan(200); es("y oye lo nuevo", c, "algo / dora / fabio");
        c.voz = false; c.otra("luis"); ok("la segunda también conserva el suyo", c.voz, ""); c.otra("ana"); ok("y si la primera los apagó, siguen apagados", !c.voz, "");
        ok("guarda huellas y ajustes, nada más", c.guardado.keySet().equals(new java.util.HashSet<>(java.util.Arrays.asList("de", "voz_ana", "voz_luis"))), c.guardado);
        c = new Celular(); c.silencio = true; c.llega("beto"); c.pasan(300); c.otra("ana"); ok("actualiza a la 0.7 con los avisos prendidos: siguen", c.voz, ""); c.silencio = false; c.pasan(200); es("y no pierde lo pendiente", c, "beto");
        c = new Celular(); c.voz = false; c.otra("ana"); ok("actualiza con los avisos apagados: siguen apagados", !c.voz, "");
        // Actualiza con la sesión cerrada: no se sabe de quién era el ajuste, y entre quien entre empieza de cero
        for (String primera : new String[] { "ana", "luis" }) {
            c = new Celular(); c.llega("beto"); c.otra(""); ok("actualiza con la sesión cerrada: se apagan (" + primera + ")", !c.voz, ""); c.otra(primera); ok("y quien entre primero los encuentra apagados (" + primera + ")", !c.voz, "");
            c.pasan(400); c.voz = true; c.cursor = c.ahora; c.pasan(200); es("si los prende, no sale nada de antes (" + primera + ")", c, ""); c.llega("carla"); c.pasan(200); es("y sí lo nuevo (" + primera + ")", c, "carla");
            ok("sin guardar un ajuste de nadie", !c.guardado.containsKey("voz_-") && !c.guardado.containsKey("voz_"), c.guardado);
        }
        // Ya usó esta versión: cierra la sesión y vuelve
        c = new Celular(); c.otra("ana"); c.silencio = true; c.llega("beto"); c.pasan(200); c.otra(""); ok("cerrar la sesión no cambia el ajuste", c.voz, ""); c.otra("ana"); ok("al volver lo conserva", c.voz, ""); c.silencio = false; c.pasan(200); es("con lo que faltaba", c, "beto");
        c = new Celular(); c.otra("ana"); c.otra(""); c.otra("luis"); ok("cierra y entra otra: apagados", !c.voz, ""); c.otra(""); c.otra("ana"); ok("y a la primera se los conserva", c.voz, "");
        c = new Celular(); c.sinRed = true; c.llega("beto"); c.pasan(600); c.sinRed = false; c.pasan(125); es("sin internet un rato", c, "beto");
        c = new Celular(); c.bloqueado = true; c.llega("beto"); c.pasan(300); c.sinRed = true; c.bloqueado = false; c.pasan(300); es("al desbloquear no hay internet: no dice algo viejo", c, "algo"); c.sinRed = false; c.pasan(125); es("y lo dice cuando vuelve", c, "algo / beto");

        // Dos consultas a la vez con el mismo cursor: la primera que se dice deja sin efecto a la otra
        AvisosLurveta q = new AvisosLurveta();
        ok("la primera se dice", q.paso(10, 10, true, false, false, 100) == AvisosLurveta.Paso.DECIR, ""); ok("la segunda, no", q.paso(10, 20, true, false, false, 100) == AvisosLurveta.Paso.SOLTAR, "");
        ok("en llamada y bloqueado: ni siquiera avisa", q.paso(20, 20, true, true, true, 0) == AvisosLurveta.Paso.ESPERAR, "");
        // Mensajes, y lo que no se puede comparar
        q.oyo("mama", "", "2026-12-26T17:00:00.500Z");
        ok("el mensaje ya leído no se anuncia", !q.falta(false, "sistema", "Mensaje de @mama", "mama", "", "2026-12-26T17:00:00.900Z"), ""); ok("el que llegó después, sí", q.falta(false, "sistema", "Mensaje de @mama", "mama", "", "2026-12-26T17:10:00.000Z"), "");
        ok("otro aviso de la misma persona, sí", q.falta(false, "seguidor", "", "mama", "", "2026-12-26T17:00:00.900Z") && q.falta(false, "sistema", "Tu Premium vence", "mama", "", "2026-12-26T17:00:00.900Z"), ""); ok("sin fecha no se calla nada", q.falta(false, "sistema", "Mensaje de @mama", "mama", "", ""), "");
        ok("un comentario suyo en otra publicación, sí", q.falta(false, "comentario", "Otra", "mama", "p2", "2026-12-26T17:00:00.100Z"), "");
        ok("las fechas", AvisosLurveta.ms("2026-12-26T17:00:00.5Z") - AvisosLurveta.ms("2026-12-26T17:00:00Z") == 500 && AvisosLurveta.ms("ayer") == 0 && AvisosLurveta.ms(null) == 0 && iso(AvisosLurveta.ms("2026-12-26T17:00:00.123Z")).equals("2026-12-26T17:00:00.123Z"), "");

        System.out.println("Avisos de Lurveta: " + bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
