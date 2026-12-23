package com.lurveta.nexa;

// Prueba de las órdenes directas (Ordenes.java). Sin Android:
//   javac -d /tmp/ordenes apps/nexa-android/android/app/src/main/java/com/lurveta/nexa/Ordenes.java apps/nexa-android/pruebas/OrdenesPrueba.java
//   java -cp /tmp/ordenes com.lurveta.nexa.OrdenesPrueba
public class OrdenesPrueba {
    static int bien = 0, mal = 0;

    static void es(String texto, String esperado) {
        String r = Ordenes.entender(texto);
        boolean ok = esperado == null ? r == null : esperado.equals(r);
        if (ok) bien++; else { mal++; System.out.println("  ✗ " + texto + "\n      esperado: " + esperado + "\n      obtenido: " + r); }
    }

    public static void main(String[] a) {
        es("abre WhatsApp", "[{\"tipo\":\"abrir_app\",\"app\":\"WhatsApp\"}]");
        es("Abre WhatsApp, toca Buscar, escribe mamá y envía", "[{\"tipo\":\"abrir_app\",\"app\":\"WhatsApp\"},{\"tipo\":\"tocar\",\"texto\":\"Buscar\"},{\"tipo\":\"escribir\",\"texto\":\"mamá\"},{\"tipo\":\"enviar\"}]");
        es("toca el botón «Enviar»", "[{\"tipo\":\"tocar\",\"texto\":\"Enviar\"}]");
        es("escribe pan y leche", "[{\"tipo\":\"escribir\",\"texto\":\"pan y leche\"}]");
        es("ve al inicio", "[{\"tipo\":\"inicio\"}]");
        es("atrás", "[{\"tipo\":\"atras\"}]");
        es("abre las notificaciones", "[{\"tipo\":\"notificaciones\"}]");
        es("espera 3 segundos, luego sube", "[{\"tipo\":\"esperar\",\"ms\":3000},{\"tipo\":\"deslizar\",\"direccion\":\"arriba\"}]");
        es("desliza hacia la derecha", "[{\"tipo\":\"deslizar\",\"direccion\":\"derecha\"}]");
        es("bloquea el celular", "[{\"tipo\":\"bloquear\"}]");
        es("toma una captura de pantalla", "[{\"tipo\":\"captura\"}]");
        es("bájale volumen", "[{\"tipo\":\"volumen\",\"direccion\":\"bajar\"}]");
        es("pausa", "[{\"tipo\":\"media\",\"tecla\":\"pausa\"}]");
        es("siguiente canción", "[{\"tipo\":\"media\",\"tecla\":\"siguiente\"}]");
        es("pon música en Spotify", "[{\"tipo\":\"musica\",\"app\":\"spotify\"}]");
        es("pon musica", "[{\"tipo\":\"musica\"}]");
        es("abre Spotify y pon música", "[{\"tipo\":\"abrir_app\",\"app\":\"Spotify\"},{\"tipo\":\"musica\",\"app\":\"Spotify\"}]");
        es("Pon Soda Stereo en Spotify", "[{\"tipo\":\"musica\",\"texto\":\"Soda Stereo\",\"app\":\"spotify\"}]");
        es("reproduce la canción La Flaca de Jarabe de Palo en YouTube Music", "[{\"tipo\":\"musica\",\"texto\":\"La Flaca de Jarabe de Palo\",\"app\":\"youtube music\"}]");
        es("enviale un mensaje a mi mamá por WhatsApp business", "[{\"tipo\":\"whatsapp\",\"contacto\":\"mamá\",\"app\":\"whatsapp business\"}]");
        es("Envíale un mensaje a mi mamá por WhatsApp que diga ya voy para la casa, abre la puerta", "[{\"tipo\":\"whatsapp\",\"contacto\":\"mamá\",\"app\":\"whatsapp\",\"texto\":\"ya voy para la casa, abre la puerta\"}]");
        es("dile a Juan Pérez por WhatsApp que llego tarde", "[{\"tipo\":\"whatsapp\",\"contacto\":\"Juan Pérez\",\"app\":\"whatsapp\",\"texto\":\"llego tarde\"}]");
        es("manda un whatsapp a Laura: nos vemos a las 8", "[{\"tipo\":\"whatsapp\",\"contacto\":\"Laura\",\"app\":\"whatsapp\",\"texto\":\"nos vemos a las 8\"}]");
        es("busca recetas de arepas en Google", "[{\"tipo\":\"buscar\",\"texto\":\"recetas de arepas\",\"donde\":\"google\"}]");
        es("busca cómo cambiar una llanta", "[{\"tipo\":\"buscar\",\"texto\":\"cómo cambiar una llanta\"}]");
        es("busca tutoriales de Unity en YouTube", "[{\"tipo\":\"buscar\",\"texto\":\"tutoriales de Unity\",\"donde\":\"youtube\"}]");
        es("pon una alarma a las 7", null);
        es("¿qué hay nuevo en Lurveta?", null);
        es("organiza mis fotos de ayer en un álbum", null);
        if (!Ordenes.esPregunta("¿qué hay nuevo en Lurveta?") || !Ordenes.esPregunta("cómo van mis publicaciones") || Ordenes.esPregunta("organiza mis fotos de ayer")) { mal++; System.out.println("  ✗ esPregunta"); } else bien++;
        System.out.println(bien + " bien · " + mal + " mal");
        System.exit(mal == 0 ? 0 : 1);
    }
}
