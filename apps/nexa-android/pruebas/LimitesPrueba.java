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
        for (String t : new String[] { "", null, "no", "no, espera", "sí, no, espera", "todavía no", "nada", "mejor no", "para", "cancela", "qué dijiste", "cuánto cuesta", "mamá ven", "ni se te ocurra", "silencio", "y si llueve", "dejalo así", "listo, olvídalo", "ok, olvídalo", "sí, cancélala", "bueno, quítala", "dale, páralo", "listo déjela", "sí, suéltalo", "sí, espérate", "ok, déjalo", "sí pero cancélalo", "dale, detenlo", "sí, olvídate" }) es("no(" + t + ")", Limites.si(t), false);
        // ── Pagar, borrar, publicar e instalar: un «listo» o un «bueno» también cierran la hoja, así que no bastan ──
        for (String c : new String[] { "pagar", "borrar", "publicar", "instalar" }) {
            for (String x : new String[] { "sí", "sí, hazlo", "dale", "dale pues", "hágale", "claro que sí", "de una", "ok", "sisas", "confirmo", "adelante", "bueno, dale", "listo, dale", "tócalo", "sí por favor", "sí señora" }) es("sí claro " + c + "(" + x + ")", Limites.siClaro(c, x), true);
            for (String x : new String[] { "listo", "bueno", "eso", "cierto", "bueno, listo", "listo, olvídalo", "ok, olvídalo", "sí, cancélala", "sí, pero espera", "", null, "no", "listo gracias" }) es("no basta " + c + "(" + x + ")", Limites.siClaro(c, x), false);
        }
        es("sí, cómpralo", Limites.siClaro("pagar", "sí, cómpralo"), true); es("págalo", Limites.siClaro("pagar", "págalo"), true); es("bórralo", Limites.siClaro("borrar", "bórralo"), true); es("publícala", Limites.siClaro("publicar", "sí, publícala ya"), true); es("instálala", Limites.siClaro("instalar", "instálala"), true);
        es("comprar y dice bórralo", Limites.siClaro("pagar", "sí, bórralo"), false); es("borrar y dice cómpralo", Limites.siClaro("borrar", "dale, cómpralo"), false); es("a quién: mándaselo", Limites.siClaro("a quién", "sí, mándaselo"), true);
        // ── Frenar una emergencia: solo un «no» corto y claro ──
        for (String x : new String[] { "no", "no, no", "no fui yo", "cancela", "cancélalo", "falsa alarma", "no llames", "no llames a nadie", "fue un video", "no, era la televisión", "no gracias", "nada", "no era para ti" }) es("frena(" + x + ")", Limites.frenaEmergencia(x), true);
        for (String x : new String[] { "no puedo respirar", "no puedo moverme", "me están robando, no puedo salir", "ayuda no puedo respirar", "no me dejes sola", "no aguanto más", "nada me calma", "para, me duele", "no, sí, ayuda", "", null, "sí", "ayúdame", "no sé qué me pasa", "se cayó mi papá y no responde", "no cancele", "me pegaron" }) es("no frena(" + x + ")", Limites.frenaEmergencia(x), false);
        // ── Botones con otras palabras, con dibujo o en inglés ──
        clase("pagar", "🛒 Comprar", "✓ Pagar", "→ Pagar ahora", "Compra con 1 clic", "Compra rápida", "Usar mi tarjeta", "Pagar $ 35.000 con la tarjeta terminada en 4821 y recibir el pedido mañana en la tarde");
        clase("publicar", "Publicar comentario", "Publicar foto", "Publicar video", "Post comment", "Repost", "Retwittear", "Upload", "Share post", "📷 Publicar", "Subir foto", "Publicar de todos modos");
        clase("borrar", "Quitar", "Remove", "Descartar", "🗑 Eliminar");
        clase("", "Subir volumen", "Subir", "Post de Laura", "Publicado ayer", "Compra segura", "Quitarse el maquillaje", "Uploads");
        es("Instagram: Compartir", Limites.claseSegun("Compartir", "", "Nueva publicación Escribe un pie de foto… Etiquetar personas Agregar ubicación Compartir"), "publicar"); es("Share en inglés", Limites.claseSegun("Share", "", "New post Write a caption... Tag people Share"), "publicar"); es("Siguiente en un reel", Limites.claseSegun("Compartir", "", "Nuevo reel Quién puede ver esto Todos"), "publicar");
        es("Compartir en una foto de la galería", Limites.claseSegun("Compartir", "", "Compartir Editar Eliminar 25 de diciembre"), ""); es("Listo con teclado", Limites.claseSegun("Listo", "", "Editar alarma 7:00 Listo"), "");
        // ── Códigos con letras y claves sin «es» ──
        es("código con letras", Limites.tapar("Tu código es A7K2P9 y vence en 5 minutos").contains("A7K2P9"), false); es("código con letras antes", Limites.tapar("G7H2K9 es tu código de acceso").contains("G7H2K9"), false); es("clave sin es", Limites.tapar("la contraseña Firulais2020").contains("Firulais2020"), false); es("clave del wifi", Limites.tapar("anota la clave del wifi casa1234").contains("casa1234"), false);
        es("código en otro mensaje", Limites.tapar("482913", Limites.codigos("Te mando el código | 482913 | ")).contains("482913"), false); es("un modelo no es código", Limites.tapar("me gusta el celular CPH2591"), "me gusta el celular CPH2591"); es("la contraseña sola", Limites.tapar("olvidé la contraseña del correo"), "olvidé la contraseña del correo");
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
        // Lo que encontró la revisión del 25 de diciembre: se escapaba el resto de la clave
        for (String[] y : new String[][] { { "Tu código es 482913", "482913" }, { "el código es 4829", "4829" }, { "G-482913 es tu código de verificación", "482913" }, { "482 913 es tu código de WhatsApp", "482 913" }, { "mi clave es el 1234", "1234" }, { "mi contraseña es mi perro Firulais 2020", "perro|Firulais|2020" }, { "mi clave es uno dos tres cuatro", "dos|tres|cuatro" },
            { "la clave del wifi es Casa Azul 2024", "Casa|Azul|2024" }, { "el pin es cuarenta y ocho veintiuno tres", "cuarenta|veintiuno" }, { "código 4829", "4829" }, { "mi pin es el número 4821 no se te olvide", "4821" }, { "Bancolombia: tu clave dinámica es 739201. Vence en 5 minutos", "739201" }, { "Usa 55012 como código de acceso", "55012" }, { "contraseña = Luna de miel", "Luna|miel" }, { "la clave era 9 9 1 2", "9 9 1 2" } })
            for (String z : y[1].split("\\|")) es("no queda «" + z + "» de: " + y[0], Limites.tapar(y[0]).contains(z), false);
        for (String y : new String[] { "mi clave es Gato2024 y dile a mamá que ya voy" }) es("la otra orden se queda", Limites.tapar(y).endsWith("y dile a mamá que ya voy") && !Limites.tapar(y).contains("Gato"), true);
        for (String y : new String[] { "el código es bueno", "son 56000 pesos", "me piden un pin de 4 dígitos", "¿cuál es el código postal de Bogotá? 110111", "la clave es practicar todos los días", "pon una alarma a las 6:30", "el código de barras no pasa", "la clave de sol", "tu pedido 48291 va en camino", "nací en el año 2005", "mi mamá tiene 3 gatos" }) es("no tapa(" + y + ")", Limites.tapar(y), y);
        // En la pantalla la palabra y el número pueden ir en dos piezas distintas
        java.util.Set<String> cod = Limites.codigos("Tu código de acceso | 482913 | Vence en 5 minutos | Saldo $ 35.000");
        es("código en otra pieza", Limites.tapar("482913", cod), Limites.TAPADO); es("el resto de la pantalla queda", Limites.tapar("Saldo $ 35.000", cod), "Saldo $ 35.000"); es("sin código no hay nada que tapar", Limites.codigos("Llega a las 8 con 4 personas").isEmpty(), true);
        // ── Botones que llevan la palabra adentro, y los que no dicen qué hacen ──
        clase("pagar", "Confirmar y pagar", "Confirma y paga", "Confirm and pay", "Revisar y pagar", "Tramitar pedido", "Reservar ahora", "Sí, comprar", "Suscríbete por $ 9.900", "Compra ya", "Desliza para pagar");
        clase("borrar", "Sí, eliminar", "Aceptar y borrar"); clase("instalar", "Instalar app", "Sí, instalar"); clase("publicar", "Publicar ahora");
        clase("", "Amor y paz", "Tú y yo", "Pizza y pasta", "Ir a mis pedidos", "Ver compra", "Reservas", "Confirmar", "Continuar");
        String cobro = "Viaje a casa | Total $ 18.500 | Visa 4242", borra = "¿Quieres eliminar este chat? No se puede deshacer | Cancelar", nada = "Bienvenido | Elige tu idioma";
        for (String y : new String[] { "Confirmar", "Aceptar", "Sí", "Continuar", "Confirmar UberX", "Suscribirse", "Solicitar", "Siguiente" }) { es("con precio a la vista «" + y + "»", Limites.claseSegun(y, "", cobro), "pagar"); es("sin nada «" + y + "»", Limites.claseSegun(y, "", nada), ""); }
        es("con «Comprar» y precio a la vista", Limites.claseSegun("Confirmar", "", "Musicor Pro. $ 12.900. Comprar. Eliminar chat. Seguir leyendo."), "pagar"); es("un precio suelto no basta", Limites.claseSegun("Aceptar", "", "Noticias. El dólar está a $ 3.900. Usamos cookies."), ""); es("aceptar un borrado", Limites.claseSegun("Aceptar", "", borra), "borrar"); es("«Chats» no", Limites.claseSegun("Chats", "", cobro), ""); es("«Juan» no", Limites.claseSegun("Juan Pérez", "", cobro), ""); es("«Continuar viendo» no", Limites.claseSegun("Continuar viendo", "", cobro), "");
        // ── Un «sí» no es cualquier frase que empiece parecido ──
        for (String y : new String[] { "eso es mentira", "bueno a ver qué dice", "listo ya voy", "ok google", "si llama tu papá", "claro el cielo está claro", "dale volumen", "bueno mijo la comida está lista", "vale mil pesos", "sale mañana" }) es("no es un sí(" + y + ")", Limites.si(y), false);
        for (String y : new String[] { "sí, cómpralo", "sí envíalo", "dale, bórrala", "sí, sí", "claro, hazlo", "sí quiero", "ok, hágale", "sí, estoy seguro", "listo, dale", "sí nexa" }) es("sí es un sí(" + y + ")", Limites.si(y), true);
        // ── En las gafas no se escribe un código ──
        for (String g : new String[] { "Te llegó un código de Nequi, por mensaje de texto: 4, 8, 2, 9, 1, 3. No se lo dictes a nadie, ni al banco.", "4, 8, 2, 9, 1, 3. Otra vez: 4, 8, 2, 9, 1, 3.", "Tu código es 482913", "A, 7, K, 2, P, 9. Otra vez: A, 7, K, 2, P, 9.", "mi clave es 4821", "la tarjeta 4111 1111 1111 1111" })
            es("en otra pantalla no va: " + g + " → " + Limites.enOtraPantalla(g), String.valueOf(Limites.enOtraPantalla(g).matches("(?s).*(?:4, 8|482|A, 7|4821|4111).*")), "false");
        for (String g : new String[] { "Son las 9:30 a. m.", "Te quedan 2 pagos: mañana, Railway; y el 30 de diciembre, arriendo.", "Llamando a Mamita", "Tienes 3, uno de Nati, 1 de Juan", "" }) es("lo demás va igual", Limites.enOtraPantalla(g), g);
        es("sin texto no falla", Limites.enOtraPantalla(null), "");

        // ── «Claro que no» no es un sí ──
        for (String[] x : new String[][] { { "claro que no", "no" }, { "ok, no la publiques", "no la publiques" }, { "si, espera", "no espera" }, { "si, pero cambiale el titulo", "cambiale el titulo" }, { "si, pero no coincide", "no coincide" }, { "listo, no las pases", "no las pases" }, { "dale, mejor no", "no mejor no" }, { "bueno, todavia no", "no todavia no" }, { "si si no", "no" }, { "por supuesto que no", "no" }, { "si pero mandalo ya", "mandalo ya" }, { "si, pero", "no" },
            { "claro que si", "claro que si" }, { "si", "si" }, { "dale", "dale" }, { "listo para manana", "listo para manana" }, { "si, por favor", "si, por favor" }, { "si, nada mas", "no nada mas" }, { "ok, a las 4", "ok, a las 4" }, { "no", "no" }, { "", "" }, { "si senor", "si senor" }, { "ya la puse", "ya la puse" }, { "si, manana a las 4", "si, manana a las 4" }, { "esta bien", "esta bien" }, { "bueno, luego", "no luego" } }) es("de verdad: " + x[0], Limites.deVerdad(x[0]), x[1]);
        for (String y : new String[] { "claro que no", "ok no la publiques", "sí espera", "listo", "no", "ahora no", "cambiale el titulo" }) es("no publica con: " + y, Limites.siClaro("publicar", Limites.deVerdad(y)), false);
        for (String y : new String[] { "sí", "si publicala", "dale", "claro que sí", "sí, por favor", "hágale" }) es("sí publica con: " + y, Limites.siClaro("publicar", Limites.deVerdad(y)), true);
        // ── Un texto larguísimo no la demora ──
        for (String x : new String[] { "1", "1 ", "1,", "1.", "uno ", "mil ", "a", "A1", " ", "clave ", "clave es a ", "1-", "1234 ", "código ", "$1" }) {
            StringBuilder b = new StringBuilder("mi clave es "); while (b.length() < 5000) b.append(x); String largo = b + "x"; final long t0 = System.nanoTime();
            Thread h = new Thread(null, () -> { Limites.tapar(largo); Limites.codigos(largo); Limites.enOtraPantalla(largo); Limites.llevaClave(largo); Limites.claseSegun(largo, "", largo); Avisos.urgente(largo); Estafas.mirar(largo, false); Codigos.hallar("", largo); }, "largo", 1L << 29);      // el Java de escritorio lee con la pila; Android no
            h.start(); try { h.join(20000); } catch (InterruptedException corte) { /* sigue */ }
            long ms = (System.nanoTime() - t0) / 1000000; es("5000 letras de «" + x.trim() + "» en menos de cuatro segundos (" + ms + " ms)", ms < 4000, true);
        }
        es("un número entero se lee de una sola forma", Limites.unaForma(), true);
        es("un número larguísimo tras «mi clave es» también se tapa", Limites.tapar("mi clave es 12345678901234567890123456789012345").contains("1234567890"), false);
        es("números y palabras mezclados", Limites.tapar("mi clave es 48 veinte 19 y 3"), "mi clave es " + Limites.TAPADO);
        System.out.println("Límites de la versión pública: " + bien + " bien · " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
