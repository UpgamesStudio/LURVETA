package com.lurveta.nexa;

// Prueba de Billetes.java (de cuánto es un billete, por el texto leído en su foto). Sin Android:
//   javac -d /tmp/ordenes apps/nexa-android/android/app/src/main/java/com/lurveta/nexa/{Parecido,Billetes}.java apps/nexa-android/pruebas/BilletesPrueba.java
//   java -cp /tmp/ordenes com.lurveta.nexa.BilletesPrueba
// Los textos imitan lo que entrega un lector de texto: líneas partidas, mayúsculas, números de serie y errores.
// OJO: esto prueba la regla, no la cámara. Que acierte con billetes de verdad solo se sabe con fotos reales.
public class BilletesPrueba {
    static int bien = 0, mal = 0;

    static void es(String que, Object obtenido, Object esperado) {
        if (String.valueOf(obtenido).equals(String.valueOf(esperado))) bien++; else { mal++; System.out.println("  ✗ " + que + " → «" + obtenido + "» (esperado «" + esperado + "»)"); }
    }

    public static void main(String[] a) {
        // ── El valor, como lo trae cada cara ──
        Object[][] casos = {
            { "BANCO DE LA REPÚBLICA\nCOLOMBIA\nCINCUENTA\nMIL\nPESOS\n50", 50000 },
            { "50 MIL\nPESOS\nBANCO DE LA REPUBLICA", 50000 },
            { "50\nMIL PESOS\nAB 12345678\n19 DE AGOSTO DE 2015", 50000 },
            { "CIEN MIL PESOS\n100\nMIL\nBANCO DE LA REPÚBLICA COLOMBIA", 100000 },
            { "100 MIL PESOS", 100000 },
            { "VEINTE MIL PESOS 20 MIL", 20000 },
            { "20 MIL PESOS\nALFONSO LÓPEZ MICHELSEN", 20000 },
            { "DIEZ MIL PESOS\n10 MIL", 10000 },
            { "10\nMIL\nPESOS", 10000 },
            { "CINCO MIL PESOS\n5 MIL\nJOSÉ ASUNCIÓN SILVA", 5000 },
            { "DOS MIL PESOS\n2 MIL\nDÉBORA ARANGO", 2000 },
            { "2 MIL PESOS", 2000 },
            { "MIL PESOS\nBANCO DE LA REPÚBLICA\n1000", 1000 },
            { "UN MIL PESOS", 1000 },
            { "50.000 PESOS", 50000 }, { "20 000 pesos", 20000 }, { "5000 PESOS", 5000 },
            // errores típicos del lector
            { "5O MIL PESOS", 50000 }, { "1O MIL", 10000 }, { "50 M1L PESOS", 50000 }, { "cincuenta  mil   pesos", 50000 },
            // nada claro: no adivina
            { "", 0 }, { "BANCO DE LA REPÚBLICA COLOMBIA", 0 }, { "50", 0 }, { "AB 50123456", 0 }, { "2015", 0 }, { "MIL", 0 }, { "50 PESOS", 0 },
            { "150 MIL", 0 }, { "2.50 MIL", 0 }, { "Total: 350 mil", 0 }, { "12 50 MIL PESOS", 0 }, { "AB 1234 5 MIL", 0 },
            // la serie o la fecha en la línea de arriba no estorban
            { "AB 12345678\n50 MIL PESOS", 50000 }, { "19 DE AGOSTO DE 2015\n50\nMIL PESOS", 50000 }, { "AB 12345678\nMIL PESOS", 1000 }, { "2 DE AGOSTO DE 2016\nMIL PESOS", 1000 },
            // dos valores en la misma foto: no dice ninguno
            { "50 MIL PESOS\n20 MIL PESOS", -1 }, { "CINCUENTA MIL PESOS\n2 MIL", -1 }, { "DIEZ MIL PESOS 100 MIL PESOS", -1 },
        };
        for (Object[] c : casos) es("valor(" + String.valueOf(c[0]).replace('\n', '/') + ")", Billetes.valor((String) c[0]), c[1]);
        es("valor(null)", Billetes.valor(null), 0);

        // ── ¿Parece un billete? ──
        es("con Banco de la República", Billetes.pareceBillete("BANCO DE LA\nREPÚBLICA"), true);
        es("un recibo", Billetes.pareceBillete("Supermercado La 14\nTotal 50 mil pesos"), false);

        // ── Lo que dice: solo con dos tomas que coinciden ──
        String cara = "BANCO DE LA REPÚBLICA\nCOLOMBIA\n50 MIL PESOS";
        es("dos tomas iguales", Billetes.respuesta(cara, "CINCUENTA MIL PESOS", false), "Parece un billete de 50 mil pesos.");
        es("primera vez aclara", Billetes.respuesta(cara, cara, true), "Parece un billete de 50 mil pesos. Leo lo que dice el billete; no puedo saber si es auténtico.");
        es("tomas distintas", Billetes.respuesta(cara, "20 MIL PESOS", false), null);
        es("una toma sin valor", Billetes.respuesta(cara, "COLOMBIA", false), null);
        es("una toma con dos valores", Billetes.respuesta(cara, "50 MIL PESOS 2 MIL PESOS", false), null);
        es("nunca dice auténtico como afirmación", String.valueOf(Billetes.respuesta(cara, cara, true)).contains("es auténtico.") && !String.valueOf(Billetes.respuesta(cara, cara, true)).contains("no puedo saber si es auténtico"), false);
        es("un recibo con ese valor", Billetes.respuesta("Total 50 mil pesos", "Total 50 mil pesos", false), "Leo «50 mil pesos», pero no alcanzo a ver que sea un billete. Si lo es, parece de 50 mil pesos.");

        // ── La guía cuando no se pudo ──
        es("oscuro", Billetes.guia("", true, 1), "Está oscuro. Prendo la luz; déjalo quieto.");
        es("nada, primer intento", Billetes.guia("", false, 1), "No alcanzo a leerlo. Acércalo a un palmo de la cámara y déjalo quieto.");
        es("nada, segundo intento", Billetes.guia("AB", false, 2), "Sigo sin leerlo. Voltéalo por el otro lado.");
        es("algo sin valor", Billetes.guia("BANCO DE LA REPÚBLICA", false, 1), "Leo algo, pero no el valor. Aléjalo un poco, que se vea completo.");
        es("dos billetes", Billetes.guia("50 MIL PESOS 20 MIL PESOS", false, 1), "Veo más de un valor. Deja un solo billete frente a la cámara.");
        for (int v : Billetes.VALORES) es("dicho(" + v + ")", Billetes.dicho(v).endsWith("mil pesos"), true);

        System.out.println("Billetes: " + bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
