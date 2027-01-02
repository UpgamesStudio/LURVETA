package com.lurveta.nexa;

import java.util.Arrays;

// «Avísame si llega alguna notificación» (0.6, punto 2). Corre sin Android, con las demás reglas.
public class AvisosPrueba {
    static int bien, mal;
    static void ok(String que, boolean si) { if (si) bien++; else { mal++; System.out.println("MAL: " + que); } }
    static void es(String frase, String esperado) {
        String r = Ordenes.entender(frase);
        boolean si = esperado == null ? r == null || !r.contains("\"avisos\"") : esperado.equals(r);
        ok("«" + frase + "»", si);
        if (!si) System.out.println("   salió " + r);
    }
    static String p(String modo) { return "[{\"tipo\":\"avisos\",\"modo\":\"" + modo + "\"}]"; }
    static String p(String modo, String k, String v) { return "[{\"tipo\":\"avisos\",\"modo\":\"" + modo + "\",\"" + k + "\":\"" + v + "\"}]"; }
    static Avisos.Llegada ll(String app, String quien, boolean mensaje, boolean grupo) { return new Avisos.Llegada(app, quien, mensaje, grupo); }

    public static void main(String[] a) {
        // Su frase exacta del 23 de diciembre, y otras formas de pedirlo
        es("avísame si llega alguna notificación", p("todo"));
        es("nexa avisame si me llega algo", p("todo"));
        es("avísame cuando llegue una notificación", p("todo"));
        es("léeme las notificaciones cuando lleguen", p("todo"));
        es("avísame de las notificaciones a medida que lleguen", p("todo"));
        es("avísame si llega algo por una hora", p("todo", "minutos", "60"));
        es("avísame si llega alguna notificación durante 30 minutos", p("todo", "minutos", "30"));
        es("avísame si me escriben", p("mensajes"));
        es("avísame si alguien me escribe por media hora", p("mensajes", "minutos", "30"));
        es("avísame si escribe mamita", p("persona", "quien", "mamita"));
        es("avísame cuando me responda Nati", p("persona", "quien", "Nati"));
        es("avísame si me escribe mi mamá por dos horas", "[{\"tipo\":\"avisos\",\"modo\":\"persona\",\"quien\":\"mamá\",\"minutos\":\"120\"}]");
        es("avísame lo de Instagram", p("de", "quien", "Instagram"));
        es("avísame si llega algo de Instagram", p("de", "quien", "Instagram"));
        es("avísame si llega un mensaje de Nati", p("de", "quien", "Nati"));
        es("solo lo urgente", p("urgente"));
        es("avísame solo si es urgente", p("urgente"));
        es("avísame solo lo importante por una hora", p("urgente", "minutos", "60"));
        es("ya no me avises", p("apagar"));
        es("deja de avisarme", p("apagar"));
        es("quita los avisos", p("apagar"));
        es("no me leas más las notificaciones", p("apagar"));
        // Preguntar por lo que ya llegó
        es("¿cuál fue mi última notificación?", p("ultima"));
        es("léeme la última notificación", p("ultima"));
        es("¿qué fue lo último que me llegó?", p("ultima"));
        es("¿cuántas notificaciones tengo?", p("cuantas"));
        es("cuántas notificaciones tengo sin ver", p("cuantas"));
        es("¿qué me llegó de Instagram?", p("lista", "quien", "Instagram"));
        es("¿qué notificaciones tengo?", p("lista"));
        es("léeme mis notificaciones", p("lista"));
        // Lo que NO es esto: recordatorios, mensajes de WhatsApp y la cortina de notificaciones siguen como estaban
        es("avísame en una hora", null);
        es("avísame cuando pase una hora", null);
        es("avísame a las 6 que tengo clase", null);
        es("¿quién me escribió?", null);
        es("léeme los mensajes", null);
        es("¿qué me llegó de whatsapp?", null);
        es("abre las notificaciones", null);
        es("avísale a mamita que ya voy", null);
        // Lo que nunca se dice en voz alta
        ok("un código de verificación", Avisos.secreto("com.algo", "Algo", "Tu código", "Tu código de verificación es 482913"));
        ok("un código en inglés", Avisos.secreto("com.algo", "Algo", "", "G-204815 is your verification code"));
        ok("una app de banco, diga lo que diga", Avisos.secreto("com.todo1.mobile", "Bancolombia", "Hola", "Tienes una oferta"));
        ok("un mensaje corriente con un número no es secreto", !Avisos.secreto("com.whatsapp", "WhatsApp", "Nati", "nos vemos a las 3 en la 45"));
        ok("un precio no es un código", !Avisos.secreto("com.tienda", "Tienda", "Oferta", "Tu código de descuento: 20% en zapatos por $120.000"));
        // Urgente
        ok("urgente: lo dice", Avisos.urgente("Mijo es urgente, llámame"));
        ok("urgente: ayuda", Avisos.urgente("ayúdame por favor"));
        ok("no urgente", !Avisos.urgente("jaja qué más, cómo amaneciste"));
        // Qué entra en cada pedido
        ok("todo: cualquier app", Avisos.aplica("todo", "", "Instagram", "A alguien le gustó tu foto", "", false));
        ok("mensajes: una app que no es de mensajes, no", !Avisos.aplica("mensajes", "", "Instagram", "A alguien le gustó tu foto", "", false));
        ok("persona: ella sí", Avisos.aplica("persona", "mamita", "WhatsApp Business", "Mamita", "hola mijo", true));
        ok("persona: otra no", !Avisos.aplica("persona", "mamita", "WhatsApp", "Nati", "hola", true));
        ok("de una app", Avisos.aplica("de", "instagram", "Instagram", "x", "y", false));
        ok("de una persona", Avisos.aplica("de", "nati", "WhatsApp", "Nati", "hola", true));
        ok("de otra app, no", !Avisos.aplica("de", "instagram", "TikTok", "x", "y", false));
        ok("urgente: un mensaje urgente", Avisos.aplica("urgente", "", "WhatsApp", "Mamita", "es urgente", true));
        ok("urgente: uno corriente, no", !Avisos.aplica("urgente", "", "WhatsApp", "Mamita", "hola", true));
        ok("apagado: nada", !Avisos.aplica("", "", "WhatsApp", "Mamita", "hola", true));
        // Cómo se dicen
        ok("uno de una persona", "Mamita te escribió por WhatsApp Business. ¿Te lo leo?".equals(Avisos.anuncio(Arrays.asList(ll("WhatsApp Business", "Mamita", true, false)), false)));
        ok("una ráfaga de la misma persona se dice una vez", "Nati te escribió por WhatsApp, 3 mensajes. ¿Te los leo?".equals(Avisos.anuncio(Arrays.asList(ll("WhatsApp", "Nati", true, false), ll("WhatsApp", "Nati", true, false), ll("WhatsApp", "Nati", true, false)), false)));
        ok("un grupo no se lee uno por uno", "Hay 4 mensajes nuevos en el grupo LOS AMO, por WhatsApp. ¿Te los leo?".equals(Avisos.anuncio(Arrays.asList(ll("WhatsApp", "LOS AMO", true, true), ll("WhatsApp", "LOS AMO", true, true), ll("WhatsApp", "LOS AMO", true, true), ll("WhatsApp", "LOS AMO", true, true)), false)));
        ok("una app cualquiera", "Te llegó una notificación de Instagram: A alguien le gustó tu foto.".equals(Avisos.anuncio(Arrays.asList(ll("Instagram", "A alguien le gustó tu foto", false, false)), false)));
        ok("varias personas", "Te escribieron Mamita y Nati. ¿Te los leo?".equals(Avisos.anuncio(Arrays.asList(ll("WhatsApp", "Mamita", true, false), ll("WhatsApp", "Nati", true, false)), false)));
        ok("mezcla de apps", "Te llegaron 3 notificaciones: 2 de WhatsApp y 1 de Instagram.".equals(Avisos.anuncio(Arrays.asList(ll("WhatsApp", "Mamita", true, false), ll("Instagram", "x", false, false), ll("WhatsApp", "Nati", true, false)), false)));
        ok("bloqueado: solo la app", "Te llegó algo de WhatsApp. Desbloquea y te lo leo.".equals(Avisos.anuncio(Arrays.asList(ll("WhatsApp", "Mamita", true, false)), true)));
        ok("bloqueado, varias: sin nombres", "Te llegaron 2 notificaciones: 1 de WhatsApp y 1 de Instagram. Desbloquea y te las leo.".equals(Avisos.anuncio(Arrays.asList(ll("WhatsApp", "Mamita", true, false), ll("Instagram", "x", false, false)), true)));
        ok("cuántas", "Tienes 3 notificaciones: 2 de WhatsApp y 1 de Instagram.".equals(Avisos.resumen("cuantas", Arrays.asList(ll("WhatsApp", "Mamita", true, false), ll("Instagram", "x", false, false), ll("WhatsApp", "Nati", true, false)), false)));
        ok("la última", "Lo último que llegó es de WhatsApp: Mamita te escribió.".equals(Avisos.resumen("ultima", Arrays.asList(ll("WhatsApp", "Mamita", true, false), ll("Instagram", "x", false, false)), false)));
        ok("la última, bloqueado: solo la app", "Lo último que llegó es de WhatsApp. Desbloquea y te digo más.".equals(Avisos.resumen("ultima", Arrays.asList(ll("WhatsApp", "Mamita", true, false)), true)));
        ok("la última es un código: no se dice", "Lo último que llegó es de Mensajes, y eso no lo digo en voz alta.".equals(Avisos.resumen("ultima", Arrays.asList(ll("Mensajes", "", false, false)), false)));
        ok("la lista", "Tienes 2 notificaciones: 1 de Instagram y 1 de WhatsApp. De Instagram: A alguien le gustó tu foto. De WhatsApp: el grupo Familia.".equals(Avisos.resumen("lista", Arrays.asList(ll("Instagram", "A alguien le gustó tu foto", false, false), ll("WhatsApp", "Familia", true, true)), false)));
        ok("sin notificaciones", "No tienes notificaciones ahora.".equals(Avisos.resumen("lista", Arrays.asList(), false)));
        ok("confirma qué y hasta cuándo", "Listo, te aviso cuando te escriba Mamita, durante una hora.".equals(Avisos.confirma("persona", "Mamita", 60)));
        ok("confirma sin plazo", "Listo, te aviso de cada notificación que llegue, hasta que me digas «ya no me avises».".equals(Avisos.confirma("todo", "", 0)));
        System.out.println(bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
