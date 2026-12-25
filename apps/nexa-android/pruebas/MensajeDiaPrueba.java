package com.lurveta.nexa;

/** 0.6.8: el mensaje del día. Una vez al día, de mañana, sin repetir hasta agotar la lista, y bien dicho en voz alta. */
public class MensajeDiaPrueba {
    static int bien = 0, mal = 0;
    static void es(String que, Object obtenido, Object esperado) {
        if (String.valueOf(esperado).equals(String.valueOf(obtenido))) { bien++; return; }
        mal++;
        System.out.println("  ✗ " + que + "\n      esperado: " + esperado + "\n      obtenido: " + obtenido);
    }

    public static void main(String[] a) {
        int n = MensajeDia.total();
        es("hay frases para unos cuatro meses (al menos 110)", n >= 110, true);
        int autores = 0, ninguna = 0;
        java.util.Set<String> vistas = new java.util.HashSet<>();
        for (int i = 0; i < n; i++) {
            if (!MensajeDia.deNexa(i)) autores++;
            String f = MensajeDia.frase(i);
            if (f.isEmpty() || !f.matches("(?s).*[.!?»]$") || f.length() > 120) { ninguna++; System.out.println("    frase rara: " + i + " " + f); }
            if (!vistas.add(Parecido.llano(f))) { ninguna++; System.out.println("    repetida: " + f); }
            if (f.matches(".*(?:https?:|www\\.|@|\\d{3,}).*")) { ninguna++; System.out.println("    con enlace o cifra: " + f); }
        }
        es("ninguna frase vacía, larga, sin punto final o repetida", ninguna, 0);
        es("la mayoría son de pensadores (más filosofía)", autores * 2 > n, true);

        es("primer desbloqueo del día a las 7: toca", MensajeDia.toca("2026-12-24", "2026-12-25", 7), true);
        es("ya salió hoy: no", MensajeDia.toca("2026-12-25", "2026-12-25", 9), false);
        es("de madrugada (3 a. m.): todavía no", MensajeDia.toca("2026-12-24", "2026-12-25", 3), false);
        es("por la tarde (2 p. m.): ya no", MensajeDia.toca("2026-12-24", "2026-12-25", 14), false);
        es("primera vez de todas, a las 4: toca", MensajeDia.toca("", "2026-12-25", 4), true);

        // Sin repetir hasta agotar
        String usadas = "";
        java.util.Set<Integer> salieron = new java.util.HashSet<>();
        boolean repetida = false;
        int ultima = -1;
        for (int d = 0; d < n; d++) {
            String[] nuevas = new String[1];
            int k = MensajeDia.siguiente(usadas, 1000 + d, nuevas);
            if (!salieron.add(k)) repetida = true;
            usadas = nuevas[0];
            ultima = k;
        }
        es("una vuelta entera sin repetir ninguna", repetida || salieron.size() != n, false);
        String[] nuevas = new String[1];
        int otra = MensajeDia.siguiente(usadas, 7, nuevas);
        es("al agotarse empieza otra vuelta", nuevas[0], String.valueOf(otra));
        es("y no repite justo la última de la vuelta anterior", otra != ultima, true);
        es("un resto viejo en la lista no rompe nada", MensajeDia.siguiente("3,x,,999,-2", 1, new String[1]) >= 0, true);

        int seneca = -1, nexa = -1, dhamma = -1;
        for (int i = 0; i < n; i++) {
            if (seneca < 0 && MensajeDia.autor(i).startsWith("Séneca")) seneca = i;
            if (nexa < 0 && MensajeDia.deNexa(i)) nexa = i;
            if (dhamma < 0 && MensajeDia.autor(i).equals("Dhammapada")) dhamma = i;
        }
        es("en voz alta nombra al autor", MensajeDia.dicho(seneca).startsWith("Tu mensaje de hoy, de Séneca: "), true);
        es("las de Nexa, sin autor", MensajeDia.dicho(nexa).startsWith("Tu mensaje de hoy: "), true);
        es("el Dhammapada se nombra bien", MensajeDia.dicho(dhamma).startsWith("Tu mensaje de hoy, del Dhammapada: "), true);
        es("el banner pone autor y obra", MensajeDia.autor(seneca), "Séneca, Sobre la brevedad de la vida");
        es("TalkBack lo lee entero y sabe cerrarlo", MensajeDia.paraLector(seneca).endsWith("Toca para cerrar."), true);

        String[] si = { "nexa cual es el mensaje de hoy", "cual es el mensaje del dia", "dime la frase de hoy", "repiteme el mensaje de hoy", "nexa lee el mensaje del dia otra vez", "el mensaje de hoy" };
        for (String s : si) es("«" + s + "» pide el mensaje", MensajeDia.pide(Parecido.llano(s)), true);
        String[] no = { "mandale un mensaje a nati", "lee mis mensajes", "cual es el ultimo mensaje", "dime la hora", "lee el mensaje de nati" };
        for (String s : no) es("«" + s + "» no es el mensaje del día", MensajeDia.pide(Parecido.llano(s)), false);
        es("«¿cuál es el mensaje de hoy?» lo entiende Nexa", Ordenes.entender("¿cuál es el mensaje de hoy?"), "[{\"tipo\":\"mensajedia\"}]");
        es("«lee mis mensajes» sigue siendo leer mensajes", String.valueOf(Ordenes.entender("lee mis mensajes")).contains("mensajedia"), false);

        System.out.println("MensajeDia: " + bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
