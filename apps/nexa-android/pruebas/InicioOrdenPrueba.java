package com.lurveta.nexa;

// Las órdenes de Lurveta OS como inicio del celular (OrdenInicio.java), y que sin él nada cambia. Sin Android.
public class InicioOrdenPrueba {
    static int bien = 0, mal = 0;
    static void ok(String que, boolean v) { if (v) bien++; else { mal++; System.out.println("  ✗ " + que); } }
    static void da(String f, String que) { String p = Ordenes.entender(f); ok("«" + f + "» → " + p, p != null && p.contains("\"inicio_os\"") && p.contains("\"" + que + "\"")); }
    static void no(String f) { String p = Ordenes.entender(f); ok("«" + f + "» no es del inicio → " + p, p == null || !p.contains("inicio_os")); }
    public static void main(String[] a) {
        String[] volver = { "vuelve a mi inicio", "nexa, vuelve a mi inicio", "regresa a mi inicio", "devuélveme mi inicio", "vuelve al inicio de siempre", "vuelve a mi inicio de siempre", "quiero mi inicio de antes", "pon el inicio de antes",
            "ponme el inicio normal", "déjame el inicio como estaba antes", "regrésame a la pantalla de inicio de antes", "pon el launcher de siempre", "quita Lurveta OS", "quítame lurveta o ese", "quita urbeta os", "sácame de Lurveta OS", "desactiva Lurveta OS",
            "ya no quiero Lurveta OS", "no quiero más Lurveta OS", "no quiero usar lurveta os", "sal de Lurveta OS", "salir de lurveta os", "quita este inicio", "cambia este inicio", "quita ese launcher", "deja de usar Lurveta OS", "vuelve a mi launcher",
            "mejor vuelve a mi inicio", "no me gustó, quita Lurveta OS", "vuelve a mi inicio por favor", "pon el inicio del celular", "vuelve al inicio que tenía antes", "devuélveme la pantalla de inicio de siempre", "apaga Lurveta OS" };
        String[] poner = { "pon Lurveta OS", "pon Lurveta OS de inicio", "ponme lurveta os como inicio", "usa Lurveta OS", "activa Lurveta OS", "quiero Lurveta OS", "quiero probar Lurveta OS", "abre Lurveta OS", "abre urbeta os", "abre lurveta o ese", "muéstrame Lurveta OS",
            "quiero usar Lurveta OS como mi inicio", "cambia a Lurveta OS", "pásame a Lurveta OS", "vuelve a poner Lurveta OS", "pon el inicio de Nexa", "pon el inicio de Lurveta", "cambia el inicio a Lurveta OS", "vamos a Lurveta OS", "prueba Lurveta OS", "deja Lurveta OS de inicio",
            "activa el inicio de lurveta", "quiero el inicio de Nexa", "usa lurveta os en el celular", "pon lurveta os por favor", "nexa pon lurveta os", "ponle lurveta os de launcher", "prende lurveta os", "entra a lurveta os", "quiero ver lurveta os", "Lurveta os", "Lurveta OS", "nexa, lurveta os", "inicia Lurveta OS", "ejecuta lurveta os", "lanza lurveta os", "ve a Lurveta OS", "llévame a lurveta os", "ábreme la app de Lurveta OS", "métete a urbeta os", "arranca lurveta o ese", "quiero abrir Lurveta OS", "ábrame lurveta os por favor" };
        String[][] otras = { { "muéstrame todas mis apps", "todas" }, { "abre todas las aplicaciones", "todas" }, { "abre la lista de apps", "todas" }, { "abre el cajón de aplicaciones", "todas" }, { "muéstrame mis apps", "todas" }, { "muéstrame mi día", "hoy" }, { "abre lo de hoy", "hoy" },
            { "cambia cómo se ve mi inicio", "ajustes" }, { "abre los ajustes del inicio", "ajustes" }, { "abre Lurveta OS", "inicio" }, { "ve a lurveta os", "inicio" }, { "Lurveta os", "inicio" }, { "inicia lurveta os", "inicio" }, { "ejecuta Lurveta OS", "inicio" }, { "lanza lurveta os", "inicio" }, { "pon Lurveta OS", "inicio" }, { "activa lurveta os", "inicio" }, { "quiero lurveta os", "inicio" }, { "ábreme la app de lurveta os", "inicio" }, { "lléveme a lurveta os", "inicio" } };
        // Lo de siempre no cambia, con el inicio puesto o sin él
        String[] iguales = { "vuelve al inicio", "ve al inicio", "inicio", "abre Lurveta", "abre WhatsApp", "abre ajustes", "vuelve", "qué tengo hoy", "qué me falta hoy", "pon música", "cierra las apps", "quita el volumen", "dile a mamá que vuelva a mi inicio", "cuántas vistas tiene mi último proyecto en Lurveta",
            "abre el inicio de sesión de Lurveta", "vuelve a llamar", "quita la alarma", "pon la alarma de siempre", "pon el volumen normal", "muéstrame los mensajes", "pon la letra de antes" };

        OrdenInicio.hay = false; OrdenInicio.puesto = false; String[] eran = new String[iguales.length]; for (int i = 0; i < iguales.length; i++) eran[i] = String.valueOf(Ordenes.entender(iguales[i]));
        for (String f : volver) no(f); for (String f : poner) no(f);
        OrdenInicio.hay = true; for (String f : poner) da(f, "poner"); for (String f : volver) no(f);
        for (int i = 0; i < iguales.length; i++) ok("sin ponerlo, «" + iguales[i] + "» sigue igual", eran[i].equals(String.valueOf(Ordenes.entender(iguales[i]))));
        for (String n : new String[] { "Lurveta os", "Lurveta OS", "lurveta o.s.", "urbeta o ese", "el Lurveta OS", "la app de Lurveta OS" }) ok("la app «" + n + "» es Lurveta OS", OrdenInicio.nombre(n));
        for (String n : new String[] { "Lurveta", "lurveta.com", "Spotify", "os", "Lurveta Academy", "" }) ok("«" + n + "» no es Lurveta OS", !OrdenInicio.nombre(n));
        OrdenInicio.puesto = true; for (String f : volver) da(f, "volver"); for (String[] z : otras) da(z[0], z[1]);
        for (int i = 0; i < iguales.length; i++) ok("con él puesto, «" + iguales[i] + "» sigue igual → " + Ordenes.entender(iguales[i]), eran[i].equals(String.valueOf(Ordenes.entender(iguales[i]))));
        // «Cámara con la mano»: la realidad aumentada de prueba. Con el inicio puesto o sin él; y sin el módulo, nada
        String[] mano = { "abre la cámara con la mano", "abre la realidad aumentada", "pon la realidad aumentada", "activa el modo realidad aumentada", "quiero probar la realidad aumentada", "prueba la realidad aumentada", "nexa muéstrame la realidad aumentada con la cámara", "ábreme la cámara de la mano",
            "prende la cámara con los dedos", "quiero controlar el celular con la mano en el aire", "manejar las ventanas con la mano en el aire", "muéstrame las ventanas en el cuarto", "pon ventanas flotando en el aire", "abre las ventanas sobre la cámara", "realidad aumentada", "vamos a la realidad aumentada", "abre realidad mixta",
            "inicia la realidad aumentada en mi cuarto", "modo realidad aumentada", "quiero usar la cámara con las manos", "actívame la realidad aumentada", "a ver la realidad aumentada", "hágame el favor y me abre la realidad aumentada", "ábrame la cámara con la mano", "¿me puede abrir la realidad aumentada?",
            "pon la cámara con la mano por favor", "usa la realidad aumentada", "quiero ver la realidad aumentada", "nexa abre la realidad aumentada ya", "tócalo en el aire" };
        String[] noMano = { "abre la cámara", "toma una foto con la cámara", "qué es la realidad aumentada", "dale la mano", "me duele la mano", "busca realidad aumentada en YouTube", "abre las ventanas", "pon música en el cuarto", "dile a Nati que abra la realidad aumentada" };
        for (int k = 0; k < 2; k++) { OrdenInicio.puesto = k == 1; OrdenInicio.hayMano = false; String[] e = new String[noMano.length]; for (int i = 0; i < e.length; i++) e[i] = String.valueOf(Ordenes.entender(noMano[i])); for (String f : mano) no(f); OrdenInicio.hayMano = true; for (String n : new String[] { "realidad aumentada", "la realidad aumentada", "Cámara con la mano", "la cámara de la mano" }) ok("«" + n + "» es la cámara con la mano", OrdenInicio.nombreMano(n)); for (String n : new String[] { "cámara", "Mano a mano", "Realidad" }) ok("«" + n + "» no lo es", !OrdenInicio.nombreMano(n)); for (String f : mano) if (!f.equals("tócalo en el aire")) da(f, "mano"); for (int i = 0; i < e.length; i++) ok("«" + noMano[i] + "» no abre la cámara con la mano", e[i].equals(String.valueOf(Ordenes.entender(noMano[i])))); }
        System.out.println("INICIO DE LURVETA OS: " + bien + " bien · " + mal + " mal"); if (mal > 0) System.exit(1);
    }
}
