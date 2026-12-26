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
            { "AB 12345678\n50 MIL PESOS", 50000 }, { "19 DE AGOSTO DE 2015\n50\nMIL PESOS", 50000 }, { "AB 12345678\nMIL PESOS", 0 }, { "2 DE AGOSTO DE 2016\nMIL PESOS", 0 },
            // Su reporte del 23 dic: el de 2 mil salió «mil pesos» porque el lector no vio el «DOS». «MIL PESOS» sin número delante no basta
            { "BANCO DE LA REPUBLICA\nCOLOMBIA\nMIL PESOS", 0 }, { "MIL PESOS", 0 }, { "MIL PESOS\n1.000", 1000 }, { "1000\nMIL PESOS", 1000 }, { "MIL PESOS\n2000", 0 }, { "MIL PESOS\nAB 10001234", 0 },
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
        String sinDos = "BANCO DE LA REPUBLICA\nCOLOMBIA\nMIL PESOS";
        es("el de 2 mil sin el «DOS» no sale de mil (su reporte)", Billetes.respuesta(sinDos, sinDos, false), null);
        // Lo que dice el servidor al mirar una foto: un valor de dinero nunca se adivina (su reporte del 23 dic)
        es("servidor: 50 mil", Billetes.delServidor("Es un billete de 50 mil pesos"), "Según la imagen, parece un billete de 50 mil pesos. No puedo saber si es auténtico.");
        es("servidor: 2.000", Billetes.delServidor("Parece de 2.000 pesos colombianos."), "Según la imagen, parece un billete de 2 mil pesos. No puedo saber si es auténtico.");
        es("servidor: pesos mexicanos no", Billetes.delServidor("Es un billete de 2 pesos mexicanos"), "No se distingue bien el valor del billete. Prueba con más luz, sobre una mesa, y pídemelo otra vez.");
        es("servidor: 50 centavos no", Billetes.delServidor("Parece una moneda de 50 centavos"), "No se distingue bien el valor del billete. Prueba con más luz, sobre una mesa, y pídemelo otra vez.");
        es("servidor: 3 mil no existe", Billetes.delServidor("Es de 3 mil pesos"), "No se distingue bien el valor del billete. Prueba con más luz, sobre una mesa, y pídemelo otra vez.");
        es("servidor: no se distingue", Billetes.delServidor("No se distingue el valor."), "No se distingue bien el valor del billete. Prueba con más luz, sobre una mesa, y pídemelo otra vez.");
        es("describir: quita las monedas", Billetes.sinValores("Hay unas monedas sobre una mesa de madera. Una parece de 50 centavos con un águila. Al fondo hay un vaso."), "Hay unas monedas sobre una mesa de madera. Al fondo hay un vaso. Veo dinero, pero no te digo de cuánto mirándolo así. Si es un billete, dime «¿qué billete tengo?» y lo leo.");
        es("describir: billete de mil", Billetes.sinValores("Se ve un billete de 1.000 pesos."), "Veo dinero, pero no te digo de cuánto mirándolo así. Si es un billete, dime «¿qué billete tengo?» y lo leo.");
        es("describir: sin dinero no cambia", Billetes.sinValores("Estás en el chat de Mamita. Hay tres mensajes."), "Estás en el chat de Mamita. Hay tres mensajes.");
        es("describir: una hora no es dinero", Billetes.sinValores("Son las 5 de la tarde y la batería está al 40 por ciento."), "Son las 5 de la tarde y la batería está al 40 por ciento.");
        // Lo que leyó el lector de verdad (ML Kit en el Android de prueba) en las fotos del billete de 2 mil, serie tapada (23 dic)
        String frenteReal = "BI\nile.\nGERENTE GENERAL\nGERENTE EJECUTIVA\nMIL\nPESOS\nBANCO DE LA REPÚBLICA\nCOLOMBIA\nLACAOSo\nDEBO\nRA ARANGO\nANGO PERE2";
        String reversoReal = "2\nMIL\nPESOS\nCANO CRISTMACARENA\nSERRANLA DE\nBBC\nGNoSTARDO trca\noaoa PEz\nLCARDENAL\"\nDBEANO DE LA REPÓQLCA\nDOSSos";
        es("real 2 mil, frente: sin el número no adivina", Billetes.valor(frenteReal), 0);
        es("real 2 mil, frente: pide darle la vuelta", Billetes.guia(frenteReal, false, 1), "Veo «mil pesos», pero no el número que va delante. Dale la vuelta al billete, o muévelo un poco para que se vea el número grande.");
        es("real 2 mil, reverso: 2 mil", Billetes.valor(reversoReal), 2000);
        es("real 2 mil, reverso sin el «2»: nada", Billetes.valor(reversoReal.replaceFirst("^2\\n", "")), 0);
        es("y pide ver el número", Billetes.guia(sinDos, false, 1), "Veo «mil pesos», pero no el número que va delante. Dale la vuelta al billete, o muévelo un poco para que se vea el número grande.");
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
