package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.List;

// Prueba de LeerPantalla.java (0.6.5, punto 45: leer la pantalla por partes). Sin Android:
//   javac -d /tmp/ordenes apps/nexa-android/android/app/src/main/java/com/lurveta/nexa/{Parecido,Mensajes,LeerPantalla}.java apps/nexa-android/pruebas/LeerPantallaPrueba.java
//   java -cp /tmp/ordenes com.lurveta.nexa.LeerPantallaPrueba
// Los textos son inventados.
public class LeerPantallaPrueba {
    static int bien = 0, mal = 0;

    static void es(String que, Object obtenido, Object esperado) {
        if (String.valueOf(obtenido).equals(String.valueOf(esperado))) bien++; else { mal++; System.out.println("  ✗ " + que + " → «" + obtenido + "» (esperado «" + esperado + "»)"); }
    }

    static Mensajes.Pieza t(String texto, int y) { return new Mensajes.Pieza("", texto, "", false, 40, y, 1000, y + 60); }
    static Mensajes.Pieza b(String texto, int y) { return new Mensajes.Pieza("", texto, "", true, 40, y, 400, y + 60); }

    public static void main(String[] a) {
        // Una página de una tienda: hora arriba, título, textos, precios, botones y la barra de abajo
        List<Mensajes.Pieza> pz = new ArrayList<>();
        pz.add(t("10:42", 10));
        pz.add(t("Tienda La Esquina", 160));
        pz.add(new Mensajes.Pieza("", "", "Más opciones", true, 980, 160, 1060, 220));
        pz.add(t("Ofertas de la semana para toda la familia, con envío gratis desde dos productos.", 300));
        pz.add(t("Arroz Diana 500 g", 500));
        pz.add(t("$ 3.200", 570));
        pz.add(t("Aceite Premier 1 litro", 700));
        pz.add(t("$ 12.900", 770));
        pz.add(t("Llegan mañana entre las 8 y las 12 si pides antes de las 6 de la tarde.", 1300));
        pz.add(t("Los precios pueden cambiar sin aviso. Lee los términos de la tienda antes de pagar.", 1500));
        pz.add(b("Agregar al carrito", 1700));
        pz.add(b("Pagar", 1800));
        pz.add(b("Inicio", 2250)); pz.add(b("Buscar", 2250)); pz.add(b("Carrito", 2250)); pz.add(b("Perfil", 2250));
        LeerPantalla.Partes p = LeerPantalla.partes(pz, 1080, 2400);
        es("título", p.titulo == null ? null : p.titulo.texto, "Tienda La Esquina");
        es("textos (sin hora, menú ni barra de abajo)", p.textos.size(), 7);
        es("botones", p.botones.size() + " " + p.botones.get(0).texto, "2 Agregar al carrito");
        es("precios", p.precios.size(), 2);
        es("mucho: no se lee de una", LeerPantalla.pocoTexto(p), false);
        es("resumen", LeerPantalla.resumen(p), "Hay un título, 7 textos, 2 precios y 2 botones. ¿Te leo el título, lo de arriba, lo de abajo, los precios o todo?");
        es("el título", LeerPantalla.leer(p, "titulo", 0, null), "[Tienda La Esquina.]");
        es("los precios con su producto", LeerPantalla.leer(p, "precio", 0, null), "[Arroz Diana 500 g: $ 3.200. Aceite Premier 1 litro: $ 12.900.]");
        es("lo de abajo", LeerPantalla.leer(p, "abajo", 0, null), "[Llegan mañana entre las 8 y las 12 si pides antes de las 6 de la tarde. Los precios pueden cambiar sin aviso. Lee los términos de la tienda antes de pagar.]");
        es("el segundo párrafo", LeerPantalla.leer(p, "parrafo", 2, null), "[Arroz Diana 500 g.]");
        es("desde donde dice", LeerPantalla.leer(p, "desde", 0, "llegan manana"), "[Llegan mañana entre las 8 y las 12 si pides antes de las 6 de la tarde. Los precios pueden cambiar sin aviso. Lee los términos de la tienda antes de pagar.]");
        es("los botones", LeerPantalla.leer(p, "botones", 0, null), "[Hay 2 botones: Agregar al carrito, Pagar.]");
        es("algo que no está", LeerPantalla.leer(p, "desde", 0, "descuento").size(), 0);
        // Poco texto: se lee de una
        List<Mensajes.Pieza> poco = new ArrayList<>();
        poco.add(t("¿Eliminar este archivo?", 900)); poco.add(b("Cancelar", 1100)); poco.add(b("Eliminar", 1100));
        LeerPantalla.Partes pp = LeerPantalla.partes(poco, 1080, 2400);
        es("poco texto", LeerPantalla.pocoTexto(pp), true);
        // Lo de una persona en un chat: lo que va después de su nombre
        List<Mensajes.Pieza> ch = new ArrayList<>();
        ch.add(t("Grupo Familia", 120)); ch.add(t("Lauris", 400)); ch.add(t("Yo llevo el pan y las gaseosas", 460)); ch.add(t("Nati", 600)); ch.add(t("Yo llevo el postre", 660));
        es("lo que dice Nati", LeerPantalla.leer(LeerPantalla.partes(ch, 1080, 2400), "de", 0, "nati"), "[Yo llevo el postre.]");
        // Trozos: un texto largo se corta entre frases
        StringBuilder largo = new StringBuilder();
        for (int i = 0; i < 30; i++) largo.append("Esta es la frase número ").append(i).append(" del texto largo. ");
        List<String> tr = LeerPantalla.juntarTrozos(java.util.Collections.singletonList(largo.toString()));
        es("trozos de un texto largo", tr.size() > 1 && tr.get(0).length() <= 451 && tr.get(0).endsWith("."), true);
        // Un título no se queda solo en el primer trozo: va con el comienzo del texto largo, y no se pierde nada
        List<String> tt = LeerPantalla.juntarTrozos(java.util.Arrays.asList("Instrucciones", largo.toString()));
        es("el título va con el primer pedazo", tt.get(0).startsWith("Instrucciones. Esta es la frase número 0") && tt.get(0).length() <= 451, true);
        es("no se pierde texto al partir", String.join(" ", tt).replaceAll("\\s+", " ").trim(), ("Instrucciones. " + largo).replaceAll("\\s+", " ").trim());
        es("cada trozo termina en frase", tt.stream().allMatch(x -> x.endsWith(".")), true);
        // Lo de abajo no empieza por un precio suelto: va con su producto, que quedó arriba de la mitad
        List<Mensajes.Pieza> mitad = new java.util.ArrayList<>();
        mitad.add(t("Tienda", 100)); mitad.add(t("Primera cosa que dice algo", 500)); mitad.add(t("Panela de la casa", 1100)); mitad.add(t("$ 4.500", 1250)); mitad.add(t("Llegan mañana", 1600));
        es("abajo con el producto del precio", LeerPantalla.leer(LeerPantalla.partes(mitad, 1080, 2400), "abajo", 0, null).get(0).startsWith("Panela de la casa. $ 4.500."), true);
        es("arriba se lleva el precio", LeerPantalla.leer(LeerPantalla.partes(mitad, 1080, 2400), "arriba", 0, null).get(0).contains("$ 4.500"), true);
        // Deletrear
        es("una letra", LeerPantalla.deletrear("B"), "Es la letra be mayúscula.");
        es("eñe", LeerPantalla.deletrear("ñ"), "Es la letra eñe.");
        es("con tilde", LeerPantalla.deletrear("á"), "Es la letra a con tilde.");
        es("un código", LeerPantalla.deletrear("X7"), "Dice «X7»: equis mayúscula, el número 7.");
        es("un signo", LeerPantalla.deletrear("@"), "Es arroba.");
        List<Mensajes.Pieza> le = new ArrayList<>();
        le.add(t("Código de la tienda", 300)); le.add(t("Q", 400));
        es("cuál es esa letra", LeerPantalla.leer(LeerPantalla.partes(le, 1080, 2400), "letra", 0, null), "[Es la letra cu mayúscula.]");
        // Lo que se contesta a «¿te leo…?»
        String[][] dichas = {
            { "el título", "titulo" }, { "lo de arriba", "arriba" }, { "lo de abajo", "abajo" }, { "todo", "todo" }, { "léeme todo", "todo" },
            { "los precios", "precio" }, { "cuánto cuesta", "precio" }, { "el segundo párrafo", "parrafo:2" }, { "el último párrafo", "ultimo" },
            { "lo que dice Nati", "de:nati" }, { "desde donde dice llegan mañana", "desde:llegan manana" }, { "cuál es esa letra", "letra" }, { "qué letra es esa", "letra" },
            { "deletréame eso", "letra" }, { "cuál es la letra de esa canción", "null" }, { "los botones", "botones" }, { "hola", "null" },
        };
        for (String[] d : dichas) {
            String[] r = LeerPantalla.parteDicha(d[0]);
            es("parte de «" + d[0] + "»", r == null ? "null" : r[0] + (!"0".equals(r[1]) ? ":" + r[1] : "") + (r[2] != null ? ":" + r[2] : ""), d[1]);
        }
        System.out.println("LeerPantalla: " + bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
