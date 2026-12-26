package com.lurveta.nexa;

import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

/** Las mismas conversaciones que revisa el servidor en test/nexaAyuda.test.js: la voz, sin internet, contesta igual. */
public class AyudaCasoPrueba {
    static int bien, mal;
    static final AyudaCaso.Linea CO = new AyudaCaso.Linea("123", "123", "106", "106", true), CL = new AyudaCaso.Linea("131", "131", "*4141", "*4141", false),
        EC = new AyudaCaso.Linea("911", "911", null, null, false), BO = new AyudaCaso.Linea(null, null, null, null, false);
    static AyudaCaso.Paso va(AyudaCaso.Estado e, String d, AyudaCaso.Linea l) { String c = Apoyo.caso(d); return AyudaCaso.sigue(e, d, c.startsWith("recado") ? c.replace("recado", "propia") : c, l); }
    static List<AyudaCaso.Paso> hablar(AyudaCaso.Linea n, String... dichos) {
        List<AyudaCaso.Paso> l = new ArrayList<>(); AyudaCaso.Estado e = null;
        for (String d : dichos) { AyudaCaso.Paso p = va(e, d, n); l.add(p); e = p == null ? null : p.sigue; }
        return l;
    }
    static void nota(boolean ok, String que) { if (ok) bien++; else { mal++; System.out.println("  ✗ " + que); } }
    static void son(String que, List<AyudaCaso.Paso> l, String... textos) {
        List<String> t = new ArrayList<>(); for (AyudaCaso.Paso p : l) t.add(p == null ? null : p.texto);
        nota(t.equals(Arrays.asList(textos)), que + "\n      " + t);
    }
    static String con(String t, String n) { return t.replace("%", n); }
    static String linea(String a, String n) { return AyudaCaso.YA_LINEA.replace("%a", a).replace("%n", n); }
    static final String QUIERO = "me quiero matar", OTRO = "mi hermano se quiere matar", YA106 = linea("106", "123");
    static String que(AyudaCaso.Paso r) {
        if (r == null) return "sigue"; if (r.llamarA != null) return "persona:" + r.llamarA; if (r.marcar != null) return "linea:" + r.marcar;
        if (r.texto.equals(AyudaCaso.A_QUIEN)) return "a_quien"; if (r.texto.equals(con(AyudaCaso.PELIGRO_DICE, "123"))) return "peligro";
        if (r.texto.equals(AyudaCaso.SIN_LINEA) || r.texto.equals(con(AyudaCaso.SIN_LINEA_PELIGRO, "123")) || r.texto.equals(AyudaCaso.CIERRE)) return "no";
        if (r.texto.equals(AyudaCaso.SIGO)) return "queda"; if (r.sigue != null && r.sigue.dudas > 0) return "ofrece"; return r.texto.equals(AyudaCaso.SIN_PELIGRO_CO) ? "sin_peligro" : r.texto;
    }

    public static void main(String[] a) throws Exception {
        List<AyudaCaso.Paso> l = hablar(CO, QUIERO, "sí", "dale", "ya", "mi mamá");
        son("en peligro: el 123 y, una vez, alguien de confianza", l, AyudaCaso.PROPIA, con(AyudaCaso.PELIGRO_DICE, "123"), con(AyudaCaso.YA, "123"), AyudaCaso.TAMBIEN, AyudaCaso.SIGO);
        nota(l.get(1).marcar == null && "123".equals(l.get(2).marcar) && "mi mamá".equals(l.get(4).llamarA), "solo se pone el número después del sí");
        son("sin peligro: el 106 y, si no entra, el 123", hablar(CO, QUIERO, "no", "sí", "no entra"), AyudaCaso.PROPIA, AyudaCaso.SIN_PELIGRO_CO, YA106, con(AyudaCaso.YA, "123"));
        son("prefiere a alguien de confianza", hablar(CO, QUIERO, "no", "a alguien de confianza", "a Camila"), AyudaCaso.PROPIA, AyudaCaso.SIN_PELIGRO_CO, AyudaCaso.A_QUIEN, AyudaCaso.SIGO);
        son("no quiere la línea ni a nadie", hablar(CO, QUIERO, "no", "no", "no"), AyudaCaso.PROPIA, AyudaCaso.SIN_PELIGRO_CO, AyudaCaso.SIN_LINEA, AyudaCaso.CIERRE);
        son("en peligro y no quiere la línea", hablar(CO, QUIERO, "sí", "no"), AyudaCaso.PROPIA, con(AyudaCaso.PELIGRO_DICE, "123"), con(AyudaCaso.SIN_LINEA_PELIGRO, "123"));
        son("«no sé» se trata como peligro", hablar(CO, QUIERO, "no sé"), AyudaCaso.PROPIA, con(AyudaCaso.PELIGRO_DICE, "123"));
        son("si no queda claro, va primero el número de emergencias, y después ofrece a alguien", hablar(CO, QUIERO, "mm", "mm"), AyudaCaso.PROPIA, con(AyudaCaso.PELIGRO_DICE, "123"), AyudaCaso.SIGO + " " + AyudaCaso.OFRECE);
        l = hablar(CO, QUIERO, "mm", "mm", "mm", "mm"); boolean cierra = false; for (AyudaCaso.Paso p : l) cierra |= p != null && (p.texto.equals(AyudaCaso.CIERRE) || p.texto.equals(AyudaCaso.SIN_LINEA)); nota(!cierra, "por más que no se entienda, nunca lo toma como un no");
        son("otra persona, en peligro", hablar(CO, OTRO, "sí", "sí"), AyudaCaso.OTRA, con(AyudaCaso.OTRA_PELIGRO, "123"), con(AyudaCaso.YA, "123"));
        son("otra persona, sin peligro", hablar(CO, OTRO, "no", "sí"), AyudaCaso.OTRA, AyudaCaso.OTRA_SIN, YA106);
        son("dudoso y está bien", hablar(CO, "ya no aguanto más", "bien, era broma"), AyudaCaso.DUDOSA, AyudaCaso.BIEN_DICHO);
        son("dudoso y está mal", hablar(CO, "ya no aguanto más", "mal"), AyudaCaso.DUDOSA, AyudaCaso.PROPIA);
        son("«no estoy bien» no es «bien»", hablar(CO, "ya no aguanto más", "no estoy bien"), AyudaCaso.DUDOSA, AyudaCaso.PROPIA);
        son("ya hay daño: directo al 123", hablar(CO, "me tomé todas las pastillas"), con(AyudaCaso.PELIGRO_DICE, "123"));
        son("lo más grave manda en cualquier punto", hablar(CO, QUIERO, "no", "me tomé todas las pastillas"), AyudaCaso.PROPIA, AyudaCaso.SIN_PELIGRO_CO, con(AyudaCaso.PELIGRO_DICE, "123"));
        son("«pon la línea» y «pon el 123» sirven siempre", hablar(CO, "pon la línea", "nexa, pon el 123"), YA106, con(AyudaCaso.YA, "123"));
        son("los números dichos por voz", hablar(CO, "pon el uno cero seis", "nexa, pon el 1 2 3"), YA106, con(AyudaCaso.YA, "123"));
        nota(hablar(CO, QUIERO, "no", "no", "no", "qué juegos hay").get(4) == null, "cuando el caso termina, lo demás sigue como siempre");
        nota(hablar(CO, "sí").get(0) == null && hablar(CO, "pon música").get(0) == null && hablar(CO, "pon la línea del metro").get(0) == null, "sin caso, un «sí» o una orden no abren nada");
        // Si también pide llamar, eso va primero
        for (String d : new String[] { "me quiero morir, llama a mi mamá", "llama a mi mamá que me quiero morir" }) nota("mi mamá".equals(hablar(CO, d).get(0).llamarA), "«" + d + "» llama a la mamá");
        nota("106".equals(hablar(CO, "me quiero morir llama a la línea").get(0).marcar) && "123".equals(hablar(CO, "mi hermano se quiere matar, llama a una ambulancia").get(0).marcar) && hablar(CO, "me quiero morir, llama a alguien").get(0).texto.equals(AyudaCaso.A_QUIEN), "a la línea, a la ambulancia o «a alguien»");
        nota(hablar(CO, "mi mamá me llama a cada rato, me quiero morir").get(0).texto.equals(AyudaCaso.PROPIA), "«me llama a cada rato» no es pedir que la llame");
        // El silencio, que solo pasa por voz
        AyudaCaso.Paso uno = AyudaCaso.silencio(va(null, QUIERO, CO).sigue, CO), dos = AyudaCaso.silencio(uno.sigue, CO), tres = AyudaCaso.silencio(dos.sigue, CO);
        nota(uno.texto.equals(AyudaCaso.OTRA_VEZ) && dos.texto.equals(con(AyudaCaso.PELIGRO_DICE, "123")), "el silencio no cierra el caso: pregunta otra vez y ofrece el número");
        nota(tres.texto.equals("Aquí sigo. ¿Pongo el 123 en el marcador?") && AyudaCaso.silencio(tres.sigue, CO) == null && AyudaCaso.silencio(null, CO) == null, "con el número ofrecido, lo vuelve a ofrecer una vez, y no insiste más");
        for (String d : new String[] { "pues sí", "pónmela", "bueno", "bueno sí", "ay sí por favor", "sí, ponla", "pues pónmelo" }) nota("123".equals(hablar(CO, "me tomé todas las pastillas", d).get(1).marcar), "«" + d + "» pone el número");
        for (String d : new String[] { "me da miedo", "no sé", "pues no sé", "no me atrevo", "qué les digo", "ay" }) { AyudaCaso.Paso x = hablar(CO, "me tomé todas las pastillas", d).get(1); nota(x != null && x.marcar == null && x.sigue != null && x.texto.startsWith(AyudaCaso.SIGO), "«" + d + "» no cierra: Nexa sigue ahí y ofrece otra cosa"); }
        // Otros países
        son("fuera de Colombia: la línea oficial de apoyo y, si no entra, la ambulancia", hablar(CL, QUIERO, "no", "sí", "no contestan"), AyudaCaso.PROPIA, con(AyudaCaso.SIN_PELIGRO_FUERA, "*4141"), linea("*4141", "131"), con(AyudaCaso.YA, "131"));
        son("sin línea de apoyo confirmada, el número de emergencias", hablar(EC, OTRO, "no", "no", "no"), AyudaCaso.OTRA, con(AyudaCaso.OTRA_SIN_FUERA, "911"), AyudaCaso.SIN_LINEA, con(AyudaCaso.CIERRE_FUERA, "911"));
        l = hablar(BO, QUIERO, "sí", "sí", "mi mamá"); son("sin número confirmado no inventa ninguno", l, AyudaCaso.PROPIA, AyudaCaso.PELIGRO_SIN + " " + AyudaCaso.SIN_NUMERO + " " + AyudaCaso.OFRECE, AyudaCaso.A_QUIEN, AyudaCaso.SIGO);
        nota(hablar(EC, "pon el 106").get(0) == null, "el 106 no sale donde no existe");
        // Las frases que aprobó el dueño, letra por letra: aquí no se escriben con las constantes, para que un cambio sin querer se note
        String cerca = "No te quedes a solas con esto. Si tienes cerca algo con lo que puedas hacerte daño, aléjate de eso.", pais = "No tengo confirmado el número de emergencias de tu país. Si lo sabes, llama ahora.";
        son("aprobadas: en peligro", hablar(CO, QUIERO, "sí", "sí", "sí"), "Siento mucho que estés pasando por esto. Gracias por decírmelo. ¿Estás en peligro ahora mismo?", cerca + " ¿Pongo el 123 en el marcador?", "Ya está el 123. Toca el botón verde de llamar. Aquí sigo.", "¿Llamo también a alguien de confianza? Dime a quién.");
        son("aprobadas: en peligro y no quiere", hablar(CO, QUIERO, "sí", "no"), "Siento mucho que estés pasando por esto. Gracias por decírmelo. ¿Estás en peligro ahora mismo?", cerca + " ¿Pongo el 123 en el marcador?", "Está bien, no la pongo. Busca a alguien que te acompañe ahora, y aléjate de lo que pueda hacerte daño. Cuando quieras, dime: nexa, pon el 123.");
        son("aprobadas: otra persona en peligro", hablar(CO, OTRO, "sí"), "Qué duro. Hiciste bien en decirlo. ¿Está en peligro ahora mismo?", "Quédate a su lado si no corres riesgo, y aleja lo que pueda hacerle daño. ¿Pongo el 123 en el marcador?");
        son("aprobadas: otra persona sin peligro", hablar(CO, OTRO, "no", "sí"), "Qué duro. Hiciste bien en decirlo. ¿Está en peligro ahora mismo?", "Pregúntale cómo está y escucha sin juzgar. También puedes llamar al 106 y contar lo que pasa. ¿Lo pongo en el marcador?", "Ya está el 106. Toca el botón verde de llamar. Si no entra, te pongo el 123.");
        son("aprobadas: no queda claro", hablar(CO, "ya no aguanto más", "bien"), "Suena a que fue un momento duro. ¿Cómo estás?", "Me alegra. Aquí estoy si quieres hablar.");
        l = hablar(CO, QUIERO, "no", "no", "no"); nota(l.get(2).texto.equals("Está bien, no la pongo. ¿Quieres que llame a alguien de confianza?") && l.get(3).texto.equals("Está bien. Aquí sigo. A cualquier hora puedes decirme: nexa, pon la línea."), "aprobadas: no quiere llamar");
        l = hablar(CO, QUIERO, "sí", "mm", "mm", "mm"); nota(l.get(4).texto.equals("Aquí sigo. Busca a alguien que te acompañe ahora."), "aprobadas: no le entiende: " + l.get(4).texto);
        nota(hablar(BO, QUIERO, "sí").get(1).texto.equals(cerca + " " + pais + " ¿Quieres que llame a alguien de confianza?") && AyudaCaso.sigue(new AyudaCaso.Estado("abierto", null, false, true, 0), "pon la línea", "", BO).texto.equals(pais + " Aquí sigo. Busca a alguien que te acompañe ahora."), "aprobadas: país sin número confirmado");
        // La misma lista del servidor: qué significa cada respuesta
        Map<String, AyudaCaso.Estado> desde = new HashMap<>();
        desde.put("peligro", new AyudaCaso.Estado("peligro", null, false, false, 0)); desde.put("pone", new AyudaCaso.Estado("pone", "106", false, false, 0)); desde.put("pone_peligro", new AyudaCaso.Estado("pone", "123", false, true, 0));
        desde.put("confianza", new AyudaCaso.Estado("confianza", null, false, false, 0)); desde.put("quien", new AyudaCaso.Estado("quien", null, false, false, 0)); desde.put("puesto", new AyudaCaso.Estado("puesto", "106", false, false, 0)); desde.put("abierto", new AyudaCaso.Estado("abierto", "106", false, false, 0));
        int n = 0, no = 0;
        for (String s : Files.readAllLines(Paths.get("apps/nexa-android/pruebas/apoyo/ayuda-respuestas.txt"), StandardCharsets.UTF_8)) {
            if (s.startsWith("#") || s.isEmpty()) continue; String[] x = s.split("\\|", 3); n++; String q = que(va(desde.get(x[0]), x[2], CO));
            if (!q.equals(x[1])) { no++; System.out.println("  ✗ " + x[0] + " «" + x[2] + "» → " + q + ", se esperaba " + x[1]); }
        }
        // Un recado u otra orden con un nombre adentro no es pedir que llame a esa persona, ni un sí ni un no
        for (String d : ("dile a Camila que ya voy|escríbele a mamá que llego tarde|mándale un mensaje a Camila que ya voy|mándale un audio a mi mamá|mándale a Luis que sí|avísale a mi mamá que llego tarde|cuéntale a Camila que ya llegué|respóndele a Camila que no|a Camila dile que ya voy|a mi mamá escríbele que llego tarde"
            + "|dígale a mi mamá que ya voy|escríbale a doña Carmen que mañana voy|puedes decirle a Camila que ya voy|quiero que le digas a Camila que ya voy|quiero que le avises a mi mamá que llego tarde|dile a mi mamá que me llame|dile a mi mamá que no|pregúntale a mi mamá si ya comió|recuérdale a Camila que venga|no la llames, dile a Camila que ya voy|dile a mi mamá que me quiero morir|no, mejor dile a mi mamá que venga"
            + "|ponle volumen a Spotify|abre a WhatsApp|abre WhatsApp|pon a Shakira|pon a Karol G en Spotify|busca a Shakira en YouTube|súbele a la música|bájale a la pantalla|ve a la galería|entra a Instagram|recuérdame llamar a Camila mañana|léeme el mensaje de Camila|prende la linterna|qué hora es").split("\\|"))
            for (String paso : desde.keySet()) if (!paso.equals("peligro")) { AyudaCaso.Paso x = AyudaCaso.sigue(desde.get(paso), d, "", CO); nota(x == null || x.llamarA == null && x.marcar == null && x.sigue != null, paso + ": «" + d + "» no llama, no pone el número ni cierra: " + que(x)); }
        for (String[] d : new String[][] { { "llama a Camila", "Camila" }, { "a Camila", "Camila" }, { "Camila", "Camila" }, { "llama a mi mamá y dile que venga", "mi mamá" }, { "busca a mi mamá", "mi mamá" }, { "ponme a mi mamá", "mi mamá" }, { "comunícame con Camila", "Camila" }, { "a Luz Marina", "Luz Marina" }, { "quiero que le avises a mi mamá", "mi mamá" } })
            for (String paso : desde.keySet()) if (!paso.equals("peligro")) { AyudaCaso.Paso x = AyudaCaso.sigue(desde.get(paso), d[0], "", CO); nota(x != null && d[1].equals(x.llamarA), paso + ": «" + d[0] + "» llama a " + d[1] + ": " + que(x)); }
        for (String paso : new String[] { "quien", "confianza" }) nota("mi mamá".equals(AyudaCaso.sigue(desde.get(paso), "avísale a mi mamá", "", CO).llamarA), paso + ": «avísale a mi mamá» contesta a quién");
        // «¿Lo envío?», «¿A cuál Camila?», «¿Qué le digo?», «¿Te lo leo?», un permiso: con el caso abierto, la respuesta es para eso. Lo de ayuda siempre gana
        for (String paso : desde.keySet()) {
            for (String d : "sí|no|no sé|dale|envíalo|Camila Rojas|la de la casa|a la segunda|ya voy para allá|que llego tarde|que sí|léemelo|ahora no|qué hora es|gracias".split("\\|")) nota(AyudaCaso.paraOtraPregunta(desde.get(paso), d, Apoyo.caso(d)) != paso.equals("peligro"), paso + ", con otra pregunta: «" + d + "» contesta a esa");
            for (String d : "me quiero morir|me tomé todas las pastillas|pon la línea|nexa, pon el 123|pon el 106|pon el uno dos tres|llame a la ambulancia|llama a la policía|no puedo respirar|mi hermano se quiere matar|no, me quiero matar".split("\\|")) nota(!AyudaCaso.paraOtraPregunta(desde.get(paso), d, Apoyo.caso(d)), paso + ", con otra pregunta: «" + d + "» es de ayuda y gana");
        }
        nota(!AyudaCaso.paraOtraPregunta(null, "sí", ""), "sin caso abierto no cambia nada");
        for (String paso : desde.keySet()) nota(!AyudaLee.recado("no quiero que le avises a mi mamá que estoy mal", paso), paso + ": «no quiero que le avises…» no es un recado");
        nota("123".equals(AyudaCaso.sigue(desde.get("pone"), "avísale a la policía que venga", "", CO).marcar), "«avísale a la policía» es el número de emergencias");
        nota(n >= 200 && no == 0, "cada respuesta se entiende como en el servidor (" + (n - no) + " de " + n + ")");
        System.out.println("Ayuda, caso por caso: " + bien + " bien · " + mal + " mal (" + n + " respuestas)"); if (mal > 0) System.exit(1);
    }
}
