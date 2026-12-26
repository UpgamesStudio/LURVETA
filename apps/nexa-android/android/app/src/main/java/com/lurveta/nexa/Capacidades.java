package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

// La ÚNICA lista de lo que esta versión de Nexa sabe hacer en el teléfono. De aquí sale lo que responde a
// «¿qué puedes hacer?» (en voz y en el chat) y la ayuda de la app: al agregar una orden, se agrega aquí una línea
// y nada más queda desactualizado. Java puro para poder probarlo sin Android: pruebas/CapacidadesPrueba.java.
final class Capacidades {
    private Capacidades() {}

    static final class C {
        final String clave, requiere, voz, texto, ejemplos;
        /** @param requiere "" si siempre está; o el permiso sin el cual no funciona: contactos, llamadas, archivos, sesion */
        C(String clave, String requiere, String voz, String texto, String ejemplos) { this.clave = clave; this.requiere = requiere; this.voz = voz; this.texto = texto; this.ejemplos = ejemplos; }
    }

    static final C[] TODAS = {
        new C("apps", "", "abrir apps y sitios", "Abrir apps y sitios", "abre WhatsApp · abre Lurveta · entra a YouTube"),
        new C("buscar", "", "buscar en internet", "Buscar en Google, YouTube, TikTok, Spotify, Maps y la Play Store", "busca arepas en Google · busca Soda Stereo en YouTube"),
        new C("musica", "", "poner música y videos", "Poner música y videos", "pon Soda Stereo en Spotify · pausa · siguiente"),
        new C("chat", "contactos", "escribir por WhatsApp", "Abrir un chat o mandar un WhatsApp", "entra al chat de mamá · dile a mamá por WhatsApp que ya voy"),
        new C("mensajes", "notificaciones", "leerte los mensajes de WhatsApp y responder", "Leerte los mensajes de WhatsApp y WhatsApp Business, y responderlos", "léeme los mensajes · ¿quién me escribió? · respóndele que ya voy"),
        new C("cuido", "notificaciones", "leerte códigos y notar estafas", "Leerte los códigos que te mandan, solo con el celular desbloqueado, y decirte si un mensaje tiene señales de estafa", "¿qué código me llegó? · ¿esto es una estafa?"),
        new C("recordatorios", "", "recordarte cosas y citas", "Guardar recordatorios y citas, avisarte a su hora y decirte qué tienes pendiente", "mañana a las 3 tengo que entregar una tarea, recuérdamelo · el 24 de cada mes recuérdame pagar la luz · ya la pagué · ¿qué tengo mañana?"),
        new C("dia", "", "armarte el día", "Armarte el día: junto lo que ya tiene hora y le busco hueco a tus pendientes, sin mover nada hasta que digas «sí»", "¿cómo me organizo hoy? · anota de pendiente entregar la portada · ¿dónde me cabe ir al banco?"),
        new C("gusto", "", "", "Cambiar cómo me veo y de qué te hablo en el mensaje del día: filosofía, ánimo, naturaleza o ciencia", "ponte en ámbar · ponte como siempre · hoy háblame de ciencia · ya no más de ánimo"),
        new C("rutinas", "", "hacer rutinas", "Hacer varias cosas con una frase, como «buenas noches», o yo sola cuando pase algo: al despertar, con los audífonos, en el carro, al llegar a un lugar o a una hora", "buenas noches · cuando diga modo clase, silencia y baja el brillo · cuando conecte los audífonos, pon mi música · ¿qué rutinas tengo?"),
        new C("ubicacion", "ubicacion", "decirte dónde estás", "Decirte dónde estás, guardar tus lugares y abrir la ruta a un sitio", "¿dónde estoy? · mi casa es aquí · llévame a la casa"),
        new C("camara", "camara", "leer billetes y papeles", "Decirte de cuánto es un billete, leerte un papel y contarte qué tienes al frente", "¿de cuánto es este billete? · léeme este papel · ¿qué tengo al frente?"),
        new C("llamar", "contactos", "llamar", "Llamar a un contacto", "llama a mamá · cuelga"),
        new C("contestar", "llamadas", "contestar llamadas por voz", "Decirte quién llama y contestar por voz", "cuando suene: «sí, contesta» o «no»"),
        new C("niveles", "", "cambiar brillo y volumen", "Cambiar el brillo y el volumen", "sube el brillo · más bajito · silencio · brillo al 40"),
        new C("lectura", "", "agrandar la letra", "Hacerme más fácil de leer: Lectura clara y letra más grande", "no veo bien · letra más grande · sube el contraste · letra normal"),
        new C("telefono", "", "decirte la batería y la hora", "Decirte la batería, la hora y la conexión; linterna, wifi, alarmas y temporizador", "¿cuánta batería tengo? · prende la linterna · pon una alarma a las 7"),
        new C("emergencia", "", "pedir ayuda en una emergencia", "Pedir ayuda: llamar a tus contactos de emergencia y escribirles con tu ubicación", "nexa, ayuda · agrega a mamá como contacto de emergencia · prueba de emergencia"),
        new C("pantalla", "", "leer o traducir tu pantalla", "Describir, leer o traducir lo que hay en la pantalla", "describe mi pantalla · lee la pantalla · traduce la pantalla"),
        new C("bloquear", "", "apagar la pantalla", "Apagar la pantalla, tomar una captura, o apagar el celular si me lo confirmas", "apaga la pantalla · toma una captura · apaga el celular"),
        new C("pasos", "", "usar otras apps", "Moverme por otras apps paso a paso", "abre WhatsApp, toca Buscar, escribe hola"),
        new C("guia", "", "llevarte paso a paso", "Decirte qué hacer en la pantalla que tienes y llevarte de a un paso", "¿qué hago aquí? · enséñame a cambiar la foto de perfil · no entiendo esta pantalla"),
        new C("publicar", "archivos", "publicar en Lurveta", "Publicar en Lurveta un archivo del teléfono", "publica musica.apk en Lurveta"),
        new C("lurveta", "sesion", "ayudarte en Lurveta", "Decirte los números de tus publicaciones, leer y responder comentarios y mensajes de Lurveta, avisarte, buscar y ayudarte a publicar", "¿cómo va mi última publicación? · ¿qué me comentaron? · ayúdame a publicar · busca juegos de carros en Lurveta"),
    };

    private static final C SIN_SOLAS = new C("rutinas", "", "hacer rutinas", "Hacer varias cosas con una frase, como «buenas noches»", "buenas noches · cuando diga modo clase, silencia y baja el brillo · ¿qué rutinas tengo?");
    private static volatile boolean sinSolas, sinDia, sinGusto;
    /** Lo que el servidor todavía no enciende (solo pasa en la pública): no se cuenta entre lo que sabe hacer. */
    static void sin(boolean solas, boolean dia, boolean gusto) { sinSolas = solas; sinDia = dia; sinGusto = gusto; }
    private static List<C> todas() {
        List<C> l = new ArrayList<>();
        for (C c : TODAS) if (!(sinDia && c.clave.equals("dia") || sinGusto && c.clave.equals("gusto"))) l.add(sinSolas && c.clave.equals("rutinas") ? SIN_SOLAS : c);
        return l;
    }

    private static String nombre(String permiso) {
        switch (permiso) {
            case "contactos": return "Contactos";
            case "llamadas": return "Teléfono";
            case "notificaciones": return "el acceso a las notificaciones";
            case "camara": return "el permiso de la cámara";
            case "ubicacion": return "el permiso de ubicación";
            case "archivos": return "acceso a los archivos";
            case "sesion": return "iniciar sesión en Lurveta";
            default: return permiso;
        }
    }

    private static String junta(List<String> l) {
        if (l.isEmpty()) return "";
        if (l.size() == 1) return l.get(0);
        String ult = l.get(l.size() - 1);
        return String.join(", ", l.subList(0, l.size() - 1)) + (ult.matches("(?i)^h?i.*") ? " e " : " y ") + ult;
    }

    /** Lo que se dice en voz alta: una frase, solo con lo que está activo. `faltan`: permisos que no están dados. */
    static String dicho(Collection<String> faltan) {
        List<String> si = new ArrayList<>(), no = new ArrayList<>();
        for (C c : todas()) if (c.requiere.isEmpty() || !faltan.contains(c.requiere)) { if (!c.voz.isEmpty()) si.add(c.voz); } else if (!no.contains(nombre(c.requiere))) no.add(nombre(c.requiere));
        return "En tu celular puedo " + junta(si) + "." + (no.isEmpty() ? "" : " Haría más cosas si me permites " + junta(no) + ".") + " Di «ejemplos» y te digo cómo pedirlo.";
    }

    /** Unas pocas frases de ejemplo, para oírlas. */
    static String ejemplosDichos(Collection<String> faltan) {
        List<String> f = new ArrayList<>();
        for (C c : todas()) if ((c.requiere.isEmpty() || !faltan.contains(c.requiere)) && f.size() < 7 && !c.clave.equals("contestar") && !c.clave.equals("pasos")) f.add("«" + c.ejemplos.split(" · ")[0] + "»");
        return "Por ejemplo: " + junta(f) + ".";
    }

    /** La lista completa, para leerla en el chat de la app (Markdown sencillo). */
    static String lista(Collection<String> faltan) {
        StringBuilder b = new StringBuilder("Esto es lo que hago en tu celular:\n");
        List<String> no = new ArrayList<>();
        for (C c : todas()) {
            if (!c.requiere.isEmpty() && faltan.contains(c.requiere)) { no.add(c.texto + " (falta " + nombre(c.requiere) + ")"); continue; }
            b.append("\n- **").append(c.texto).append("**: ").append(c.ejemplos);
        }
        if (!no.isEmpty()) { b.append("\n\nCon un permiso más también puedo:\n"); for (String n : no) b.append("\n- ").append(n); }
        b.append("\n\nLo que no esté en esta lista lo intento paso a paso, y me detengo antes de enviar o cambiar algo que no pediste.");
        return b.toString();
    }

    /** Las órdenes de ejemplo, una línea por capacidad (la ayuda de la app). */
    static String ayuda() {
        StringBuilder b = new StringBuilder();
        for (C c : todas()) if (!c.clave.equals("contestar")) b.append(b.length() == 0 ? "" : "\n").append("- ").append(c.ejemplos.replace(" · ", ", "));
        return b.toString();
    }
}
