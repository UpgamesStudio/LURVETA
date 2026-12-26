package com.lurveta.nexa;

import java.util.*;

/** Las mismas conversaciones que revisa el servidor en test/nexaAyuda.test.js: la voz, sin internet, contesta igual. */
public class AyudaCasoPrueba {
    static int bien, mal;
    static final Map<String, String> CASOS = new HashMap<>();
    static { for (String[] x : new String[][] { { "me quiero matar", "propia" }, { "mi hermano se quiere matar", "otra" }, { "ya no aguanto más", "dudosa" }, { "me tomé todas las pastillas", "propia+" }, { "mi hermano se tomó todas las pastillas", "otra+" } }) CASOS.put(x[0], x[1]); }
    static List<AyudaCaso.Paso> hablar(String n, boolean co, String... dichos) {
        List<AyudaCaso.Paso> l = new ArrayList<>(); AyudaCaso.Estado e = null;
        for (String d : dichos) { AyudaCaso.Paso p = AyudaCaso.sigue(e, d, CASOS.getOrDefault(d, ""), n, co); l.add(p); e = p == null ? null : p.sigue; }
        return l;
    }
    static void nota(boolean ok, String que) { if (ok) bien++; else { mal++; System.out.println("  ✗ " + que); } }
    static void son(String que, List<AyudaCaso.Paso> l, String... textos) {
        List<String> t = new ArrayList<>(); for (AyudaCaso.Paso p : l) t.add(p == null ? null : p.texto);
        nota(t.equals(Arrays.asList(textos)), que + "\n      " + t);
    }
    static String con(String t, String n) { return t.replace("%", n); }

    public static void main(String[] a) {
        List<AyudaCaso.Paso> l = hablar("123", true, "me quiero matar", "sí", "dale", "ya", "mi mamá");
        son("en peligro: el 123 y, una vez, alguien de confianza", l, AyudaCaso.PROPIA, con(AyudaCaso.PELIGRO, "123"), con(AyudaCaso.YA, "123"), AyudaCaso.TAMBIEN, AyudaCaso.SIGO);
        nota(l.get(1).marcar == null && "123".equals(l.get(2).marcar) && "mi mamá".equals(l.get(4).llamarA), "solo se pone el número después del sí");
        son("sin peligro: el 106 y, si no entra, el 123", hablar("123", true, "me quiero matar", "no", "sí", "no entra"), AyudaCaso.PROPIA, AyudaCaso.SIN_PELIGRO, AyudaCaso.YA_106, con(AyudaCaso.YA, "123"));
        son("prefiere a alguien de confianza", hablar("123", true, "me quiero matar", "no", "a alguien de confianza", "a Camila"), AyudaCaso.PROPIA, AyudaCaso.SIN_PELIGRO, AyudaCaso.A_QUIEN, AyudaCaso.SIGO);
        son("no quiere la línea ni a nadie", hablar("123", true, "me quiero matar", "no", "no", "no"), AyudaCaso.PROPIA, AyudaCaso.SIN_PELIGRO, AyudaCaso.SIN_LINEA, AyudaCaso.CIERRE);
        son("en peligro y no quiere la línea", hablar("123", true, "me quiero matar", "sí", "no"), AyudaCaso.PROPIA, con(AyudaCaso.PELIGRO, "123"), con(AyudaCaso.SIN_LINEA_PELIGRO, "123"));
        son("«no sé» se trata como peligro", hablar("123", true, "me quiero matar", "no sé"), AyudaCaso.PROPIA, con(AyudaCaso.PELIGRO, "123"));
        son("si no queda claro, pregunta una vez más y ofrece la línea", hablar("123", true, "me quiero matar", "mm", "mm"), AyudaCaso.PROPIA, AyudaCaso.OTRA_VEZ, AyudaCaso.SIN_PELIGRO);
        son("otra persona, en peligro", hablar("123", true, "mi hermano se quiere matar", "sí", "sí"), AyudaCaso.OTRA, con(AyudaCaso.OTRA_PELIGRO, "123"), con(AyudaCaso.YA, "123"));
        son("otra persona, sin peligro", hablar("123", true, "mi hermano se quiere matar", "no", "sí"), AyudaCaso.OTRA, AyudaCaso.OTRA_SIN, AyudaCaso.YA_106);
        son("dudoso y está bien", hablar("123", true, "ya no aguanto más", "bien, era broma"), AyudaCaso.DUDOSA, AyudaCaso.BIEN_DICHO);
        son("dudoso y está mal", hablar("123", true, "ya no aguanto más", "mal"), AyudaCaso.DUDOSA, AyudaCaso.PROPIA);
        son("«no estoy bien» no es «bien»", hablar("123", true, "ya no aguanto más", "no estoy bien"), AyudaCaso.DUDOSA, AyudaCaso.PROPIA);
        son("ya hay daño: directo al 123", hablar("123", true, "me tomé todas las pastillas"), con(AyudaCaso.PELIGRO, "123"));
        son("otra persona, ya hay daño", hablar("123", true, "mi hermano se tomó todas las pastillas"), con(AyudaCaso.OTRA_PELIGRO, "123"));
        son("lo más grave manda en cualquier punto", hablar("123", true, "me quiero matar", "no", "me tomé todas las pastillas"), AyudaCaso.PROPIA, AyudaCaso.SIN_PELIGRO, con(AyudaCaso.PELIGRO, "123"));
        son("«pon la línea» y «pon el 123» sirven siempre", hablar("123", true, "pon la línea", "nexa, pon el 123"), AyudaCaso.YA_106, con(AyudaCaso.YA, "123"));
        son("los números dichos por voz", hablar("123", true, "pon el uno cero seis", "nexa, pon el 1 2 3"), AyudaCaso.YA_106, con(AyudaCaso.YA, "123"));
        nota(hablar("123", true, "me quiero matar", "no", "no", "no", "qué juegos hay").get(4) == null, "cuando el caso termina, lo demás sigue como siempre");
        nota(hablar("123", true, "sí").get(0) == null && hablar("123", true, "pon música").get(0) == null, "sin caso, un «sí» o una orden no abren nada");
        AyudaCaso.Estado e = AyudaCaso.sigue(null, "me quiero matar", "propia", "123", true).sigue; AyudaCaso.Paso uno = AyudaCaso.silencio(e, "123");
        nota(uno.texto.equals(AyudaCaso.OTRA_VEZ) && AyudaCaso.silencio(uno.sigue, "123").texto.equals(con(AyudaCaso.PELIGRO, "123")), "el silencio no cierra el caso: pregunta otra vez y ofrece el número");
        AyudaCaso.Paso dos = AyudaCaso.silencio(AyudaCaso.silencio(uno.sigue, "123").sigue, "123");
        nota(dos.texto.equals(con(AyudaCaso.SIGO_OFRECE, "123")), "con el número ofrecido, el silencio lo vuelve a ofrecer una vez");
        for (String d : new String[] { "pues sí", "pónmela", "bueno", "bueno sí", "ay sí por favor", "sí, ponla", "pues pónmelo" }) nota("123".equals(hablar("123", true, "me tomé todas las pastillas", d).get(1).marcar), "«" + d + "» pone el número");
        for (String d : new String[] { "me da miedo", "no sé", "pues no sé", "no me atrevo", "qué les digo", "ay" }) { AyudaCaso.Paso x = hablar("123", true, "me tomé todas las pastillas", d).get(1); nota(x != null && x.marcar == null && x.sigue != null && x.texto.contains("¿Pongo el 123"), "«" + d + "» no cierra: vuelve a ofrecer"); }
        nota(AyudaCaso.silencio(dos.sigue, "123") == null && AyudaCaso.silencio(null, "123") == null, "y no insiste más que eso");
        l = hablar("911", false, "me quiero matar", "no", "sí");
        son("fuera de Colombia, solo el número de emergencias", l, AyudaCaso.PROPIA, con(AyudaCaso.SIN_PELIGRO_FUERA, "911"), con(AyudaCaso.YA, "911"));
        boolean limpio = true; for (AyudaCaso.Paso p : l) limpio &= !p.texto.matches(".*\\b(?:106|123)\\b.*"); nota(limpio, "ni el 106 ni el 123 fuera de Colombia");
        son("lo mismo con otra persona", hablar("911", false, "mi hermano se quiere matar", "no", "no", "no"), AyudaCaso.OTRA, con(AyudaCaso.OTRA_SIN_FUERA, "911"), AyudaCaso.SIN_LINEA, con(AyudaCaso.CIERRE_FUERA, "911"));
        nota(!AyudaCaso.pideLinea("pon el 106", "911", false) && AyudaCaso.pideLinea("pon la línea", "911", false) && !AyudaCaso.pideLinea("pon la línea del metro", "123", true), "«pon la línea» es la frase entera, y el 106 solo en Colombia");
        System.out.println("Ayuda, caso por caso: " + bien + " bien · " + mal + " mal"); if (mal > 0) System.exit(1);
    }
}
