package com.lurveta.nexa;

/** 0.7: las órdenes de siempre, dichas de usted, con cortesía o con el porqué. Ninguna puede adivinar en plata ni cambiar un recado. */
public class DeUstedPrueba {
    static int bien, mal;
    static void da(String f, String esperado) { String r = String.valueOf(Ordenes.entender(f)); if (esperado.equals("null") ? r.equals("null") : r.contains(esperado)) bien++; else { mal++; System.out.println("  ✗ «" + f + "» → " + r + " (esperaba " + esperado + ")"); } }
    static void tipo(String t, String... fs) { for (String f : fs) da(f, "\"tipo\":\"" + t + "\""); }
    public static void main(String[] a) {
        tipo("abrir_app", "nexa hágame el favor y me abre el guasap", "ábrame el WhatsApp", "me abre Facebook", "¿me puede abrir la cámara?", "quiero abrir WhatsApp", "sería tan amable de abrir Spotify", "por favor me abre TikTok", "oiga ábrame YouTube");
        da("oye ponme reggaeton en spotify y subele bastante", "\"tipo\":\"volumen\",\"direccion\":\"subir\""); da("ábrame WhatsApp y me sube el volumen", "\"tipo\":\"volumen\"");
        tipo("linterna", "préndame la linterna", "me prende la linterna", "hágame el favor y me prende la linterna", "apágueme la linterna", "prenda la linterna que no veo", "¿me puedes prender la linterna?");
        da("préndame la linterna que no veo", "\"estado\":\"encender\""); da("apágueme la linterna que ya vi", "\"tipo\":\"linterna\"");
        for (String f : new String[] { "parce súbale a eso que no se oye", "súbale al volumen", "me sube el volumen", "dele volumen", "súbele que no oigo", "dele más volumen", "súbame el volumen porfa" }) da(f, "\"tipo\":\"volumen\",\"direccion\":\"subir\"");
        for (String f : new String[] { "bájele a esa bulla", "bájele al volumen", "bájele que está muy duro", "me baja el volumen", "bájame el volumen que estoy en misa" }) da(f, "\"tipo\":\"volumen\",\"direccion\":\"bajar\"");
        for (String f : new String[] { "póngalo en silencio", "déjame el celular en silencio que estoy en misa", "silencie el celular", "quítele el volumen" }) da(f, "\"nivel\":\"0\"");
        for (String f : new String[] { "bájele el brillo que me duele la cabeza", "esa pantalla está muy clara bájale", "la pantalla está muy brillante" }) da(f, "\"tipo\":\"brillo\",\"direccion\":\"bajar\"");
        da("la pantalla está muy oscura", "\"tipo\":\"brillo\",\"direccion\":\"subir\"");
        for (String f : new String[] { "ya páremela esa canción", "ya paramela esa cancion", "páusela", "pare la música", "páreme esa bulla" }) da(f, "\"tecla\":\"pausa\"");
        for (String f : new String[] { "pásela", "cámbiela", "cámbieme esa canción", "la siguiente canción" }) da(f, "\"tecla\":\"siguiente\"");
        for (String f : new String[] { "siga la canción", "siga con la música", "sigue la canción" }) da(f, "\"tecla\":\"play\"");
        for (String f : new String[] { "me llama a mi mamá", "sería tan amable de llamar a mi mamá", "llame a mi mamá", "hágame el favor y llama a mi mamá" }) da(f, "\"contacto\":\"mamá\"");
        for (String f : new String[] { "llámeme a Nati", "necesito llamar a Nati", "llama a Nati que estoy en misa", "¿puede llamar a Nati?" }) da(f, "\"tipo\":\"llamar\",\"contacto\":\"Nati\"");
        tipo("info", "me regala la hora", "¿me da la hora?", "dígame la hora"); tipo("atras", "devuélvase", "vuelva atrás"); tipo("mensajes", "léame los mensajes", "¿me puede leer los mensajes?"); tipo("agenda", "dígame qué tengo hoy");
        tipo("alarma", "despiérteme a las 5", "póngame una alarma a las 6"); tipo("recordatorio", "recuérdeme mañana pagar la luz"); tipo("musica", "póngame música", "me pone música de Diomedes"); tipo("ajuste", "conecte el wifi", "apague el bluetooth");
        da("apágame el teléfono que me voy a dormir", "\"modo\":\"apagar\""); da("apague la pantalla", "\"tipo\":\"bloquear\"");
        // Lo que se le dice a alguien queda con sus palabras, aunque lleve un «que me voy…»
        da("dígale a Nati que ya voy", "\"texto\":\"ya voy\""); da("dile a Nati que me voy a dormir", "\"texto\":\"me voy a dormir\""); da("escríbale a mamá que ya voy que estoy en misa", "\"texto\":\"ya voy que estoy en misa\""); da("dígale a Juan que me prende la linterna", "\"texto\":\"");
        // Lo automático, con la acción de usted
        for (String f : new String[] { "cuando llegue a la casa préndame el wifi", "cuando llegue a la casa préndeme el wifi", "al llegar a la casa préndame el wifi", "cuando salga de la casa apágueme el wifi", "cuando llegue a la oficina silencie el celular", "cuando llegue a la casa póngame música", "apenas me suba al carro me pone música", "cuando me acueste silencie el celular", "todos los días a las 6 dígame qué tengo hoy" }) da(f, "\"tipo\":\"auto_crear\"");
        da("cuando llegue a la casa préndame el wifi", "\"cuando\":\"llega:casa\""); da("cuando llegue a la calle 80 silencia el celular", "calle 80"); da("cuando llegue a la plaza de Suba silencia el celular", "suba");
        da("cancelé la factura de la luz", "recordatorio_hecho"); { String r = String.valueOf(Ordenes.entender("cancele la alarma")); if (r.contains("recordatorio_hecho")) { mal++; System.out.println("  ✗ cancele la alarma → " + r); } else bien++; }
        tipo("recordatorio_quitar", "quíteme el recordatorio de pagar la luz"); tipo("temporizador", "póngame un temporizador de 10 minutos"); tipo("captura", "tome un pantallazo"); tipo("camara", "mire a ver qué hay al frente", "léame este papel", "dígame de cuánto es este billete"); tipo("emergencia", "ayuda llame a mi mamá"); tipo("responder", "respóndale que ya voy"); tipo("navegar", "lléveme a la casa");
        da("abre los ajustes del celular", "\"app\":\"ajustes\""); da("ábrame la configuración de mi teléfono", "\"app\":\"configuración\""); da("abre la galería del celular", "\"app\":\"galería\""); da("me abre la calculadora del cel", "\"app\":\"calculadora\"");
        // Ni plata ni borrar por adivinar
        for (String f : new String[] { "páguele a Juan que ya me cobró", "mándele cinco mil a Nati", "borre todo eso", "borra los mensajes que ya no quiero", "bórreme esas fotos", "quiero un amigo", "me gustaría viajar", "usted qué opina de la vida", "me llama la atención la filosofía", "me escribe Nati todos los días", "me manda Nati un beso", "me pone triste", "me pone nervioso el examen", "me recuerda a mi abuela", "me da miedo", "me da pena", "me dice mi mamá que coma", "me quita el sueño", "me sube la presión", "me baja la nota", "me pasa siempre", "me para la policía", "me cambia la vida", "me apaga las ganas", "me abre los ojos", "me toma del pelo", "me cierra la puerta", "me despierta el perro", "me lleva la corriente", "me cuenta un chiste", "me parece bien" }) da(f, "null");
        System.out.println("De usted: " + bien + " bien · " + mal + " mal"); if (mal > 0) System.exit(1);
    }
}
