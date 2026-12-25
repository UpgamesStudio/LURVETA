package com.lurveta.nexa;

// Los límites de la versión pública (Limites.java), sin Android:
//   javac -d /tmp/lim $J/Parecido.java $J/Limites.java pruebas/LimitesPrueba.java && java -Dfile.encoding=UTF-8 -cp /tmp/lim com.lurveta.nexa.LimitesPrueba
public class LimitesPrueba {
    static int bien = 0, mal = 0;
    static void es(String que, Object o, Object e) { if (String.valueOf(o).equals(String.valueOf(e))) bien++; else { mal++; System.out.println("  ✗ " + que + " → «" + o + "» (esperado «" + e + "»)"); } }
    static void clase(String esperado, String... textos) { for (String t : textos) { es("clase(" + t + ")", Limites.clase(t, "", "", "com.x"), esperado); es("clase desc(" + t + ")", Limites.clase("", t, "", "com.x"), esperado); } }

    public static void main(String[] a) {
        // ── Botones: qué cobra, qué borra, qué publica y qué instala ──
        clase("pagar", "Pagar", "PAGAR $ 35.000", "Comprar", "Comprar ahora", "Buy now", "Finalizar compra", "Confirmar pedido", "Realizar pedido", "Hacer pedido", "Confirmar el pago", "Ir a pagar", "Continuar al pago", "Transferir", "Enviar dinero", "Recargar", "Donar",
            "Place your order", "Suscribirme", "Suscribirse por $ 19.900", "Obtener por US$ 4,99", "$ 9.900", "US$4.99", "Renovar", "Empezar prueba gratis", "Start free trial", "Confirmar reserva");
        clase("borrar", "Eliminar", "Eliminar chat", "Borrar todo", "Delete", "Vaciar papelera", "Mover a la papelera", "Desinstalar", "Restablecer datos de fábrica", "Eliminar para todos", "Quitar cuenta");
        clase("publicar", "Publicar", "Post", "Tu historia", "Compartir ahora", "Añadir a tu historia", "Comentar", "Iniciar directo", "Enviar reseña");
        clase("instalar", "Instalar", "Install", "Obtener", "Instalar de todos modos");
        // Lo demás sigue libre: moverse, abrir, buscar, escribir
        clase("", "Chats", "Buscar", "Atrás", "Enviar", "Compartir", "Mensaje", "Ajustes", "Mis pedidos", "Compras", "Métodos de pago", "Historial de compras", "Posts", "Comentarios", "Publicaciones", "Papelera", "Apps instaladas", "Actualizar", "Agregar al carrito",
            "Suscripciones", "Suscribirse", "Me gusta", "Seguir", "Reproducir", "Aceptar", "Pago de Juan", "Descargar", "Pay per view explicado en este video largo que no es un botón sino un título", "3:45 p. m.", "42", "");
        es("ícono de pagar", Limites.clase("", "", "com.x:id/pay_button", "com.x"), "pagar"); es("ícono de borrar", Limites.clase("", "", "com.x:id/delete", "com.x"), "borrar"); es("ícono cualquiera", Limites.clase("", "", "com.x:id/menu", "com.x"), "");
        // ── Permisos: ese toque es de la persona ──
        for (String t : new String[] { "Permitir", "Mientras la app se usa", "No permitir", "" }) es("permiso del sistema «" + t + "»", Limites.clase(t, "", "", "com.google.android.permissioncontroller"), "permiso");
        es("instalador", Limites.clase("Instalar", "", "", "com.google.android.packageinstaller"), "permiso"); es("accesibilidad", Limites.clase("Usar Nexa", "", "", "com.android.settings"), "permiso"); es("fuente desconocida", Limites.clase("Permitir de esta fuente", "", "", "com.android.settings"), "permiso");
        es("Ajustes normal", Limites.clase("Pantalla", "", "", "com.android.settings"), ""); es("Bluetooth", Limites.clase("Bluetooth", "", "", "com.android.settings"), ""); es("permitir en otra app", Limites.clase("Permitir", "", "", "com.whatsapp"), "");
        // ── Un «sí» de verdad ──
        for (String t : new String[] { "sí", "Si", "sí, hazlo", "dale", "dale pues", "hágale", "claro", "claro que sí", "de una", "listo", "ok", "sisas", "confirmo", "adelante", "bueno, dale", "sí señora", "obvio", "orale", "vale", "sale", "eso", "pues sí", "tócalo", "sí por favor" }) es("sí(" + t + ")", Limites.si(t), true);
        for (String t : new String[] { "", null, "no", "no, espera", "sí, no, espera", "todavía no", "nada", "mejor no", "para", "cancela", "qué dijiste", "cuánto cuesta", "mamá ven", "ni se te ocurra", "silencio", "y si llueve", "dejalo así" }) es("no(" + t + ")", Limites.si(t), false);
        // ── A quién nombró la persona ──
        es("nombró a Laura", Limites.loNombro("dile a Laura que ya voy", "Laura Gómez"), true); es("nombró a mamá", Limites.loNombro("escríbele a mi mamá que llego tarde", "Mamá"), true); es("no nombró a Pedro", Limites.loNombro("lee el mensaje de Laura y respóndele", "Pedro Ruiz"), false);
        es("la pantalla pide otro número", Limites.loNombro("lee este correo", "Soporte del banco"), false); es("sin contacto", Limites.loNombro("lee este correo", ""), false); es("artículos no cuentan", Limites.loNombro("abre los ajustes del celular", "Los del trabajo"), false);
        // ── El tope de los mensajes ──
        long T = 1_800_000_000_000L; String e = "";
        for (int i = 0; i < 8; i++) { es("mensaje " + (i + 1) + " del minuto", Limites.tope(e, T + i, "Laura", "hola " + i), "null"); e = Limites.anotar(e, T + i, "Laura", "hola " + i); }
        es("el noveno espera", Limites.tope(e, T + 9, "Laura", "otra cosa") != null, true); es("al minuto ya sale", Limites.tope(e, T + 61000, "Laura", "otra cosa"), "null");
        e = ""; for (int i = 0; i < 5; i++) e = Limites.anotar(e, T + i * 20000L, "persona " + i, "¡Compra ya, 50 % de descuento!");
        es("el mismo texto a la sexta persona", String.valueOf(Limites.tope(e, T + 120000, "persona 9", "compra ya, 50 % de descuento")).contains("mismo mensaje ya salió para 5"), true); es("otro texto a la sexta sí", Limites.tope(e, T + 120000, "persona 9", "hola, ¿cómo vas?"), "null"); es("«ok» a muchos sí", Limites.tope(e, T + 120000, "persona 9", "ok"), "null");
        es("a quien ya se lo envió, sí", Limites.tope(e, T + 120000, "persona 1", "¡Compra ya, 50 % de descuento!"), "null"); es("a la hora se libera", Limites.tope(e, T + 3700000L, "persona 9", "¡Compra ya, 50 % de descuento!"), "null");
        e = ""; for (int i = 0; i < 15; i++) e = Limites.anotar(e, T + i * 20000L, "p" + i, "hola p" + i);
        es("persona 16 en la hora", String.valueOf(Limites.tope(e, T + 400000, "nueva", "hola")).contains("15 personas"), true); es("una de las 15 sí", Limites.tope(e, T + 400000, "p3", "hola"), "null");
        e = ""; for (int i = 0; i < 80; i++) e = Limites.anotar(e, T + i * 30000L, "Laura", "m" + i); es("80 en la hora", String.valueOf(Limites.tope(e, T + 80 * 30000L, "Laura", "x")).contains("80"), true);
        e = ""; for (int i = 0; i < 300; i++) e = Limites.anotar(e, T + i * 240000L, "Laura", "m" + i); es("300 en el día", String.valueOf(Limites.tope(e, T + 300 * 240000L, "Laura", "x")).contains("300"), true); es("al otro día sí", Limites.tope(e, T + 2 * 86400000L + 3600000L, "Laura", "x"), "null");
        es("un estado dañado no rompe", Limites.tope("a,b;;1,2;x", T, "Laura", "hola"), "null"); es("no guarda nombres ni textos", Limites.anotar("", T, "Laura", "hola").matches("[\\d,;-]+"), true);
        // ── «Borra todo lo que sabes de mí», como lo dice la gente ──
        for (String t : new String[] { "borra todo lo que sabes de mí", "bórralo todo lo que sabes de mi", "borre todo lo que sabe de mí", "borra lo que sabes de mí", "olvida todo lo que sabes de mí", "elimina mis datos", "borra mis datos", "borra todos mis datos", "quiero que borres mis datos", "puedes borrar mi información", "elimina toda mi información por favor",
            "borra todo lo mío", "borre todo lo mio", "olvídate de todo lo que sabes de mí", "bórrame todo lo que tienes guardado de mí", "quita todo lo que guardaste de mí", "borra mi historial", "borra mi historial contigo", "limpia mi historial con nexa", "borra nuestras conversaciones", "elimina lo que hemos hablado", "haz borrón y cuenta nueva con todo lo que sabes de mí", "borra todo lo que has guardado sobre mí", "olvida lo que sabes de mi", "necesito que elimines mis datos personales",
            "borra mis datos de una vez", "borra tu memoria de mí", "borra todo lo que tenés mío", "elimina todo lo que conoces de mí para siempre", "saca mis datos de aquí", "por favor borra mis datos porfa", "bota todo lo que sabes de mí" }) {
            es("pideBorrarLoMio(" + t + ")", Limites.pideBorrarLoMio(t), true); es("orden(" + t + ")", String.valueOf(Ordenes.entender(t)).contains("borrar_datos"), true); }
        for (String t : new String[] { "olvida eso", "olvida lo de mamá", "apaga los datos móviles", "borra los datos móviles", "borra el recordatorio de mañana", "borra mi historial de chrome", "borra la rutina buenas noches", "elimina el chat de Juan", "borra todo", "qué sabes de mí", "borra mis fotos", "quita la alarma", "dile a Nati que borre mis datos del grupo de la oficina", "borra el lugar casa" }) es("no es borrar lo mío(" + t + ")", Limites.pideBorrarLoMio(t), false);
        es("la pregunta", Limites.pregunta("pagar", "Comprar", "Play Store"), "¿Toco «Comprar» en Play Store? Eso puede cobrarte. Dime sí o no."); es("sin nombre", Limites.pregunta("borrar", "", ""), "¿Toco ese botón? Eso borra, y quizá no se pueda recuperar. Dime sí o no.");
        // ── Claves dictadas: se tapan antes de salir del teléfono ──
        String[][] s = { { "mi clave del wifi es Gato2024", "mi clave del wifi es " + Limites.TAPADO }, { "el PIN es 4 8 2 1", "el PIN es " + Limites.TAPADO }, { "contraseña: hola123", "contraseña: " + Limites.TAPADO }, { "mi pin 4821", "mi pin " + Limites.TAPADO },
            { "código de verificación 482913", "código de verificación " + Limites.TAPADO }, { "la tarjeta 4111 1111 1111 1111 vence pronto", "la tarjeta " + Limites.TARJETA + " vence pronto" }, { "la contraseña de mi correo es perrito99", "la contraseña de mi correo es " + Limites.TAPADO } };
        for (String[] x : s) es("tapar(" + x[0] + ")", Limites.tapar(x[0]), x[1]);
        for (String t : new String[] { "la clave es practicar", "mi contraseña es muy larga", "¿cómo cambio mi contraseña?", "llama al 3001234567", "la guía 1234567890123456 no llegó", "el código postal es 110111", "olvidé la clave", "", "la clave del éxito es la constancia" }) es("no tapa(" + t + ")", Limites.tapar(t), t);
        es("null", Limites.tapar(null), "");
        System.out.println("Límites de la versión pública: " + bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
