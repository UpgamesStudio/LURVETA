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
        l = hablar(BO, QUIERO, "sí", "sí", "mi mamá"); son("sin número confirmado no inventa ninguno", l, AyudaCaso.PROPIA, AyudaCaso.PELIGRO_SIN + " " + AyudaCaso.OFRECE, AyudaCaso.A_QUIEN, AyudaCaso.SIGO);
        nota(hablar(EC, "pon el 106").get(0) == null, "el 106 no sale donde no existe");
        // La misma lista del servidor: qué significa cada respuesta
        Map<String, AyudaCaso.Estado> desde = new HashMap<>();
        desde.put("peligro", new AyudaCaso.Estado("peligro", null, false, false, 0)); desde.put("pone", new AyudaCaso.Estado("pone", "106", false, false, 0)); desde.put("pone_peligro", new AyudaCaso.Estado("pone", "123", false, true, 0));
        desde.put("confianza", new AyudaCaso.Estado("confianza", null, false, false, 0)); desde.put("quien", new AyudaCaso.Estado("quien", null, false, false, 0)); desde.put("puesto", new AyudaCaso.Estado("puesto", "106", false, false, 0)); desde.put("abierto", new AyudaCaso.Estado("abierto", "106", false, false, 0));
        int n = 0, no = 0;
        for (String s : Files.readAllLines(Paths.get("apps/nexa-android/pruebas/apoyo/ayuda-respuestas.txt"), StandardCharsets.UTF_8)) {
            if (s.startsWith("#") || s.isEmpty()) continue; String[] x = s.split("\\|", 3); n++; String q = que(va(desde.get(x[0]), x[2], CO));
            if (!q.equals(x[1])) { no++; System.out.println("  ✗ " + x[0] + " «" + x[2] + "» → " + q + ", se esperaba " + x[1]); }
        }
        nota(n >= 200 && no == 0, "cada respuesta se entiende como en el servidor (" + (n - no) + " de " + n + ")");
        System.out.println("Ayuda, caso por caso: " + bien + " bien · " + mal + " mal (" + n + " respuestas)"); if (mal > 0) System.exit(1);
    }
}
