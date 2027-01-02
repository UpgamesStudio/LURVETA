package com.lurveta.nexa;

/** Sin cupo de IA: qué se dice, cuánto descansa lo automático y que nunca se ofrezca comprar por eso. */
public final class CupoPrueba {
    static int bien, mal;
    static void ok(String q, boolean b, Object v) { if (b) bien++; else { mal++; System.out.println("  ✗ " + q + "\n      " + v); } }
    public static void main(String[] a) {
        long t = 1000000; Cupo.olvida(); ok("al empezar no descansa", !Cupo.descansa(t), null);
        Cupo.vio("/nexus/plan", 429, "IA_SIN_CUPO", "minuto", t); ok("un minuto", Cupo.descansa(t + 59000) && !Cupo.descansa(t + 60000), null);
        Cupo.vio("/nexus/atender", 429, "IA_SIN_CUPO", "dia", t); ok("del día, diez minutos", Cupo.descansa(t + 599000) && !Cupo.descansa(t + 600000), null);
        Cupo.vio("/nexus/avisos", 200, "", "", t); ok("otra ruta no lo cambia", Cupo.descansa(t + 1), null); Cupo.vio("/nexus/manos", 200, "", "", t); ok("si vuelve a contestar, se acabó el descanso", !Cupo.descansa(t + 1), null);
        Cupo.vio("/nexus/pantalla", 429, "IA_SIN_CUPO", "pausa", t); ok("pausa, diez minutos", Cupo.descansa(t + 599000), null); Cupo.olvida();
        Cupo.vio("/nexus/pantalla", 429, "IA_EN_CURSO", "", t); Cupo.vio("/nexus/plan", 429, "IA_LIMITE", "", t); Cupo.vio("/nexus/plan", 403, "", "", t); Cupo.vio("/nexus/plan", 0, "", "", t); ok("otros rechazos no son esto", !Cupo.descansa(t + 1), null);
        ok("es", Cupo.es(429, "IA_SIN_CUPO") && !Cupo.es(429, "IA_LIMITE") && !Cupo.es(200, "IA_SIN_CUPO"), null);
        ok("dice lo del servidor", Cupo.aviso("Hay mucha gente ahora. Prueba en un minuto.", "minuto").equals("Hay mucha gente ahora. Prueba en un minuto."), null);
        ok("sin texto, el propio", Cupo.aviso("", "minuto").equals(Cupo.MINUTO) && Cupo.aviso(null, "dia").equals(Cupo.DIA) && Cupo.aviso(" ", null).equals(Cupo.DIA), null);
        for (String x : new String[] { "Compra Premium para seguir.", "Mejora tu plan y sigue hablando.", "Suscríbete a Avanzado", "Mira https://otro.sitio", "Paga con Lurs" }) ok("no vende ni manda a otro sitio: " + x, Cupo.aviso(x, "dia").equals(Cupo.DIA), Cupo.aviso(x, "dia"));
        for (String x : new String[] { Cupo.MINUTO, Cupo.DIA }) ok("el aviso propio pasa su propia regla", Cupo.aviso(x, "x").equals(x), null);
        String l = "Si estás en peligro, el número de tu país es el 123."; ok("sin respuesta: el número al final, una vez", Cupo.conNumero("/nexus/plan", Cupo.MINUTO, l).equals(Cupo.MINUTO + " " + l) && Cupo.conNumero("/nexus/chat", Cupo.MINUTO + " " + l, l).equals(Cupo.MINUTO + " " + l) && Cupo.conNumero("/nexus/pantalla", Cupo.DIA, l).equals(Cupo.DIA), null);
        System.out.println(bien + " bien · " + mal + " mal"); if (mal > 0) System.exit(1);
    }
}
