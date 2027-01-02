package com.lurveta.nexa;

/**
 * 0.7: lo que se dice cuando algo viene con un plan. Una sola frase por función: con qué plan viene, qué hace y qué sigue gratis. Java
 * puro, sin Android: pruebas/OfertaPrueba.java. Cuándo se puede decir lo decide OfertaNexa, el único sitio por donde pasa una oferta.
 */
final class Oferta {
    private Oferta() { }

    /** En una emergencia, una llamada, una guía o leyéndole algo no se ofrece nada: solo esto. */
    static final String AHORA_NO = "Ahora no puedo cambiar eso.";
    static final String UNA_VEZ = "Lo digo una vez y no insisto.";
    private static final String NUMEROS = "Los números de cada publicación te los digo siempre, sin plan.";

    /** Lo que ayuda a ver, leer o llamar: la pantalla, la cámara, los mensajes, los avisos y los códigos. Solo eso; pedir otra cosa no calla las ofertas. */
    static boolean asiste(String tipo) { return tipo != null && tipo.matches("pantalla|pantalla_sigue|camara|mirar|mensajes|avisos|codigo|estafa|llamar"); }
    /** Lo que tarda en decir lo que contestó, en milisegundos. */
    static long dura(String dicho) { return dicho == null || dicho.isEmpty() ? 0 : Math.min(180000, 2000 + 75L * dicho.length()); }
    /** ¿Sigue ayudando? Haciéndolo, diciéndolo, o con la pregunta que dejó («¿Sigo?») todavía abierta: la misma, no otra que vino después. */
    static boolean ayudando(int enCurso, long ahora, long hastaDecirlo, Object pregunta, Object abierta) { return enCurso > 0 || ahora < hastaDecirlo || pregunta != null && pregunta == abierta; }

    // id, plan, con qué viene (% es el plan), qué hace, qué sigue gratis, y lo mismo si ya tiene la función de la que esta es la mejora
    private static final String[][] F = {
        { "comparar", "premium", "Comparar tus publicaciones viene con %.", "Pongo dos frente a frente y te digo cuál gana.", NUMEROS },
        { "resumen_dia", "premium", "Decirte tu día en Lurveta sin que lo pidas viene con %.", "Cada noche te cuento cuánto te descargaron, qué vieron más y qué falta por responder.", "Si me preguntas cómo vas hoy, te lo digo siempre." },
        { "alertas", "avanzado", "Avisarte cuando llegues a un número viene con %.", "Me dices, por ejemplo, cien descargas, y apenas llegues te lo digo.", NUMEROS },
        { "informe", "avanzado", "El informe de la semana viene con %.", "Te cuento tu mejor día, qué descargaron más y qué te falta responder.", NUMEROS },
        { "publicar_luego", "avanzado", "Dejar una publicación para una hora viene con %.", "La guardo lista y a esa hora te pregunto si sale.", "Publicarla ahora es gratis: pídemelo sin la hora.", "Publicarla ahora es gratis: di «publícala»." },
        { "contesto", "premium", "Que conteste por ti viene con %.", "Si estás ocupado, contesto por WhatsApp Business y Lurveta, y te aviso lo urgente.", "Leerte los mensajes y responder lo que me dictes es gratis siempre." },
        { "contesto_fino", "avanzado", "El horario y el trato para cada quien vienen con %.", "Contesto por ti a las horas que digas, y a cada persona le hablo como quieras.", "Leerte los mensajes y responder lo que me dictes es gratis siempre.", "Lo demás de «Contesto por ti» sigue igual." },
        { "rutinas_solas", "premium", "Las rutinas que arrancan solas vienen con %.", "Hago lo que me digas al conectar los audífonos, al llegar a un sitio o a una hora, sin que lo pidas.", "Si me lo pides en el momento, lo hago siempre." },
        { "varios_equipos", "avanzado", "Tener tus rutinas en varios celulares viene con %.", "Las guardas en uno y te sirven en los demás.", "Si me pides algo en el momento, lo hago siempre.", "Las de este celular siguen igual." },
        { "estilos", "premium", "Los otros estilos y temas vienen con %.", "Cambian cómo me veo y de qué te hablo en el mensaje del día.", "La burbuja de siempre, la letra grande y la lectura clara son gratis." },
        { "dia_armado", "avanzado", "Armarte el día viene con %.", "Pongo tus pendientes en los ratos libres que te dejan tus citas.", "Decirte qué tienes hoy es gratis: di «¿qué tengo hoy?»." },
    };
    private static String[] f(String id) { for (String[] x : F) if (x[0].equals(id)) return x; throw new IllegalArgumentException(id); }
    static String[] ids() { String[] r = new String[F.length]; for (int i = 0; i < r.length; i++) r[i] = F[i][0]; return r; }

    /** El plan que la trae: el que diga el servidor y, si no lo dice, el de siempre. */
    static String plan(String id, String delServidor) { return "premium".equals(delServidor) || "avanzado".equals(delServidor) ? delServidor : f(id)[1]; }
    static String nombre(String plan) { return "avanzado".equals(plan) ? "Avanzado" : "Premium"; }

    /** Con qué plan viene, en una frase. */
    static String viene(String id, String plan) { return f(id)[2].replace("%", nombre(plan)); }
    /** Qué hace, y qué sigue gratis. `mejora`: ya tiene la función de la que esta es la mejora (o ya hay algo listo que puede salir gratis). */
    static String cuerpo(String id, boolean mejora) { String[] x = f(id); return x[3] + " " + (mejora && x.length > 5 ? x[5] : x[4]); }
    static String dicho(String id, String plan, boolean mejora) { return viene(id, plan) + " " + cuerpo(id, mejora); }
    /** El servidor todavía no la enciende: ni se ofrece ni se vende. Dice que aún no, y lo que sí puede. */
    static String todavia(String id, boolean mejora) { String[] x = f(id); return "Todavía no puedo hacer eso. " + (mejora && x.length > 5 ? x[5] : x[4]); }
    /** La función de la que esta es la mejora, o "". */
    static String base(String id) { return id.equals("contesto_fino") ? "contesto" : id.equals("varios_equipos") ? "rutinas_solas" : ""; }

    /** Páginas, modelos y documentos: el plan lo dice el servidor. Si los trae Premium, también los trae Avanzado. */
    static String creaciones(String plan) { return "Crear páginas, modelos y archivos viene con " + ("premium".equals(plan) ? "Premium y con Avanzado" : "Avanzado") + "."; }
}
