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
        es("pon una alarma a las 7", "[{\"tipo\":\"alarma\",\"hora\":\"7\",\"minuto\":\"0\"}]");
        es("Despiértame a las 6 y media de la mañana", "[{\"tipo\":\"alarma\",\"hora\":\"6\",\"minuto\":\"30\"}]");
        es("pon una alarma para las 6:30 pm", "[{\"tipo\":\"alarma\",\"hora\":\"18\",\"minuto\":\"30\"}]");
        es("pon un temporizador de 10 minutos", "[{\"tipo\":\"temporizador\",\"segundos\":\"600\"}]");
        es("llama a mamá", "[{\"tipo\":\"llamar\",\"contacto\":\"mamá\"}]");
        es("Llama a mi mamita", "[{\"tipo\":\"llamar\",\"contacto\":\"mamita\"}]");
        es("llama al 3001234567", "[{\"tipo\":\"llamar\",\"contacto\":\"3001234567\"}]");
        es("llama a Laura Gómez por WhatsApp", "[{\"tipo\":\"llamar\",\"contacto\":\"Laura Gómez\",\"app\":\"whatsapp\"}]");
        es("cuelga", "[{\"tipo\":\"colgar\"}]");
        es("sube el brillo", "[{\"tipo\":\"brillo\",\"direccion\":\"subir\"}]");
        es("bájale al brillo", "[{\"tipo\":\"brillo\",\"direccion\":\"bajar\"}]");
        es("pon el brillo al 80 por ciento", "[{\"tipo\":\"brillo\",\"nivel\":\"80\"}]");
        es("brillo al máximo", "[{\"tipo\":\"brillo\",\"nivel\":\"100\"}]");
        es("más brillo", "[{\"tipo\":\"brillo\",\"direccion\":\"subir\"}]");
        es("sube el volumen al máximo", "[{\"tipo\":\"volumen\",\"nivel\":\"100\"}]");
        es("pon el volumen al 50", "[{\"tipo\":\"volumen\",\"nivel\":\"50\"}]");
        es("menos volumen", "[{\"tipo\":\"volumen\",\"direccion\":\"bajar\"}]");
        es("silencia el celular", "[{\"tipo\":\"volumen\",\"nivel\":\"0\"}]");
        es("busca videos de gatos en TikTok", "[{\"tipo\":\"buscar\",\"texto\":\"videos de gatos\",\"donde\":\"tiktok\"}]");
        es("busca Soda Stereo en Spotify", "[{\"tipo\":\"buscar\",\"texto\":\"Soda Stereo\",\"donde\":\"spotify\"}]");
        es("busca WhatsApp en la Play Store", "[{\"tipo\":\"buscar\",\"texto\":\"WhatsApp\",\"donde\":\"play store\"}]");
        es("busca juegos de terror en Lurveta", null);
        es("pon videos de recetas en YouTube", "[{\"tipo\":\"video\",\"texto\":\"recetas\",\"app\":\"youtube\"}]");
        es("pon el tráiler de Dune en YouTube", "[{\"tipo\":\"musica\",\"texto\":\"el tráiler de Dune\",\"app\":\"youtube\"}]");
        es("pon bailes en tiktok", "[{\"tipo\":\"video\",\"texto\":\"bailes\",\"app\":\"tiktok\"}]");
        es("pon Soda Stereo", "[{\"tipo\":\"musica\",\"texto\":\"Soda Stereo\"}]");
        es("pon el celular en modo avión", null);
        es("publica en Lurveta musica.apk, ponle el nombre de Musicor y lee sus funciones en el último PR de ana/musicor", "[{\"tipo\":\"publicar\",\"orden\":\"publica en Lurveta musica.apk, ponle el nombre de Musicor y lee sus funciones en el último PR de ana/musicor\",\"archivo\":\"musica.apk\"}]");
        es("Publica musica punto apk en Lurveta", "[{\"tipo\":\"publicar\",\"orden\":\"Publica musica punto apk en Lurveta\",\"archivo\":\"musica.apk\"}]");
        es("sube a Lurveta el juego ceniza roja y ponle Ceniza Roja", "[{\"tipo\":\"publicar\",\"orden\":\"sube a Lurveta el juego ceniza roja y ponle Ceniza Roja\",\"archivo\":\"ceniza roja\"}]");
        es("sube el volumen", "[{\"tipo\":\"volumen\",\"direccion\":\"subir\"}]");
        es("apaga el celular", "[{\"tipo\":\"apagar\",\"modo\":\"apagar\"}]");
        es("Reinicia el teléfono", "[{\"tipo\":\"apagar\",\"modo\":\"reiniciar\"}]");
        es("apaga la pantalla", "[{\"tipo\":\"bloquear\"}]");
        es("cual es el estado de la batería?", "[{\"tipo\":\"info\",\"que\":\"bateria\"}]");
        es("¿Cuánta batería me queda?", "[{\"tipo\":\"info\",\"que\":\"bateria\"}]");
        es("batería", "[{\"tipo\":\"info\",\"que\":\"bateria\"}]");
        es("busca baterías para carro", "[{\"tipo\":\"buscar\",\"texto\":\"baterías para carro\"}]");
        es("¿Qué hora es?", "[{\"tipo\":\"info\",\"que\":\"hora\"}]");
        es("qué día es hoy", "[{\"tipo\":\"info\",\"que\":\"fecha\"}]");
        es("cuánto espacio me queda", "[{\"tipo\":\"info\",\"que\":\"almacenamiento\"}]");
        es("¿tengo internet?", "[{\"tipo\":\"info\",\"que\":\"red\"}]");
        es("en cuánto está el volumen", "[{\"tipo\":\"info\",\"que\":\"volumen\"}]");
        es("prende la linterna", "[{\"tipo\":\"linterna\",\"estado\":\"encender\"}]");
        es("apaga la linterna", "[{\"tipo\":\"linterna\",\"estado\":\"apagar\"}]");
        es("activa el wifi", "[{\"tipo\":\"ajuste\",\"cual\":\"wifi\",\"estado\":\"encender\"}]");
        es("apaga el bluetooth", "[{\"tipo\":\"ajuste\",\"cual\":\"bluetooth\",\"estado\":\"apagar\"}]");
        es("apaga la música", "[{\"tipo\":\"media\",\"tecla\":\"pausa\"}]");
        es("Abre tik Tok", "[{\"tipo\":\"abrir_app\",\"app\":\"tik Tok\"}]");
        es("¿qué es una batería de litio y cómo se cuida?", null);
        es("qué porcentaje de batería tengo", "[{\"tipo\":\"info\",\"que\":\"bateria\"}]");
        es("cómo voy de batería", "[{\"tipo\":\"info\",\"que\":\"bateria\"}]");
        es("¿qué hay nuevo en Lurveta?", null);
        es("organiza mis fotos de ayer en un álbum", null);
        if (!Ordenes.esPregunta("¿qué hay nuevo en Lurveta?") || !Ordenes.esPregunta("cómo van mis publicaciones") || Ordenes.esPregunta("organiza mis fotos de ayer")) { mal++; System.out.println("  ✗ esPregunta"); } else bien++;
        // Abrir un chat sin escribir ni enviar (el fallo del sticker empezó porque esto no era una orden directa)
        es("entra a WhatsApp Business y entra al chat de mamá", "[{\"tipo\":\"chat\",\"contacto\":\"mamá\",\"app\":\"whatsapp business\"}]");
        es("abre WhatsApp Business y entra al chat de mamá", "[{\"tipo\":\"chat\",\"contacto\":\"mamá\",\"app\":\"whatsapp business\"}]");
        es("abre el chat de mamá en WhatsApp Business", "[{\"tipo\":\"chat\",\"contacto\":\"mamá\",\"app\":\"whatsapp business\"}]");
        es("entra al chat de mamá", "[{\"tipo\":\"chat\",\"contacto\":\"mamá\"}]");
        es("Nexa, abre la conversación con Juan Pérez", "[{\"tipo\":\"chat\",\"contacto\":\"Juan Pérez\"}]");
        es("abre WhatsApp y busca a mamita", "[{\"tipo\":\"chat\",\"contacto\":\"mamita\",\"app\":\"whatsapp\"}]");
        es("busca a mi mamá en wasap", "[{\"tipo\":\"chat\",\"contacto\":\"mamá\",\"app\":\"wasap\"}]");
        es("abre WhatsApp Business", "[{\"tipo\":\"abrir_app\",\"app\":\"WhatsApp Business\"}]");
        es("entra a tik tok", "[{\"tipo\":\"abrir_app\",\"app\":\"tik tok\"}]");
        es("ve a YouTube y busca gatos", "[{\"tipo\":\"abrir_app\",\"app\":\"YouTube\"},{\"tipo\":\"buscar\",\"texto\":\"gatos\"}]");
        es("entra a ajustes y mira cuánto espacio usa WhatsApp", null);
        es("abre ajustes y dime cuánto espacio usa WhatsApp", null);
        es("envíale un mensaje a mamá por WhatsApp Business que diga ya voy", "[{\"tipo\":\"whatsapp\",\"contacto\":\"mamá\",\"app\":\"whatsapp business\",\"texto\":\"ya voy\"}]");
        // La pantalla, de oído
        es("Nexa, describe lo que hay en mi pantalla", "[{\"tipo\":\"pantalla\",\"modo\":\"describir\"}]");
        es("¿qué hay en mi pantalla?", "[{\"tipo\":\"pantalla\",\"modo\":\"describir\"}]");
        es("traduce lo que dice en mi pantalla", "[{\"tipo\":\"pantalla\",\"modo\":\"traducir\"}]");
        es("traduce la pantalla al inglés", "[{\"tipo\":\"pantalla\",\"modo\":\"traducir\",\"idioma\":\"inglés\"}]");
        es("lee la pantalla", "[{\"tipo\":\"pantalla\",\"modo\":\"leer\"}]");
        es("léeme lo que dice la pantalla por favor", "[{\"tipo\":\"pantalla\",\"modo\":\"leer\"}]");
        es("oye nexa, qué hora es", "[{\"tipo\":\"info\",\"que\":\"hora\"}]");
        System.out.println(bien + " bien · " + mal + " mal");
        System.exit(mal == 0 ? 0 : 1);
    }
}
