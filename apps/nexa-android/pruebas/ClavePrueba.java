package com.lurveta.nexa;

import java.util.Arrays;

// La palabra que despierta a Nexa, tal como la puede escribir el reconocedor. Corre sin Android:
//   javac -d /tmp/o …/Ordenes.java …/Parecido.java …/Clave.java pruebas/ClavePrueba.java && java -cp /tmp/o com.lurveta.nexa.ClavePrueba
public class ClavePrueba {
    static int bien, mal;
    static void ok(String que, boolean si) { if (si) bien++; else { mal++; System.out.println("MAL: " + que); } }
    static void oye(String que, String orden, boolean parecida, String... versiones) {
        Clave.Oida o = Clave.entender(Arrays.asList(versiones));
        ok(que, orden == null ? o == null : o != null && orden.equals(o.orden) && parecida == o.parecida);
        if (orden != null && o != null && (!orden.equals(o.orden) || parecida != o.parecida)) System.out.println("   salió «" + o.orden + "» parecida=" + o.parecida);
    }

    public static void main(String[] a) {
        // Exacta: como hasta la 0.5, en cualquier parte de la frase
        oye("nexa sola", "", false, "nexa");
        oye("nexa con orden", "abre Spotify", false, "Nexa abre Spotify");
        oye("oye nexa", "qué hora es", false, "oye nexa, qué hora es");
        oye("nexa en medio", "sube el volumen", false, "bueno nexa sube el volumen");
        // Los saludos que él dice (23 dic, punto 43): «nexa», «hola nexa», «oye nexa», «hey nexa», con y sin la orden pegada
        oye("hola nexa sola", "", false, "hola nexa");
        oye("oye nexa sola", "", false, "oye nexa");
        oye("hey nexa sola", "", false, "hey nexa");
        oye("ey nexa sola", "", false, "ey nexa");
        oye("hola nexa con orden", "abre TikTok", false, "hola nexa abre TikTok");
        oye("hey nexa con orden", "pon música", false, "hey Nexa pon música");
        oye("oiga nexa con orden", "llama a mamita", false, "oiga nexa llama a mamita");
        oye("buenos días nexa con orden", "qué hora es", false, "buenos días nexa qué hora es");
        oye("next a", "pon música", false, "next a pon música");
        oye("neksa", "llama a mamita", false, "neksa llama a mamita");
        // Todas las versiones del reconocedor, no solo la primera
        oye("la exacta está en la segunda versión", "qué hora es", false, "alexa qué hora es", "nexa qué hora es");
        oye("la exacta está en la tercera versión", "", false, "anexa", "next", "nexa");
        oye("gana la exacta aunque haya una parecida antes", "abre el reloj", false, "nexo abre el reloj", "nexa abre el reloj");
        // Parecida: solo al empezar la frase (o tras un saludo)
        oye("next al empezar", "abre TikTok", true, "next abre TikTok");
        oye("nexo al empezar", "qué hora es", true, "nexo qué hora es");
        oye("anexa al empezar", "", true, "anexa");
        oye("alexa al empezar", "pon música", true, "Alexa pon música");
        oye("oye nexo", "baja el brillo", true, "oye nexo baja el brillo");
        oye("hey next", "", true, "hey next");
        oye("neck sa", "prende la linterna", true, "neck sa prende la linterna");
        oye("en inglés: next ah", "what time is it", true, "next ah what time is it");
        // Lo que NO despierta: la parecida en medio de una frase, y palabras corrientes
        oye("nexo en medio no despierta", null, false, "hay un nexo entre las dos cosas");
        oye("next en medio no despierta", null, false, "pon la next canción");
        oye("alexa en medio no despierta", null, false, "dile a alexa que venga");
        oye("nena no despierta", null, false, "nena ven acá");
        oye("neta no despierta", null, false, "neta que sí");
        oye("mesa no despierta", null, false, "mesa para dos");
        oye("anexar no despierta", null, false, "anexar el documento");
        oye("frase corriente", null, false, "vamos a almorzar ya", "vamos a almorzar ya");
        oye("nada oído", null, false);
        oye("versiones vacías", null, false, "", null);
        // Lo más parecido que se entendió, para saber cómo escribe «nexa» un teléfono (solo esa palabra)
        ok("casi: mexa", "mexa".equals(Clave.casi(Arrays.asList("oye mexa que hora es"))));
        ok("casi: nada parecido", "".equals(Clave.casi(Arrays.asList("vamos a almorzar ya"))));
        ok("casi: la mejor de varias versiones", "nexo".equals(Clave.casi(Arrays.asList("el sexto día", "el nexo día"))));
        ok("casi: nunca la frase entera", !Clave.casi(Arrays.asList("dile a mamita que la quiero mucho nexia")).contains(" "));
        // El atajo de siempre sigue igual
        ok("exacta devuelve null sin la palabra", Clave.exacta("abre Spotify") == null);
        ok("parecida no vale para la palabra exacta en medio", Clave.parecida("bueno nexa sube el volumen") == null);
        // 0.6.11: llamarla no es nombrarla en una charla
        oye("nombrarla en una charla no la despierta", null, false, "ayer nexa me apagó la tele");
        oye("«le dije a nexa que…» tampoco", null, false, "le dije a nexa que pusiera música");
        oye("«mi hermana dice que nexa es muy chismosa» tampoco", null, false, "mi hermana dice que nexa es muy chismosa");
        oye("«bueno nexa, sube el volumen» sí", "sube el volumen", false, "bueno nexa, sube el volumen");
        oye("«ay oye nexa, qué hora es» sí", "qué hora es", false, "ay oye nexa, qué hora es");
        oye("«nexa» sola sí", "", false, "nexa");
        oye("«¿qué hora es, nexa?» sí, con cuidado (solo una orden clara)", "que hora es", true, "¿qué hora es, nexa?");
        oye("«pon música nexa» sí, con cuidado", "pon musica", true, "pon música nexa");
        oye("una frase larga que acaba en nexa no", null, false, "y eso fue lo que me dijo el señor de la tienda ayer con nexa");
        oye("«nitza» al empezar sigue valiendo, con cuidado", "pon música", true, "nitza pon música");
        System.out.println(bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
