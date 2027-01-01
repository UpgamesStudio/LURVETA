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

    static void ok(String que, boolean v) { if (v) bien++; else { mal++; System.out.println("  ✗ " + que); } }

    static void varias(String esperado, String... frases) { for (String f : frases) es(f, esperado); }

    static void sitio(String nombre, String esperado) {
        String r = Ordenes.sitio(nombre);
        boolean ok = esperado == null ? r == null : esperado.equals(r);
        if (ok) bien++; else { mal++; System.out.println("  ✗ sitio " + nombre + "\n      esperado: " + esperado + "\n      obtenido: " + r); }
    }

    public static void main(String[] a) {
        es("abre WhatsApp", "[{\"tipo\":\"abrir_app\",\"app\":\"WhatsApp\"}]");
        es("Abre WhatsApp, toca Buscar, escribe mamá y envía", "[{\"tipo\":\"abrir_app\",\"app\":\"WhatsApp\"},{\"tipo\":\"tocar\",\"texto\":\"Buscar\"},{\"tipo\":\"escribir\",\"texto\":\"mamá\"},{\"tipo\":\"enviar\"}]");
        es("toca el botón «Enviar»", "[{\"tipo\":\"tocar\",\"texto\":\"Enviar\"}]");
        es("escribe pan y leche", "[{\"tipo\":\"escribir\",\"texto\":\"pan y leche\"}]");
        // 0.7: preguntas sobre lo que hay a la vista: se miran en la pantalla y no quedan en la charla
        es("qué cuesta eso en mi pantalla", "[{\"tipo\":\"pantalla\",\"modo\":\"pregunta\",\"pregunta\":\"qué cuesta eso en mi pantalla\"}]");
        es("cuánto vale lo que estoy viendo", "[{\"tipo\":\"pantalla\",\"modo\":\"pregunta\",\"pregunta\":\"cuánto vale lo que estoy viendo\"}]");
        es("a cómo está esto", "[{\"tipo\":\"pantalla\",\"modo\":\"pregunta\",\"pregunta\":\"a cómo está esto\"}]");
        es("quién sale en la pantalla", "[{\"tipo\":\"pantalla\",\"modo\":\"pregunta\",\"pregunta\":\"quién sale en la pantalla\"}]");
        es("cuántas estrellas tiene lo que estoy viendo", "[{\"tipo\":\"pantalla\",\"modo\":\"pregunta\",\"pregunta\":\"cuántas estrellas tiene lo que estoy viendo\"}]");
        es("hay algún botón de pagar en la pantalla", "[{\"tipo\":\"pantalla\",\"modo\":\"pregunta\",\"pregunta\":\"hay algún botón de pagar en la pantalla\"}]");
        es("cuál es el precio de esta publicación", "[{\"tipo\":\"pantalla\",\"modo\":\"pregunta\",\"pregunta\":\"cuál es el precio de esta publicación\"}]");
        es("de qué trata esta página", "[{\"tipo\":\"pantalla\",\"modo\":\"pregunta\",\"pregunta\":\"de qué trata esta página\"}]");
        es("cuánto cuesta esa camisa", "[{\"tipo\":\"pantalla\",\"modo\":\"pregunta\",\"pregunta\":\"cuánto cuesta esa camisa\"}]");
        es("con quién estoy hablando en esta pantalla", "[{\"tipo\":\"pantalla\",\"modo\":\"pregunta\",\"pregunta\":\"con quién estoy hablando en esta pantalla\"}]");
        es("apaga la pantalla", "[{\"tipo\":\"bloquear\"}]");
        // 0.7.2: en «bájele todo el volumen» manda el verbo: «todo» dice cuánto, no hacia dónde
        varias("[{\"tipo\":\"volumen\",\"nivel\":\"0\"}]", "bájele todo el volumen", "bájale todo el volumen", "baja todo el volumen", "bájele el volumen todo", "bájale el volumen del todo", "bájele el volumen por completo", "baja el volumen hasta abajo", "bájale el volumen hasta el fondo", "quítale todo el volumen", "quítele todo el sonido", "bájele todo el volumen a la música", "baje el volumen al máximo", "bájele al máximo el volumen", "bájele el volumen lo más que pueda", "pon el volumen en cero", "deja el volumen en nada");
        varias("[{\"tipo\":\"volumen\",\"nivel\":\"100\"}]", "súbele todo el volumen", "súbale todo el volumen", "suba el volumen del todo", "sube el volumen hasta arriba", "póngale todo el volumen", "todo el volumen", "pon todo el volumen");
        varias("[{\"tipo\":\"brillo\",\"nivel\":\"1\"}]", "bájele todo el brillo", "baja todo el brillo", "quítale todo el brillo", "bájele el brillo del todo", "baja al máximo el brillo");
        varias("[{\"tipo\":\"brillo\",\"nivel\":\"100\"}]", "súbale el brillo todo", "súbele todo el brillo", "suba el brillo hasta arriba");
        // …y un nivel dicho con «hasta» es un nivel, no una hora; «todo el sonido» es también el timbre
        varias("[{\"tipo\":\"volumen\",\"nivel\":\"50\"}]", "baja el volumen hasta la mitad", "bájele el volumen hasta la mitad por favor", "sube el volumen hasta la mitad", "bájale el volumen a la mitad");
        es("baja el volumen hasta el 30", "[{\"tipo\":\"volumen\",\"nivel\":\"30\"}]");
        varias("[{\"tipo\":\"volumen\",\"nivel\":\"0\"}]", "póngale volumen cero", "ponle volumen cero", "deje el volumen en cero", "volumen cero", "apaga el sonido", "apague el sonido", "quítele el sonido");
        varias("[{\"tipo\":\"volumen\",\"nivel\":\"0\",\"todo\":\"si\",\"musica\":\"si\"}]", "apague todo el sonido", "apaga todo el sonido del celular");
        varias("[{\"tipo\":\"volumen\",\"nivel\":\"0\",\"segun\":\"ultimo\"}]", "bájele todo", "bájale todo", "bájele todo a la música", "bájale hasta el fondo");
        varias("[{\"tipo\":\"volumen\",\"nivel\":\"100\",\"segun\":\"ultimo\"}]", "súbale todo", "súbele todo");
        varias(null, "no apague todo el sonido", "no le baje todo", "apaga todo", "apague el sonido del teclado", "bájame todo lo de ayer");
        for (String f : new String[] { "baja el volumen hasta las 7", "quita el sonido hasta mañana", "baja el volumen hasta el lunes", "apaga el sonido hasta el mediodía" })
            ok("«" + f + "»: silencio, y dice cuándo devolverlo", String.valueOf(Ordenes.entender(f)).contains("\"todo\":\"si\"") && Ordenes.entender(f).contains("lo devuelves tú"));
        es("bájele un poquito a todo el volumen", "[{\"tipo\":\"volumen\",\"direccion\":\"bajar\",\"poco\":\"1\"}]");
        varias(null, "no le baje todo el volumen", "no le suba todo el volumen", "vaya a dormir", "vaya que calor", "quiero ver los ajustes de WhatsApp");
        // 0.7.2: «los», «mis» y «la app de» no son parte del nombre de la app
        varias("[{\"tipo\":\"abrir_app\",\"app\":\"ajustes\"}]", "métete a los ajustes", "métase a los ajustes", "métete en los ajustes", "métete a ajustes", "entra a los ajustes", "éntrele a los ajustes", "ve a los ajustes", "vaya a los ajustes", "ingrese en los ajustes", "muéstrame los ajustes", "llévame a los ajustes", "quiero entrar a los ajustes", "métete a los ajustes del celular", "métete a la app de ajustes");
        varias("[{\"tipo\":\"abrir_app\",\"app\":\"configuración\"}]", "métete a la configuración", "lléveme a la configuración del celular", "entra en la configuración del teléfono");
        es("métete a mis contactos", "[{\"tipo\":\"abrir_app\",\"app\":\"contactos\"}]");
        es("abre la app de Bancolombia", "[{\"tipo\":\"abrir_app\",\"app\":\"Bancolombia\"}]");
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
        es("pon una alarma a las 7", "[{\"tipo\":\"alarma\",\"hora\":\"7\",\"minuto\":\"0\",\"duda\":\"1\"}]");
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
        es("busca juegos de terror en Lurveta", "[{\"tipo\":\"lurveta\",\"que\":\"buscar\",\"texto\":\"juegos de terror\"}]");      // 0.7: ya no pasa por el chat; busca en el catálogo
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
        // 0.6, punto 40: «foto» es la cámara; «captura» y «pantallazo» son la pantalla
        varias("[{\"tipo\":\"foto\"}]", "toma una foto", "tómame una foto", "saca una foto", "sácame una fotico", "hazme una foto", "tómale una foto a esto", "foto", "otra foto");
        varias("[{\"tipo\":\"foto\",\"lado\":\"frente\"}]", "tómame una selfie", "una selfie", "selfie", "toma una foto con la cámara de adelante", "tómame una foto a mí");
        es("toma una foto en 5 segundos", "[{\"tipo\":\"foto\",\"espera\":\"5\"}]");
        es("una selfie con temporizador", "[{\"tipo\":\"foto\",\"lado\":\"frente\",\"espera\":\"5\"}]");
        varias("[{\"tipo\":\"foto\",\"modo\":\"girar\"}]", "cambia a la cámara de adelante", "cambia de cámara", "gira la cámara", "pasa a la frontal");
        varias("[{\"tipo\":\"abrir_app\",\"app\":\"camara\"}]", "cámara", "la cámara");
        es("abre la cámara", "[{\"tipo\":\"abrir_app\",\"app\":\"cámara\"}]");
        varias("[{\"tipo\":\"captura\"}]", "toma una captura", "toma un pantallazo", "tómale captura a esto");
        // 0.6, punto 9: la app no es parte del nombre de quien envió el audio
        es("pon el audio que envio mamita en whatsapp business", "[{\"tipo\":\"mensajes\",\"modo\":\"audio\",\"de\":\"mamita\",\"app\":\"whatsapp business\"}]");
        es("reproduce el audio de nati por whatsapp", "[{\"tipo\":\"mensajes\",\"modo\":\"audio\",\"de\":\"nati\",\"app\":\"whatsapp\"}]");
        es("pon el audio que me mando mi hermana", "[{\"tipo\":\"mensajes\",\"modo\":\"audio\",\"de\":\"hermana\"}]");
        // 0.6, punto 19: preguntarle por su oído
        varias("[{\"tipo\":\"info\",\"que\":\"oido\"}]", "me oyes", "si me escuchas", "por que no me oyes", "por que no me respondias cuando te llamaba", "como esta tu oido");
        // 0.6, punto 37 (su reporte): «reproduzca el audio en el chat» es el audio del chat abierto, no música
        varias("[{\"tipo\":\"mensajes\",\"modo\":\"audio\",\"aqui\":\"si\"}]", "reproduce el audio en el chat", "reproduzca el audio en el chat", "reproduce el audio del chat", "reproduce el ultimo audio de este chat", "escucha el audio que me mandaron");
        es("reproduce el audio", "[{\"tipo\":\"mensajes\",\"modo\":\"audio\"}]");
        es("reproduce el audio de mamita", "[{\"tipo\":\"mensajes\",\"modo\":\"audio\",\"de\":\"mamita\"}]");
        es("pon musica", "[{\"tipo\":\"musica\"}]");
        // 0.6, punto 24: el interruptor de lo privado con el celular bloqueado, dicho en voz alta
        varias("[{\"tipo\":\"privado\",\"estado\":\"encender\"}]", "permite leer mensajes con el celular bloqueado", "deja leer mis mensajes con el celular bloqueado", "permite lo privado con la pantalla bloqueada", "no me pidas desbloquear");
        varias("[{\"tipo\":\"privado\",\"estado\":\"apagar\"}]", "pide desbloquear", "pide desbloquear para lo privado", "no leas mensajes con el celular bloqueado", "quita lo privado con el celular bloqueado");
        es("bloquea el celular", "[{\"tipo\":\"bloquear\"}]");
        es("desbloquea el celular", "[{\"tipo\":\"despertar\"}]");
        es("apaga la linterna", "[{\"tipo\":\"linterna\",\"estado\":\"apagar\"}]");
        es("activa el wifi", "[{\"tipo\":\"ajuste\",\"cual\":\"wifi\",\"estado\":\"encender\"}]");
        es("apaga el bluetooth", "[{\"tipo\":\"ajuste\",\"cual\":\"bluetooth\",\"estado\":\"apagar\"}]");
        es("apaga la música", "[{\"tipo\":\"media\",\"tecla\":\"pausa\"}]");
        es("Abre tik Tok", "[{\"tipo\":\"abrir_app\",\"app\":\"tik Tok\"}]");
        es("¿qué es una batería de litio y cómo se cuida?", null);
        es("qué porcentaje de batería tengo", "[{\"tipo\":\"info\",\"que\":\"bateria\"}]");
        es("cómo voy de batería", "[{\"tipo\":\"info\",\"que\":\"bateria\"}]");
        es("¿qué hay nuevo en Lurveta?", "[{\"tipo\":\"lurveta\",\"que\":\"novedades\"}]");
        es("organiza mis fotos de ayer en un álbum", null);
        if (!Ordenes.esPregunta("¿qué hay nuevo en Lurveta?") || !Ordenes.esPregunta("cómo van mis publicaciones") || Ordenes.esPregunta("organiza mis fotos de ayer")) { mal++; System.out.println("  ✗ esPregunta"); } else bien++;
        // Abrir un chat sin escribir ni enviar (el fallo del sticker empezó porque esto no era una orden directa)
        es("entra a WhatsApp Business y entra al chat de mamá", "[{\"tipo\":\"chat\",\"contacto\":\"mamá\",\"app\":\"whatsapp business\"}]");
        es("abre WhatsApp Business y entra al chat de mamá", "[{\"tipo\":\"chat\",\"contacto\":\"mamá\",\"app\":\"whatsapp business\"}]");
        es("abre el chat de mamá en WhatsApp Business", "[{\"tipo\":\"chat\",\"contacto\":\"mamá\",\"app\":\"whatsapp business\"}]");
        es("entra al chat de mamá", "[{\"tipo\":\"chat\",\"contacto\":\"mamá\"}]");
        es("Nexa, abre la conversación con Juan Pérez", "[{\"tipo\":\"chat\",\"contacto\":\"Juan Pérez\"}]");
        es("abre WhatsApp y busca a mamita", "[{\"tipo\":\"chat\",\"contacto\":\"mamita\",\"app\":\"whatsapp\"}]");
        es("busca a mi mamá en wasap", "[{\"tipo\":\"chat\",\"contacto\":\"mamá\",\"app\":\"whatsapp\"}]");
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
        // ── 0.4 · La misma orden dicha de muchas formas: todas tienen que salir directas, sin pensar pasos ──
        String SUBE_B = "[{\"tipo\":\"brillo\",\"direccion\":\"subir\"}]", BAJA_B = "[{\"tipo\":\"brillo\",\"direccion\":\"bajar\"}]";
        String SUBE_V = "[{\"tipo\":\"volumen\",\"direccion\":\"subir\"}]", BAJA_V = "[{\"tipo\":\"volumen\",\"direccion\":\"bajar\"}]";
        varias(SUBE_B, "sube el brillo", "súbele al brillo", "súbele el brillo", "más brillo", "aumenta el brillo", "sube el briyo", "ponle más brillo", "dale más brillo a la pantalla",
            "más claro", "pon la pantalla más clara", "no veo nada", "no se ve nada", "no veo bien la pantalla", "está muy oscuro", "la pantalla está muy oscura", "aclara la pantalla", "quiero más brillo", "Nexa, sube el brillo por favor");
        varias(BAJA_B, "baja el brillo", "bájale al brillo", "bájale el brillo", "menos brillo", "reduce el brillo", "baja el briyo", "quítale brillo", "más oscuro", "pon la pantalla más oscura",
            "oscurece la pantalla", "hay mucho brillo", "demasiado brillo", "está muy brillante", "me encandila la pantalla", "bajar brillo", "disminuye el brillo de la pantalla");
        varias("[{\"tipo\":\"brillo\",\"direccion\":\"subir\",\"poco\":\"1\"}]", "sube un poco el brillo", "súbele un poquito al brillo", "un poco más de brillo".replace(" de", ""), "sube el brillo un poco");
        varias("[{\"tipo\":\"brillo\",\"direccion\":\"bajar\",\"poco\":\"1\"}]", "baja un poco el brillo", "bájale un poquito al brillo", "baja el brillo un poquito");
        varias("[{\"tipo\":\"brillo\",\"nivel\":\"100\"}]", "brillo al máximo", "pon el brillo al máximo", "sube el brillo al máximo", "brillo a tope", "todo el brillo", "ponle todo el brillo", "brillo al 100", "sube el brillo al 100 por ciento", "brillo máximo", "a todo brillo");
        varias("[{\"tipo\":\"brillo\",\"nivel\":\"50\"}]", "brillo a la mitad", "pon el brillo a la mitad", "deja el brillo en 50", "brillo al 50%", "baja el brillo a la mitad", "brillo medio");
        varias("[{\"tipo\":\"brillo\",\"nivel\":\"0\"}]", "brillo al mínimo", "baja el brillo al mínimo", "pon el brillo en el mínimo", "brillo mínimo");
        es("pon el brillo al 80", "[{\"tipo\":\"brillo\",\"nivel\":\"80\"}]");
        es("oye el brillo ese bájalo ya", BAJA_B);                     // por palabras sueltas, último recurso
        es("ese brillo súbelo que no veo", SUBE_B);
        es("pon el brillo", null);                                     // sin decir a cuánto no es una orden completa
        es("¿por qué el brillo se baja solo?", null);                  // una pregunta, no una orden
        varias(SUBE_V, "sube el volumen", "súbele al volumen", "súbele volumen", "más volumen", "aumenta el volumen", "sube el bolumen", "súbele a la música", "súbele volumen a la música", "más duro",
            "ponlo más duro", "más alto", "más fuerte", "no escucho", "no escucho nada", "no se oye", "no se escucha nada", "está muy bajito", "sube el sonido", "sube el volumen de la música", "dale más volumen");
        varias(BAJA_V, "baja el volumen", "bájale al volumen", "bájale volumen", "menos volumen", "reduce el volumen", "bájale a la música", "más bajito", "más pasito", "ponlo más bajito", "más suave",
            "está muy duro", "está muy alto", "suena muy fuerte", "baja el sonido", "baja el volumen de la música", "bájale el volumen al celular");
        es("súbele", "[{\"tipo\":\"volumen\",\"direccion\":\"subir\",\"segun\":\"ultimo\"}]");
        es("bájale", "[{\"tipo\":\"volumen\",\"direccion\":\"bajar\",\"segun\":\"ultimo\"}]");
        es("bájale un poco", "[{\"tipo\":\"volumen\",\"direccion\":\"bajar\",\"poco\":\"1\",\"segun\":\"ultimo\"}]");
        es("sube un poco el volumen", "[{\"tipo\":\"volumen\",\"direccion\":\"subir\",\"poco\":\"1\"}]");
        varias("[{\"tipo\":\"volumen\",\"nivel\":\"0\"}]", "silencio", "en silencio", "silencia el celular", "silencia la música", "quítale el sonido", "quita el volumen", "ponlo en silencio", "pon el celular en silencio", "sin sonido", "mute", "modo silencio", "volumen en cero");
        varias("[{\"tipo\":\"volumen\",\"nivel\":\"100\"}]", "volumen al máximo", "sube el volumen al máximo", "a todo volumen", "ponlo a todo volumen", "volumen a tope", "volumen máximo", "volumen al 100");
        varias("[{\"tipo\":\"volumen\",\"nivel\":\"50\"}]", "volumen a la mitad", "pon el volumen a la mitad", "deja el volumen en 50", "volumen al 50 por ciento", "baja el volumen a la mitad");
        es("pon el volumen", null);
        es("sube", "[{\"tipo\":\"deslizar\",\"direccion\":\"arriba\"}]");   // «sube» a secas sigue siendo deslizar
        // Apagar la pantalla no es apagar el celular
        varias("[{\"tipo\":\"bloquear\"}]", "apaga la pantalla", "apaga solo la pantalla", "solo apaga la pantalla", "apaga la pantalla del celular", "apaga la pantalla del celular nada más", "apaga solo la pantalla del celular nada más",
            "apágame la pantalla", "apagar pantalla", "bloquea el celular", "bloquea la pantalla", "bloquea el teléfono", "bloquéalo", "bloquea", "suspende el celular", "pantalla apagada", "pon el celular a dormir",
            "quiero que apagues la pantalla nada más", "apaga esa pantalla ya");
        varias("[{\"tipo\":\"apagar\",\"modo\":\"apagar\"}]", "apaga el celular", "apaga el teléfono", "apágame el celular", "apaga mi celular por completo", "apágalo el celular".replace("apágalo el", "apaga este"), "apagar el celular");
        varias("[{\"tipo\":\"apagar\",\"modo\":\"reiniciar\"}]", "reinicia el celular", "reinicia el teléfono", "reiniciar el celular");
        varias("[{\"tipo\":\"apagar\",\"modo\":\"cual\"}]", "apaga", "apágalo", "apágate");
        es("apaga la música", "[{\"tipo\":\"media\",\"tecla\":\"pausa\"}]");
        es("apaga la linterna", "[{\"tipo\":\"linterna\",\"estado\":\"apagar\"}]");
        es("apaga el wifi", "[{\"tipo\":\"ajuste\",\"cual\":\"wifi\",\"estado\":\"apagar\"}]");
        // Buscar: en el sitio que se diga, con cualquier verbo
        varias("[{\"tipo\":\"buscar\",\"texto\":\"Lurveta\",\"donde\":\"google\"}]", "abre Lurveta en Google", "busca Lurveta en Google", "muéstrame Lurveta en Google", "pon Lurveta en Google", "busca en Google Lurveta", "consulta Lurveta en google");
        varias("[{\"tipo\":\"buscar\",\"texto\":\"arepas\",\"donde\":\"youtube\"}]", "busca arepas en YouTube", "busca en YouTube arepas", "abre arepas en YouTube", "muéstrame arepas en youtube");
        es("busca juegos de pc en la play store", "[{\"tipo\":\"buscar\",\"texto\":\"juegos de pc\",\"donde\":\"play store\"}]");
        es("busca arepas", "[{\"tipo\":\"buscar\",\"texto\":\"arepas\"}]");
        es("googlea el clima de Bogotá", "[{\"tipo\":\"buscar\",\"texto\":\"el clima de Bogotá\"}]");
        es("busca juegos de carros en Lurveta", "[{\"tipo\":\"lurveta\",\"que\":\"buscar\",\"texto\":\"juegos de carros\"}]");
        es("pon Soda Stereo en Spotify", "[{\"tipo\":\"musica\",\"texto\":\"Soda Stereo\",\"app\":\"spotify\"}]");   // el camino que ya funciona en su teléfono: no se toca
        es("busca De música ligera en Spotify", "[{\"tipo\":\"buscar\",\"texto\":\"De música ligera\",\"donde\":\"spotify\"}]");
        es("busca juesgos de oc en YouTube", "[{\"tipo\":\"buscar\",\"texto\":\"juesgos de oc\",\"donde\":\"youtube\"}]");
        es("abre Lurveta", "[{\"tipo\":\"abrir_app\",\"app\":\"Lurveta\"}]");   // sin app instalada, ManosNexa abre lurveta.com (Ordenes.sitio)
        sitio("Lurveta", "https://lurveta.com"); sitio("lurveta punto com", "https://lurveta.com"); sitio("lurveta.com", "https://lurveta.com"); sitio("la página de Lurveta", "https://lurveta.com");
        sitio("Wikipedia", "https://es.wikipedia.org"); sitio("www.ejemplo.org", "https://ejemplo.org"); sitio("ajustes", null); sitio("calculadora", null); sitio("mamá", null);
        // Abrir un chat: nunca termina en un envío
        varias("[{\"tipo\":\"chat\",\"contacto\":\"Laura\",\"app\":\"whatsapp\"}]", "abre el chat de Laura en WhatsApp", "métete al WhatsApp de Laura", "entra al whatsapp de Laura", "abre el WhatsApp de Laura", "busca a Laura en WhatsApp", "abre WhatsApp y entra al chat de Laura", "abre WhatsApp y busca a Laura");
        varias("[{\"tipo\":\"chat\",\"contacto\":\"Laura\",\"app\":\"whatsapp business\"}]", "busca a Laura en WhatsApp Business", "abre el chat de Laura en WhatsApp Business", "entra a WhatsApp Business y entra al chat de Laura", "métete al WhatsApp Business de Laura");
        // Qué sabe hacer: lo responde la app con su propia lista
        varias("[{\"tipo\":\"capacidades\"}]", "que puedes hacer?", "¿Qué puedes hacer?", "qué sabes hacer", "en qué me puedes ayudar", "qué funciones tienes", "cuáles son tus funciones", "para qué sirves", "qué más puedes hacer", "Nexa, qué puedes hacer en mi celular", "dime qué puedes hacer", "qué te puedo pedir");
        // 0.5 Emergencia: solo si la orden entera es «ayuda», «auxilio», «socorro» o «emergencia», con o sin «llama a X»
        varias("[{\"tipo\":\"emergencia\"}]", "ayuda", "nexa ayuda", "Nexa, ayuda", "auxilio", "socorro", "emergencia", "ayuda urgente", "ayuda ya");
        varias("[{\"tipo\":\"emergencia\",\"contacto\":\"papá\"}]", "Nexa, ayuda, llama a papá", "ayuda llama a papá", "auxilio llama a mi papá", "emergencia, llámale a papá", "ayuda y llama a papá");
        es("ayuda urgente llama a Juan Pérez", "[{\"tipo\":\"emergencia\",\"contacto\":\"Juan Pérez\"}]");
        // …y nada más largo: son órdenes normales
        for (String f : new String[] { "ayúdame a buscar una receta", "necesito ayuda con la tarea", "ayuda con esto", "busca ayuda para dormir en Google", "dile a mamá que necesito ayuda por WhatsApp", "pon la canción auxilio en Spotify", "qué es una emergencia", "ayuda a mi hermano con la tarea" })
            ok("no es emergencia: «" + f + "»", !Ordenes.esEmergencia(f));
        ok("esEmergencia: «nexa, ayuda»", Ordenes.esEmergencia("nexa, ayuda") && Ordenes.esEmergencia("auxilio llama a mamá") && !Ordenes.esEmergencia("prueba de emergencia") && !Ordenes.esEmergencia("falsa alarma"));
        varias("[{\"tipo\":\"emergencia\",\"modo\":\"prueba\"}]", "prueba de emergencia", "haz una prueba de emergencia", "simulacro de emergencia", "prueba la emergencia");
        varias("[{\"tipo\":\"emergencia\",\"modo\":\"falsa\"}]", "falsa alarma", "fue una falsa alarma", "cancela la emergencia", "detén la emergencia", "falsa alarma ya estoy bien");
        varias("[{\"tipo\":\"emergencia\",\"modo\":\"linea\"}]", "llama a emergencias", "llama a la policía", "llama una ambulancia", "marca al 123", "llama a los bomberos");
        varias("[{\"tipo\":\"emergencia_contacto\",\"accion\":\"agregar\",\"contacto\":\"mamá\"}]", "agrega a mamá como contacto de emergencia", "pon a mi mamá de contacto de emergencia", "añade a mamá a mis contactos de emergencia", "guarda a mamá en mis contactos de emergencia");
        es("pon a mi tía Rosa de contacto de emergencia", "[{\"tipo\":\"emergencia_contacto\",\"accion\":\"agregar\",\"contacto\":\"tía Rosa\"}]");
        varias("[{\"tipo\":\"emergencia_contacto\",\"accion\":\"quitar\",\"contacto\":\"papá\"}]", "quita a papá de mis contactos de emergencia", "elimina a papá de los contactos de emergencia", "saca a mi papá de contactos de emergencia");
        varias("[{\"tipo\":\"emergencia_contacto\",\"accion\":\"principal\",\"contacto\":\"mamá\"}]", "pon a mamá de primero en contactos de emergencia", "pon a mamá como contacto principal", "deja a mamá como principal de emergencia");
        varias("[{\"tipo\":\"emergencia_contacto\",\"accion\":\"lista\"}]", "quiénes son mis contactos de emergencia", "cuáles son mis contactos de emergencia", "dime mis contactos de emergencia", "a quién llamas en una emergencia");
        // Las órdenes de la lista con la que salió la 0.3, dichas de otra manera
        varias("[{\"tipo\":\"info\",\"que\":\"bateria\"}]", "¿cuánta batería tengo?", "cuánta batería me queda", "batería", "cómo está la batería", "dime la batería", "qué porcentaje de batería tengo", "nivel de batería");
        varias("[{\"tipo\":\"info\",\"que\":\"hora\"}]", "¿qué hora es?", "dime la hora", "qué horas son", "la hora");
        varias("[{\"tipo\":\"media\",\"tecla\":\"pausa\"}]", "pausa", "pausa la música", "para la música", "detén la canción", "quita la música");
        varias("[{\"tipo\":\"media\",\"tecla\":\"siguiente\"}]", "siguiente", "siguiente canción", "pon la siguiente", "pasa la canción", "cambia de canción");
        varias("[{\"tipo\":\"llamar\",\"contacto\":\"nati\"}]", "ponme a hablar con nati", "pásame con nati", "ponme en contacto con nati", "comunícame con nati");
        varias("[{\"tipo\":\"llamar\",\"contacto\":\"mamá\"}]", "llama a mamá", "llama a mi mamá", "márcale a mamá", "llámale a mamá", "hazle una llamada a mamá");
        varias("[{\"tipo\":\"whatsapp\",\"contacto\":\"mamá\",\"app\":\"whatsapp\",\"texto\":\"ya voy\"}]", "envíale a mamá por WhatsApp que ya voy", "dile a mamá por WhatsApp que ya voy", "mándale un mensaje a mi mamá por WhatsApp que diga ya voy", "escríbele a mamá por WhatsApp ya voy");
        varias("[{\"tipo\":\"captura\"}]", "toma una captura", "toma un pantallazo", "haz una captura de pantalla", "saca un screenshot");
        varias("[{\"tipo\":\"linterna\",\"estado\":\"encender\"}]", "prende la linterna", "enciende la linterna", "activa el flash", "pon la linterna");
        // 0.5: la linterna dicha de cualquier forma sale directa (lo reportó con «¿dónde está la opción de la linterna?»)
        varias("[{\"tipo\":\"linterna\",\"estado\":\"encender\"}]", "alúmbrame", "pon la luz del celular", "activa la linterna del celular", "prende el flash del celular", "necesito luz",
            "prende la luz", "ilumíname aquí por favor", "dame luz que no veo nada", "enciéndeme la lucecita del cel", "linterna", "pon la luz", "necesito la linterna", "alumbra aquí");
        varias("[{\"tipo\":\"linterna\",\"estado\":\"apagar\"}]", "apaga la luz", "quita la linterna ya", "apaga el flash del celular", "deja de alumbrar", "quita la luz del celular");
        es("sube la luz de la pantalla", "[{\"tipo\":\"brillo\",\"direccion\":\"subir\"}]");
        es("no veo nada", "[{\"tipo\":\"brillo\",\"direccion\":\"subir\"}]");
        es("pon luz de luna en spotify", "[{\"tipo\":\"musica\",\"texto\":\"luz de luna\",\"app\":\"spotify\"}]");
        // 0.6.3: «pon mi música de Spotify» abrió YouTube buscando «música de Spotify». La app nombrada manda siempre,
        // con «de» igual que con «en», y «mi música» son sus canciones, no una búsqueda
        es("pon mi música de Spotify", "[{\"tipo\":\"musica\",\"mias\":\"si\",\"app\":\"spotify\"}]");
        // 0.6.4: su captura del 24 de diciembre: «reproduce el audio que ella envió» terminó en YouTube. Audios y mensajes
        // de WhatsApp y Business dichos como habla la gente, con «ella/él», cuál, de qué día, sobre qué y si es suyo
        es("reproduce el audio que ella envió", "[{\"tipo\":\"mensajes\",\"modo\":\"audio\",\"quien\":\"pronombre\"}]");
        es("reprodusca el audio que ella envio", "[{\"tipo\":\"mensajes\",\"modo\":\"audio\",\"quien\":\"pronombre\"}]");
        es("reproduce el audio que él mandó", "[{\"tipo\":\"mensajes\",\"modo\":\"audio\",\"quien\":\"pronombre\"}]");
        es("reproduce el audio que mando", "[{\"tipo\":\"mensajes\",\"modo\":\"audio\"}]");
        es("ponme lo que me dijo", "[{\"tipo\":\"mensajes\",\"modo\":\"leer\",\"oir\":\"si\",\"quien\":\"pronombre\"}]");
        es("ponme lo que me dijo mamita", "[{\"tipo\":\"mensajes\",\"modo\":\"leer\",\"de\":\"mamita\",\"oir\":\"si\"}]");
        es("lee en voz alta el mensaje", "[{\"tipo\":\"mensajes\",\"modo\":\"leer\"}]");
        es("qué dice el mensaje", "[{\"tipo\":\"mensajes\",\"modo\":\"leer\"}]");
        es("lee lo que ella escribió", "[{\"tipo\":\"mensajes\",\"modo\":\"leer\",\"quien\":\"pronombre\"}]");
        es("pon los audios de mamita", "[{\"tipo\":\"mensajes\",\"modo\":\"audio\",\"de\":\"mamita\",\"todos\":\"si\"}]");
        es("pon el penúltimo audio de mamita", "[{\"tipo\":\"mensajes\",\"modo\":\"audio\",\"de\":\"mamita\",\"cual\":\"2\"}]");
        es("reproduce el audio de ayer de nati", "[{\"tipo\":\"mensajes\",\"modo\":\"audio\",\"de\":\"nati\",\"dia\":\"ayer\"}]");
        es("léeme el mensaje de mamita que habla del almuerzo", "[{\"tipo\":\"mensajes\",\"modo\":\"leer\",\"de\":\"mamita\",\"sobre\":\"almuerzo\"}]");
        es("pon el segundo audio de nati", "[{\"tipo\":\"mensajes\",\"modo\":\"audio\",\"de\":\"nati\",\"orden\":\"2\"}]");
        es("pon el audio que le mandé a mamita", "[{\"tipo\":\"mensajes\",\"modo\":\"audio\",\"de\":\"mamita\",\"mio\":\"si\"}]");
        es("reproduce el audio del grupo familia", "[{\"tipo\":\"mensajes\",\"modo\":\"audio\",\"de\":\"grupo familia\"}]");
        es("pon el audio de mamita en whatsapp business", "[{\"tipo\":\"mensajes\",\"modo\":\"audio\",\"de\":\"mamita\",\"app\":\"whatsapp business\"}]");
        es("escucha la nota de voz", "[{\"tipo\":\"mensajes\",\"modo\":\"audio\"}]");
        es("dale play al audio de nati", "[{\"tipo\":\"mensajes\",\"modo\":\"audio\",\"de\":\"nati\"}]");
        es("pon el audio de la canción despacito", "[{\"tipo\":\"musica\",\"texto\":\"despacito\"}]");
        es("reproduce el video que me mandó mamita", "[{\"tipo\":\"mensajes\",\"modo\":\"otro\",\"que\":\"video\",\"de\":\"mamita\"}]");
        es("léeme los mensajes cuando lleguen", "[{\"tipo\":\"avisos\",\"modo\":\"leer\"}]");
        es("léeme los mensajes de WhatsApp apenas lleguen", "[{\"tipo\":\"avisos\",\"modo\":\"leer\"}]");
        es("ya no me leas los mensajes", "[{\"tipo\":\"avisos\",\"modo\":\"apagar\"}]");
        es("lee el mensaje anterior de nati", "[{\"tipo\":\"mensajes\",\"modo\":\"leer\",\"de\":\"nati\",\"cual\":\"2\"}]");
        es("pon un video de gatos", "[{\"tipo\":\"video\",\"texto\":\"gatos\"}]");
        // 0.6.5 (punto 45): leer la pantalla por partes, en cualquier app; «la letra de una canción» no es esto
        es("qué dice ahí", "[{\"tipo\":\"pantalla\",\"modo\":\"leer\"}]");
        es("q dise ahi", "[{\"tipo\":\"pantalla\",\"modo\":\"leer\"}]");
        es("leme esto", "[{\"tipo\":\"pantalla\",\"modo\":\"leer\"}]");
        es("cuál es esa letra", "[{\"tipo\":\"pantalla\",\"modo\":\"leer\",\"parte\":\"letra\"}]");
        es("cual es sa letra", "[{\"tipo\":\"pantalla\",\"modo\":\"leer\",\"parte\":\"letra\"}]");
        es("leme el titulo", "[{\"tipo\":\"pantalla\",\"modo\":\"leer\",\"parte\":\"titulo\"}]");
        es("lee lo de arriba", "[{\"tipo\":\"pantalla\",\"modo\":\"leer\",\"parte\":\"arriba\"}]");
        es("lee el segundo párrafo", "[{\"tipo\":\"pantalla\",\"modo\":\"leer\",\"parte\":\"parrafo\",\"n\":2}]");
        es("lee desde donde dice llegan mañana", "[{\"tipo\":\"pantalla\",\"modo\":\"leer\",\"parte\":\"desde\",\"texto\":\"llegan mañana\"}]");
        es("lee lo que dice mi pantalla", "[{\"tipo\":\"pantalla\",\"modo\":\"leer\"}]");
        es("lee lo que dice esta pantalla", "[{\"tipo\":\"pantalla\",\"modo\":\"leer\"}]");
        es("lee lo que dice Nati", "[{\"tipo\":\"pantalla\",\"modo\":\"leer\",\"parte\":\"de\",\"texto\":\"Nati\"}]");
        es("cuánto cuesta esto", "[{\"tipo\":\"pantalla\",\"modo\":\"leer\",\"parte\":\"precio\"}]");
        es("lee todo", "[{\"tipo\":\"pantalla\",\"modo\":\"leer\",\"parte\":\"todo\"}]");
        es("habla más despacio", "[{\"tipo\":\"voz\",\"ritmo\":\"menos\"}]");
        es("velocidad normal", "[{\"tipo\":\"voz\",\"ritmo\":\"normal\"}]");
        es("pon despacito", "[{\"tipo\":\"musica\",\"texto\":\"despacito\"}]");
        es("ponme mi música en Spotify", "[{\"tipo\":\"musica\",\"mias\":\"si\",\"app\":\"spotify\"}]");
        es("abre Spotify y pon mi música", "[{\"tipo\":\"musica\",\"mias\":\"si\",\"app\":\"Spotify\"}]");
        es("pon música en espotifai", "[{\"tipo\":\"musica\",\"app\":\"spotify\"}]");
        es("pon música de Spotify", "[{\"tipo\":\"musica\",\"app\":\"spotify\"}]");
        es("pon mi playlist de Spotify", "[{\"tipo\":\"musica\",\"mias\":\"si\",\"app\":\"spotify\"}]");
        es("pon mis canciones", "[{\"tipo\":\"musica\",\"mias\":\"si\"}]");
        es("pon música", "[{\"tipo\":\"musica\"}]");
        es("busca música de Spotify en YouTube", "[{\"tipo\":\"buscar\",\"texto\":\"música de Spotify\",\"donde\":\"youtube\"}]");
        es("pon Bohemian Rhapsody de Spotify", "[{\"tipo\":\"musica\",\"texto\":\"Bohemian Rhapsody\",\"app\":\"spotify\"}]");
        varias("[{\"tipo\":\"pantalla\",\"modo\":\"describir\"}]", "describe lo que hay en mi pantalla", "describe la pantalla", "qué hay en la pantalla", "dime qué hay en mi pantalla", "qué ves en la pantalla", "explícame lo que hay en la pantalla");
        varias("[{\"tipo\":\"pantalla\",\"modo\":\"leer\"}]", "lee la pantalla", "léeme la pantalla", "qué dice la pantalla", "lee lo que dice en mi pantalla");
        varias("[{\"tipo\":\"pantalla\",\"modo\":\"traducir\"}]", "traduce la pantalla", "traduce lo que dice mi pantalla", "tradúceme la pantalla", "traduce lo que hay en la pantalla");
        // La pantalla, como pregunta la gente (nadie dice «descripción de pantalla»)
        varias("[{\"tipo\":\"pantalla\",\"modo\":\"describir\"}]", "nexa que estoy viendo?", "¿qué estoy viendo?", "qué veo", "qué hay aquí", "qué me salió", "qué salió aquí", "en qué estoy", "qué tengo abierto", "en qué app estoy", "qué pasó aquí");
        varias("[{\"tipo\":\"pantalla\",\"modo\":\"leer\"}]", "qué dice ahí", "qué dice aquí", "léeme eso", "lee esto", "léeme lo que dice ahí", "dime qué dice aquí", "léelo");
        varias("[{\"tipo\":\"pantalla\",\"modo\":\"traducir\"}]", "tradúceme esto", "traduce esto", "qué dice en español", "traduce lo que dice ahí");
        es("traduce esto al inglés", "[{\"tipo\":\"pantalla\",\"modo\":\"traducir\",\"idioma\":\"inglés\"}]");
        es("qué dice aquí en inglés", "[{\"tipo\":\"pantalla\",\"modo\":\"traducir\",\"idioma\":\"ingles\"}]");
        varias("[{\"tipo\":\"pantalla\",\"modo\":\"botones\"}]", "qué puedo tocar aquí", "qué puedo hacer aquí", "qué botones hay", "qué opciones tengo aquí");
        // La cámara (0.5): de cuánto es un billete, leer un papel y qué hay al frente. Lo de la pantalla sigue siendo de la pantalla.
        varias("[{\"tipo\":\"camara\",\"modo\":\"billete\"}]", "¿de cuánto es este billete?", "nexa, de cuánto es este billete", "cuánto vale este billete", "qué billete es este", "qué billete tengo",
            "dime de cuánto es el billete", "este billete de cuánto es", "mira este billete", "revisa el billete que me dieron", "qué denominación tiene este billete", "de qué valor es este billete", "qué billete me dieron");
        // Nunca promete decir si es auténtico: lo dice de una vez, sin abrir la cámara
        String noSabe = "[{\"tipo\":\"decir\",\"texto\":\"No puedo saber si un billete es auténtico: solo leo de cuánto es. Si quieres, pregúntame «¿de cuánto es este billete?».\"}]";
        varias(noSabe, "¿este billete es falso?", "es verdadero este billete", "nexa, este billete es de verdad", "dime si este billete es falso", "este billete será original");
        varias("[{\"tipo\":\"camara\",\"modo\":\"leer\"}]", "léeme este papel", "lee esta carta", "lee lo que dice esta caja", "qué dice este papel", "qué dice esta etiqueta", "lee con la cámara",
            "léeme lo que tengo al frente", "lee este recibo que me dieron", "léeme el recibo", "qué dice la caja", "lee esto que tengo en la mano", "léeme la fórmula", "lee el sobre");
        varias("[{\"tipo\":\"camara\",\"modo\":\"frente\"}]", "¿qué tengo al frente?", "qué tengo en frente", "qué hay al frente", "qué tengo en la mano", "dime qué hay delante de mí", "qué ves con la cámara",
            "mira con la cámara", "usa la cámara", "abre la cámara y dime qué ves", "toma una foto y dime qué es", "describe lo que tengo al frente");
        es("de qué color es esta camisa", "[{\"tipo\":\"camara\",\"modo\":\"frente\",\"pregunta\":\"¿De qué color es esta camisa?\"}]");
        es("de qué color es mi camisa", "[{\"tipo\":\"camara\",\"modo\":\"frente\",\"pregunta\":\"¿De qué color es mi camisa?\"}]");
        es("de qué color es este pantalón", "[{\"tipo\":\"camara\",\"modo\":\"frente\",\"pregunta\":\"¿De qué color es esto que te muestro: pantalón?\"}]");
        es("de qué color es el cielo", null);                      // una pregunta de saber, no de mirar
        es("abre la cámara", "[{\"tipo\":\"abrir_app\",\"app\":\"cámara\"}]");   // la app de cámara del teléfono, como siempre
        // Lo que ya era de la pantalla o de los mensajes no se va a la cámara
        es("qué estoy viendo", "[{\"tipo\":\"pantalla\",\"modo\":\"describir\"}]");
        es("qué tengo aquí", "[{\"tipo\":\"pantalla\",\"modo\":\"describir\"}]");
        es("lee esto", "[{\"tipo\":\"pantalla\",\"modo\":\"leer\"}]");
        es("lee la pantalla", "[{\"tipo\":\"pantalla\",\"modo\":\"leer\"}]");
        es("qué dice el letrero", "[{\"tipo\":\"pantalla\",\"modo\":\"pregunta\",\"pregunta\":\"qué dice el letrero\"}]");
        es("lee el último mensaje", "[{\"tipo\":\"mensajes\",\"modo\":\"leer\"}]");
        // Desde la 0.5, «¿quién me escribió?» cuenta los mensajes que llegaron (antes preguntaba por la pantalla)
        varias("[{\"tipo\":\"mensajes\",\"modo\":\"resumen\"}]", "¿quién me escribió?", "quien me escribio", "nexa, ¿quién me escribió?", "tengo mensajes nuevos", "hay mensajes sin leer",
            "cuántos mensajes tengo", "me han escrito", "revisa mis mensajes", "dime si tengo mensajes", "alguien me escribió");
        es("tengo mensajes en WhatsApp Business", "[{\"tipo\":\"mensajes\",\"modo\":\"resumen\",\"app\":\"business\"}]");
        es("quién me escribió por whatsapp", "[{\"tipo\":\"mensajes\",\"modo\":\"resumen\",\"app\":\"whatsapp\"}]");
        varias("[{\"tipo\":\"mensajes\",\"modo\":\"leer\"}]", "léeme los mensajes", "lee mis mensajes", "leeme los mensajes nuevos", "dime los mensajes que tengo", "léeme el whatsapp", "léeme los whatsapp");
        es("lee los mensajes de WhatsApp Business", "[{\"tipo\":\"mensajes\",\"modo\":\"leer\",\"app\":\"business\"}]");
        es("léeme el whatsapp business", "[{\"tipo\":\"mensajes\",\"modo\":\"leer\",\"app\":\"business\"}]");
        es("léeme mis mensajes de whatsapp", "[{\"tipo\":\"mensajes\",\"modo\":\"leer\",\"app\":\"whatsapp\"}]");
        varias("[{\"tipo\":\"mensajes\",\"modo\":\"leer\",\"de\":\"mamá\"}]", "léeme lo de mamá", "léeme los mensajes de mi mamá", "lee el último mensaje de mamá", "qué me escribió mamá", "qué dijo mi mamá",
            "dime qué me mandó mamá", "léeme el chat de mamá", "qué me respondió mamá");
        es("léeme el último mensaje de Carlos por WhatsApp Business", "[{\"tipo\":\"mensajes\",\"modo\":\"leer\",\"de\":\"Carlos\",\"app\":\"business\"}]");
        varias("[{\"tipo\":\"mensajes\",\"modo\":\"siguiente\"}]", "el siguiente mensaje", "siguiente chat", "lee el siguiente mensaje", "pasa al siguiente chat", "el otro mensaje");
        varias("[{\"tipo\":\"mensajes\",\"modo\":\"repite\"}]", "repite el mensaje", "léeme otra vez el mensaje", "vuelve a leer los mensajes");
        varias("[{\"tipo\":\"mensajes\",\"modo\":\"audio\"}]", "reproduce el audio", "quiero escuchar el audio", "pon el audio", "déjame oír el mensaje de voz");
        es("pon el audio de mamá", "[{\"tipo\":\"mensajes\",\"modo\":\"audio\",\"de\":\"mamá\"}]");
        // Responder: el texto va entero, con sus «y», y sin partirse en órdenes
        es("respóndele que ya voy", "[{\"tipo\":\"responder\",\"texto\":\"ya voy\"}]");
        es("respóndele que ya voy y que me espere", "[{\"tipo\":\"responder\",\"texto\":\"ya voy y que me espere\"}]");
        es("respóndele que sí y sube el volumen", "[{\"tipo\":\"responder\",\"texto\":\"sí y sube el volumen\"}]");
        es("contéstale a mamá que llego en diez minutos", "[{\"tipo\":\"responder\",\"de\":\"mamá\",\"texto\":\"llego en diez minutos\"}]");
        es("responde que sí", "[{\"tipo\":\"responder\",\"texto\":\"sí\"}]");
        es("respóndele", "[{\"tipo\":\"responder\"}]");
        es("contéstale a Juan", "[{\"tipo\":\"responder\",\"de\":\"Juan\"}]");
        // Lo que NO es leer mensajes: la pantalla, las llamadas y la música siguen como estaban
        varias("[{\"tipo\":\"pantalla\",\"modo\":\"leer\"}]", "qué dice aquí", "léeme esto", "lee la pantalla", "léeme lo que dice aquí");
        es("siguiente", "[{\"tipo\":\"media\",\"tecla\":\"siguiente\"}]");
        es("pon la siguiente canción", "[{\"tipo\":\"media\",\"tecla\":\"siguiente\"}]");
        es("responde el estado de mamá con un sticker", null);
        es("contesta", Ordenes.entender("contesta"));                  // contestar una llamada no cambia
        es("qué es esto de la notificación", "[{\"tipo\":\"pantalla\",\"modo\":\"pregunta\",\"pregunta\":\"qué es esto de la notificación\"}]");
        es("qué dice el mensaje de arriba", "[{\"tipo\":\"pantalla\",\"modo\":\"pregunta\",\"pregunta\":\"qué dice el mensaje de arriba\"}]");
        es("qué es Lurveta", null);                                    // una pregunta de verdad sigue yendo a Nexa
        es("qué es un APK", null);
        // Frases de varias partes: «el primero», «ese», «ponlo» son lo que ya está en pantalla, no una búsqueda nueva
        es("abre YouTube y busca querer querernos y pon el primer video", "[{\"tipo\":\"abrir_app\",\"app\":\"YouTube\"},{\"tipo\":\"buscar\",\"texto\":\"querer querernos\"},{\"tipo\":\"elegir\",\"n\":1}]");
        es("busca querer querernos en YouTube y pon el primero", "[{\"tipo\":\"buscar\",\"texto\":\"querer querernos\",\"donde\":\"youtube\"},{\"tipo\":\"elegir\",\"n\":1}]");
        varias("[{\"tipo\":\"elegir\",\"n\":1}]", "pon el primer video que aparezca", "pon el primero", "abre el primero", "el primero", "ponlo", "ese", "pon ese", "reprodúcelo", "dale al primero", "pon el primer resultado", "toca el primero", "quiero el primero");
        varias("[{\"tipo\":\"elegir\",\"n\":2}]", "pon el segundo", "abre el segundo resultado", "el segundo", "pon el 2");
        es("busca juegos de carros en la Play Store y abre el primero", "[{\"tipo\":\"buscar\",\"texto\":\"juegos de carros\",\"donde\":\"play store\"},{\"tipo\":\"elegir\",\"n\":1}]");
        es("busca gatos en YouTube, pon el primero y sube el volumen", "[{\"tipo\":\"buscar\",\"texto\":\"gatos\",\"donde\":\"youtube\"},{\"tipo\":\"elegir\",\"n\":1},{\"tipo\":\"volumen\",\"direccion\":\"subir\"}]");
        es("siguiente", "[{\"tipo\":\"media\",\"tecla\":\"siguiente\"}]");
        // Como habla la gente: muletillas, cortesías, verbos en otra forma, nombres mal dictados y «no, mejor…»
        es("oye nexa eh me puedes abrir yutub y buscar querer querernos y poner el primer video porfa", "[{\"tipo\":\"abrir_app\",\"app\":\"YouTube\"},{\"tipo\":\"buscar\",\"texto\":\"querer querernos\"},{\"tipo\":\"elegir\",\"n\":1}]");
        es("quiero que abras WhatsApp y le escribas a mamá que ya voy", "[{\"tipo\":\"whatsapp\",\"contacto\":\"mamá\",\"app\":\"whatsapp\",\"texto\":\"ya voy\"}]");
        es("llama a mamá, no, mejor a papá", "[{\"tipo\":\"llamar\",\"contacto\":\"papá\"}]");
        es("abre WhatsApp, no, mejor abre Telegram", "[{\"tipo\":\"abrir_app\",\"app\":\"Telegram\"}]");
        es("pon Soda Stereo en espotifai", "[{\"tipo\":\"musica\",\"texto\":\"Soda Stereo\",\"app\":\"spotify\"}]");
        es("necesito llamar a mi mamá", "[{\"tipo\":\"llamar\",\"contacto\":\"mamá\"}]");
        es("bueno pues bájale al brillo ya", BAJA_B);
        es("¿me haces el favor de apagar la pantalla?", "[{\"tipo\":\"bloquear\"}]");
        es("dile a mamá que ya voy", "[{\"tipo\":\"whatsapp\",\"contacto\":\"mamá\",\"texto\":\"ya voy\"}]");
        es("busca Lurveta en gugul", "[{\"tipo\":\"buscar\",\"texto\":\"Lurveta\",\"donde\":\"google\"}]");
        ok("«no, mejor» se reconoce como corrección", Ordenes.dudosa("llama a mamá, no, mejor a papá") && !Ordenes.dudosa("no veo nada") && !Ordenes.dudosa("pon mejor música"));
        varias("[{\"tipo\":\"pantalla\",\"modo\":\"describir\"}]", "qué estoy viendo en la pantalla", "qué es lo que estoy viendo", "dime qué estoy viendo", "qué estoy viendo en el celular", "nexa, ¿qué estoy viendo ahora?", "qué es lo que tengo en la pantalla");
        // Alarmas y avisos por tiempo, como los dice la gente
        varias("[{\"tipo\":\"alarma\",\"hora\":\"6\",\"minuto\":\"0\"}]", "programa una alarma a las 6 am", "programe una alarma a las 6 am", "pon una alarma a las 6 de la mañana", "alarma a las 6 am", "pon una alarma a las seis de la mañana",
            "despiértame a las 6", "Nexa, quiero que me pongas una alarma a las 6 a.m.", "ponme la alarma para las 6 de la mañana porfa", "levántame a las seis");
        varias("[{\"tipo\":\"alarma\",\"hora\":\"5\",\"minuto\":\"30\",\"duda\":\"1\"}]", "pon la alarma pa las 5 y media", "alarma a las 5:30", "pon alarma 5 30", "ponme una alarma a las cinco y treinta");
        es("pon una alarma a las 3 pm", "[{\"tipo\":\"alarma\",\"hora\":\"15\",\"minuto\":\"0\"}]");
        es("alarma a la una y media de la tarde", "[{\"tipo\":\"alarma\",\"hora\":\"13\",\"minuto\":\"30\"}]");
        es("pon una alarma a las 7 menos cuarto de la mañana", "[{\"tipo\":\"alarma\",\"hora\":\"6\",\"minuto\":\"45\"}]");
        es("alarma a las 12 de la noche", "[{\"tipo\":\"alarma\",\"hora\":\"0\",\"minuto\":\"0\"}]");
        es("alarma a las 12 del día", "[{\"tipo\":\"alarma\",\"hora\":\"12\",\"minuto\":\"0\"}]");
        es("pon una alarma a las 15:30", "[{\"tipo\":\"alarma\",\"hora\":\"15\",\"minuto\":\"30\"}]");
        es("pon una alarma para mañana a las 6", "[{\"tipo\":\"alarma\",\"hora\":\"6\",\"minuto\":\"0\",\"manana\":\"1\"}]");
        es("pon la alarma a las 25", "[{\"tipo\":\"decir\",\"texto\":\"No entendí esa hora para la alarma\"}]");
        varias("[{\"tipo\":\"temporizador\",\"segundos\":\"3600\"}]", "avísame cuando pase una hora", "avisame en una hora", "quiero que me avises cuando pase una hora", "ponme un temporizador de una hora", "avísame dentro de una hora",
            "en una hora me avisas", "pon una alarma en una hora", "recuérdame en una hora", "avísame cuando pasen 60 minutos");
        es("avísame en media hora", "[{\"tipo\":\"temporizador\",\"segundos\":\"1800\"}]");
        es("avísame cuando pase hora y media", "[{\"tipo\":\"temporizador\",\"segundos\":\"5400\"}]");
        es("avísame en dos horas y quince minutos", "[{\"tipo\":\"temporizador\",\"segundos\":\"8100\"}]");
        es("avísame en veinticinco minutos", "[{\"tipo\":\"temporizador\",\"segundos\":\"1500\"}]");
        es("que me avises en un cuarto de hora", "[{\"tipo\":\"temporizador\",\"segundos\":\"900\"}]");
        es("cuenta 10 minutos", "[{\"tipo\":\"temporizador\",\"segundos\":\"600\"}]");
        es("temporizador de 90 segundos", "[{\"tipo\":\"temporizador\",\"segundos\":\"90\"}]");
        es("despiértame en 8 horas", "[{\"tipo\":\"temporizador\",\"segundos\":\"28800\"}]");
        es("programa una alarma para las 6 am y avísame cuando pase una hora", "[{\"tipo\":\"alarma\",\"hora\":\"6\",\"minuto\":\"0\"},{\"tipo\":\"temporizador\",\"segundos\":\"3600\"}]");
        // Un recordatorio con texto no es un aviso por tiempo: desde la 0.5 es un recordatorio (pruebas/RecordatoriosPrueba.java)
        ok("un recordatorio con texto no se vuelve temporizador", "[{\"tipo\":\"recordatorio\",\"texto\":\"sacar la ropa\",\"en_segundos\":3600}]".equals(Ordenes.entender("recuérdame en una hora que tengo que sacar la ropa")) && Ordenes.entender("avísame cuando llegue mamá") == null && Ordenes.entender("cuenta hasta diez") == null);
        ok("números dichos con palabras", Ordenes.numero("veinticinco") == 25 && Ordenes.numero("treinta y cinco") == 35 && Ordenes.numero("una") == 1 && Ordenes.numero("dieciseis") == 16 && Ordenes.numero("45") == 45 && Ordenes.numero("muchos") == -1);
        ok("duraciones", Ordenes.duracion("media hora") == 1800 && Ordenes.duracion("hora y media") == 5400 && Ordenes.duracion("un minuto y medio") == 90 && Ordenes.duracion("2 horas 30 minutos") == 9000 && Ordenes.duracion("minutos") == -1 && Ordenes.duracion("30 horas") == -1);
        // Sin «de la mañana» ni «de la tarde», la alarma es la próxima vez que el reloj marque esa hora
        ok("«a las 3» dicho a la 1 de la tarde es a las 3 de la tarde", Ordenes.horaProxima(3, 0, 13 * 60) == 15);
        ok("«a las 3» dicho a las 5 de la tarde es a las 3 de la madrugada", Ordenes.horaProxima(3, 0, 17 * 60) == 3);
        ok("«a las 7» dicho a las 6:50 de la mañana es a las 7 de la mañana", Ordenes.horaProxima(7, 0, 6 * 60 + 50) == 7);
        ok("«a las 12» dicho a las 10 de la noche es medianoche", Ordenes.horaProxima(12, 0, 22 * 60) == 0);
        ok("«a las 12» dicho a las 9 de la mañana es mediodía", Ordenes.horaProxima(12, 0, 9 * 60) == 12);
        ok("la hora se dice completa", "las 3:00 de la tarde".equals(Ordenes.horaDicha(15, 0)) && "la 1:05 de la madrugada".equals(Ordenes.horaDicha(1, 5)) && "las 12:00 del mediodía".equals(Ordenes.horaDicha(12, 0)) && "las 12:30 de la noche".equals(Ordenes.horaDicha(0, 30)) && "las 6:00 de la mañana".equals(Ordenes.horaDicha(6, 0)));
        ok("la duración se dice sin abreviar", "10 minutos".equals(Ordenes.duracionDicha(600)) && "1 hora".equals(Ordenes.duracionDicha(3600)) && "1 hora y 30 minutos".equals(Ordenes.duracionDicha(5400)) && "45 segundos".equals(Ordenes.duracionDicha(45)) && "2 horas, 15 minutos y 1 segundo".equals(Ordenes.duracionDicha(8101)));
        es("cuánto me queda de pila", "[{\"tipo\":\"info\",\"que\":\"bateria\"}]");
        es("quiero oír vallenato", "[{\"tipo\":\"musica\",\"texto\":\"vallenato\"}]");
        varias("[{\"tipo\":\"media\",\"tecla\":\"anterior\"}]", "devuelve la canción", "regresa a la canción anterior", "la de antes");
        // 0.5: «¿dónde estoy?» ya es el sitio donde está la persona, no la pantalla; la pantalla se pregunta de las otras formas
        varias("[{\"tipo\":\"ubicacion\"}]", "¿dónde estoy?", "nexa, dime dónde estoy", "en qué barrio estoy", "cuál es mi ubicación", "en qué dirección estoy");
        varias("[{\"tipo\":\"pantalla\",\"modo\":\"describir\"}]", "dónde quedé", "dónde estoy metido", "en qué app estoy");
        varias("[{\"tipo\":\"navegar\",\"destino\":\"la casa\"}]", "llévame a la casa", "nexa llévame a la casa por favor", "cómo llego a la casa", "quiero ir a la casa");
        // De usted y con el pronombre pegado: «ábrame», «búsqueme», «márquele», «llévame»
        es("ábrame la cámara", "[{\"tipo\":\"abrir_app\",\"app\":\"cámara\"}]");
        es("búsqueme recetas de arepas en yutub", "[{\"tipo\":\"buscar\",\"texto\":\"recetas de arepas\",\"donde\":\"youtube\"}]");
        es("necesito que me marques a mi mamá", "[{\"tipo\":\"llamar\",\"contacto\":\"mamá\"}]");
        varias("[{\"tipo\":\"inicio\"}]", "llévame al inicio", "vete al inicio", "sal al inicio");
        varias("[{\"tipo\":\"media\",\"tecla\":\"siguiente\"}]", "pásame a la otra canción", "pasa la otra", "la que sigue", "otra canción");
        varias("[{\"tipo\":\"info\",\"que\":\"hora\"}]", "qué hora tenés", "qué hora tiene");
        es("cuánta batería me queda ahí", "[{\"tipo\":\"info\",\"que\":\"bateria\"}]");
        es("préndeme la linterna un momentico", "[{\"tipo\":\"linterna\",\"estado\":\"encender\"}]");
        varias("[{\"tipo\":\"pantalla\",\"modo\":\"leer\"}]", "oye, ¿qué dice ahí en la pantalla?", "léeme eso que salió");
        es("tómale una captura a eso", "[{\"tipo\":\"captura\"}]");
        // Punto 44 (su reporte del 23 dic): pedir la cámara para un billete o para mirar algo nunca describe la pantalla
        es("abre la cámara para ver un billete", "[{\"tipo\":\"camara\",\"modo\":\"billete\"}]");
        es("mira con la cámara qué billete tengo", "[{\"tipo\":\"camara\",\"modo\":\"billete\"}]");
        // Su reporte del 23 dic (punto 44): «cuando digo mira no funciona». Con «mira» y algo a la mano, o un objeto, es la cámara
        es("mira esto", "[{\"tipo\":\"camara\",\"modo\":\"frente\",\"pregunta\":\"mira esto\"}]");
        es("mira esto que tengo", "[{\"tipo\":\"camara\",\"modo\":\"frente\",\"pregunta\":\"mira esto que tengo\"}]");
        es("mira lo que tengo", "[{\"tipo\":\"camara\",\"modo\":\"frente\",\"pregunta\":\"mira lo que tengo\"}]");
        es("mira aquí", "[{\"tipo\":\"camara\",\"modo\":\"frente\",\"pregunta\":\"mira aquí\"}]");
        es("mira esta moneda", "[{\"tipo\":\"camara\",\"modo\":\"frente\",\"pregunta\":\"mira esta moneda\"}]");
        es("qué moneda es esta", "[{\"tipo\":\"camara\",\"modo\":\"frente\",\"pregunta\":\"qué moneda es esta\"}]");
        es("cuánto suman estas monedas", "[{\"tipo\":\"camara\",\"modo\":\"frente\",\"pregunta\":\"cuánto suman estas monedas\"}]");
        es("mira esta pastilla", "[{\"tipo\":\"camara\",\"modo\":\"frente\",\"pregunta\":\"mira esta pastilla\"}]");
        es("mira qué es esto", "[{\"tipo\":\"camara\",\"modo\":\"frente\",\"pregunta\":\"mira qué es esto\"}]");
        es("mira lo que te muestro", "[{\"tipo\":\"camara\",\"modo\":\"frente\",\"pregunta\":\"mira lo que te muestro\"}]");
        es("mira bien esto", "[{\"tipo\":\"camara\",\"modo\":\"frente\",\"pregunta\":\"mira bien esto\"}]");
        // «Y este», «otra vez»: lo mismo que la última vez (la cámara, solo si fue lo último; si no, el plan de siempre)
        varias("[{\"tipo\":\"mirar\",\"modo\":\"otra\"}]", "y este", "y esta", "y ahora", "mira otra vez", "y este otro", "y este qué es", "mira de nuevo");
        // «¿Qué es esto?» o «mira» solos: la cámara si está delante o se acaba de usar; si no, pregunta «¿Miro por la cámara o la pantalla?»
        varias("[{\"tipo\":\"mirar\",\"modo\":\"duda\"}]", "mira", "qué es esto", "qué es eso", "y esto qué es", "¿qué es esto?");
        // 0.6, punto 32: el tono del alma por voz; «la serie» no es «seria»
        varias("[{\"tipo\":\"tono\",\"modo\":\"seria\"}]", "más seria", "ponte seria", "habla más seria por favor", "al grano", "sin adornos");
        varias("[{\"tipo\":\"tono\",\"modo\":\"tierna\"}]", "más tierna", "sé más tierna", "vuelve a ser tierna", "más cariñosa");
        es("ponme la serie de netflix", "[{\"tipo\":\"musica\",\"texto\":\"la serie de netflix\"}]");
        // 0.6, pantallas 2-5 y 3-4: lo aprendido de cada persona, por voz
        es("olvida que a mamita le hablo de tú", "[{\"tipo\":\"olvidar\",\"que\":\"trato\",\"contacto\":\"mamita\"}]");
        es("olvida por cuál app le escribo a nati", "[{\"tipo\":\"olvidar\",\"que\":\"app\",\"contacto\":\"nati\"}]");
        varias("[{\"tipo\":\"aprendido\"}]", "qué has aprendido de mí", "qué sabes de mí", "qué aprendiste de mí");
        // «Mira» con la pantalla dicha es la pantalla
        varias("[{\"tipo\":\"pantalla\",\"modo\":\"describir\"}]", "mira mi pantalla", "mira este chat", "mira lo que hay en la pantalla", "mira la pantalla", "mira esta página");
        // Un billete que no es dinero en la mano no abre la cámara; y «mira» en otras órdenes sigue como antes
        es("pásame el billete de lotería de mamá", null);
        es("dame el billete de avión", null);
        es("mira el mensaje de mamá", null);
        es("mira qué hora es", "[{\"tipo\":\"info\",\"que\":\"hora\"}]");
        es("mira este billete", "[{\"tipo\":\"camara\",\"modo\":\"billete\"}]");
        es("mira si este billete es falso", "[{\"tipo\":\"decir\",\"texto\":\"No puedo saber si un billete es auténtico: solo leo de cuánto es. Si quieres, pregúntame «¿de cuánto es este billete?».\"}]");

        es("ayúdame con este billete", "[{\"tipo\":\"camara\",\"modo\":\"billete\"}]");
        es("abre la cámara y mira qué tengo al frente", "[{\"tipo\":\"camara\",\"modo\":\"frente\"}]");
        es("lee este papel con la cámara", "[{\"tipo\":\"camara\",\"modo\":\"leer\"}]");
        es("dile a mamita que ya tengo el billete", "[{\"tipo\":\"whatsapp\",\"contacto\":\"mamita\",\"texto\":\"ya tengo el billete\"}]");
                ok("tomar una foto no es una captura de pantalla", "[{\"tipo\":\"foto\"}]".equals(Ordenes.entender("tómale foto a esto")));   // 0.6: ahora es la cámara (antes no se entendía)
        // Con la pantalla apagada: «prende el celular» y lo que siga
        varias("[{\"tipo\":\"despertar\"}]", "prende el celular", "enciende la pantalla", "prende la pantalla", "desbloquea el celular", "desbloquea el teléfono", "despierta el celular", "enciende el teléfono", "Nexa, prende el celular");
        es("prende el celular y abre TikTok", "[{\"tipo\":\"despertar\"},{\"tipo\":\"abrir_app\",\"app\":\"TikTok\"}]");
        es("prende la linterna", "[{\"tipo\":\"linterna\",\"estado\":\"encender\"}]");
        es("bloquea la pantalla", "[{\"tipo\":\"bloquear\"}]");
        // El PIN dictado se entiende dentro del teléfono
        ok("PIN dicho con palabras", "1234".equals(Ordenes.digitos("uno dos tres cuatro")));
        ok("PIN dicho con números", "1234".equals(Ordenes.digitos("12 34")) && "908172".equals(Ordenes.digitos("9 0 8 1 7 2")));
        ok("PIN dentro de una frase", "4071".equals(Ordenes.digitos("mi pin es cuatro cero siete uno")));
        ok("muy pocos dígitos no son un PIN", Ordenes.digitos("uno dos").isEmpty() && Ordenes.digitos("hola").isEmpty() && Ordenes.digitos("").isEmpty() && Ordenes.digitos(null).isEmpty());
        // 0.6.1: «dile a Nati que se apure»: el «que» se queda si sigue una orden (así sale «Apúrate»); si no, se quita
        ok("«escríbele a nati que se apure» deja «que se apure»", Ordenes.entender("escríbele a nati que se apure").contains("\"texto\":\"que se apure\""));
        ok("«dile a mamita que me llame» deja «que me llame»", Ordenes.entender("dile a mamita que me llame").contains("\"texto\":\"que me llame\""));
        ok("«dile a mamita que ya voy» queda «ya voy»", Ordenes.entender("dile a mamita que ya voy").contains("\"texto\":\"ya voy\""));
        ok("«escríbele a juan que llego tarde» queda «llego tarde»", Ordenes.entender("escríbele a juan que llego tarde").contains("\"texto\":\"llego tarde\""));
        ok("…y «que se apure» se escribe «Apúrate»", "Apúrate".equals(Redaccion.recado("que se apure", "tu").texto));
        // 0.6.1: el registro corto de la escucha, para mandarlo cuando «nexa» no la despierta
        for (String f : new String[] { "copia el registro de la escucha", "cópiame el registro del oído", "pásame el registro de la escucha", "dame el diario de la escucha", "copia el historial del micrófono" })
            ok("«" + f + "» copia el registro de la escucha", "[{\"tipo\":\"diario_escucha\"}]".equals(Ordenes.entender(f)));
        for (String[] x : new String[][] { { "escribele a nati ya voy", "nati", "ya voy" }, { "mandale a mamita ya llegue", "mamita", "ya llegué" }, { "dile a juan david ya llegué", "juan david", "ya llegué" }, { "mandale un mensaje a nati hola como estas", "nati", "hola como estas" }, { "dile a nati no puedo ir", "nati", "no puedo ir" }, { "todos los dias a las 6 de la tarde escribele a nati ya voy", "nati", "ya voy" } }) {
            String r = String.valueOf(Ordenes.entender(x[0])).replace("\\", ""); ok("sin «que»: " + x[0] + " → " + r, r.contains("\"contacto\":\"" + x[1] + "\",\"texto\":\"" + x[2] + "\"")); }
        System.out.println(bien + " bien · " + mal + " mal");
        System.exit(mal == 0 ? 0 : 1);
    }
}
