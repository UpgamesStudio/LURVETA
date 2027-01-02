package com.lurveta.nexa;

/**
 * Punto 34: las costumbres que eligió el dueño (23 dic): dos charlas al día como mucho, nunca de noche, solo después de
 * verla varios días, una vez al día por costumbre, y tres «no» la apagan para siempre. Lo guardado sobrevive a un reinicio.
 */
public class CostumbresPrueba {
    static int bien = 0, mal = 0;
    static void ok(String que, boolean c) { if (c) bien++; else { mal++; System.out.println("MAL: " + que); } }

    public static void main(String[] args) {
        final String PUBG = "com.tencent.ig", TT = "com.zhiliaoapp.musically", CL = "com.anthropic.claude";
        int hoy = 20000;
        Costumbres c = new Costumbres("");
        // 1. Vista dos días a las 8 de la noche: todavía no es costumbre
        c.vio(PUBG, "juego", "PUBG", hoy - 2, 20); c.vio(PUBG, "juego", "PUBG", hoy - 1, 20);
        ok("con dos días no la propone", c.toca(hoy, 20, 5, "") == null);
        c.vio(PUBG, "juego", "PUBG", hoy - 3, 20);
        ok("con tres días sí, al comienzo de su hora", Costumbres.clave(PUBG, 20).equals(c.toca(hoy, 20, 5, "")));
        ok("no en otra hora", c.toca(hoy, 19, 5, "") == null);
        ok("no pasados los primeros 20 minutos", c.toca(hoy, 20, 35, "") == null);
        ok("no si ya la tiene delante", c.toca(hoy, 20, 5, PUBG) == null);
        // el mismo día visto dos veces cuenta una
        c.vio(PUBG, "juego", "PUBG", hoy - 3, 20);
        ok("el mismo día no cuenta dos veces", c.dias(Costumbres.clave(PUBG, 20), hoy) == 3);
        // 2. Nunca de noche: a las 9 de la noche o antes de las 8 de la mañana no habla primero
        for (int d = 1; d <= 3; d++) { c.vio(TT, "seguir", "TikTok", hoy - d, 22); c.vio(TT, "seguir", "TikTok", hoy - d, 6); c.vio(TT, "seguir", "TikTok", hoy - d, 21); }
        ok("a las 10 de la noche no", c.toca(hoy, 22, 0, "") == null);
        ok("a las 9 de la noche no", c.toca(hoy, 21, 0, "") == null);
        ok("a las 6 de la mañana no", c.toca(hoy, 6, 0, "") == null);
        // 3. Una vez al día por costumbre, y dos al día en total
        for (int d = 1; d <= 3; d++) { c.vio(CL, "trabajo", "Claude", hoy - d, 9); c.vio(TT, "seguir", "TikTok", hoy - d, 14); }
        String k = c.toca(hoy, 20, 5, "");
        c.dicha(k, hoy);
        ok("propuesta hoy, no vuelve a salir hoy", c.toca(hoy, 20, 10, "") == null);
        String k2 = c.toca(hoy, 9, 0, "");
        ok("la de las 9 de la mañana todavía puede", Costumbres.clave(CL, 9).equals(k2));
        c.dicha(k2, hoy);
        ok("dos en el día: tope cumplido", c.dichasHoy(hoy) == Costumbres.TOPE && c.toca(hoy, 14, 0, "") == null);
        ok("el tope del dueño es dos", Costumbres.TOPE == 2);
        ok("al día siguiente vuelve a poder", Costumbres.clave(TT, 14).equals(c.toca(hoy + 1, 14, 0, "")));
        // 4. Primero pide permiso; su «sí» la vuelve costumbre que propone ella
        ok("empieza sin permiso", "nueva".equals(c.estado(k)));
        ok("un «sí» la deja propuesta", "si".equals(c.contesto(k, true, 123L)) && c.desde(k) == 123L);
        ok("no contestar no cambia nada", "si".equals(c.contesto(k, null, 456L)) && c.noes(k) == 0);
        // 5. Tres «no» la apagan para siempre
        String kt = Costumbres.clave(TT, 14);
        ok("un «no»: sigue", "nueva".equals(c.contesto(kt, false, 1L)));
        ok("dos «no»: sigue", "nueva".equals(c.contesto(kt, false, 2L)));
        ok("tres «no»: apagada", "no".equals(c.contesto(kt, false, 3L)));
        ok("apagada no vuelve a salir", c.toca(hoy + 5, 14, 0, "") == null);
        // 6. Lo guardado sobrevive, y «Olvida esta» lo borra
        Costumbres r = new Costumbres(c.guardar());
        ok("tras guardar: estado, tipo y nombre", "si".equals(r.estado(k)) && "juego".equals(r.tipo(k)) && "PUBG".equals(r.nombre(k)) && "no".equals(r.estado(kt)));
        ok("tras guardar: lo dicho hoy", r.dichasHoy(hoy) == 2 && r.toca(hoy, 20, 5, "") == null);
        ok("tras guardar: los días vistos", r.dias(k, hoy) == 3);
        ok("en la pantalla salen las conocidas", r.conocidas(hoy).contains(k) && r.conocidas(hoy).contains(Costumbres.clave(CL, 9)) && !r.conocidas(hoy).contains(kt));
        r.olvidar(k);
        ok("«Olvida esta» la borra", !r.conocidas(hoy).contains(k) && r.dias(k, hoy) == 0 && "nueva".equals(r.estado(k)));
        // 7. Lo viejo se va: la ventana es de 14 días
        Costumbres v = new Costumbres("");
        for (int d = 20; d <= 22; d++) v.vio(PUBG, "juego", "PUBG", hoy - d, 20);
        ok("vista hace tres semanas ya no cuenta", v.toca(hoy, 20, 0, "") == null);
        ok("guardado dañado no rompe nada", new Costumbres("v\tx|y\tz\nbasura\ne\tq").toca(hoy, 20, 0, "") == null);
        ok("la hora dicha", "a las 8 de la noche".equals(Costumbres.horaDicha(20)) && "a la 1 de la tarde".equals(Costumbres.horaDicha(13)));
        System.out.println("CostumbresPrueba: " + bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
