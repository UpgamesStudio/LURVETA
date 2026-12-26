package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Los límites de la versión pública de Nexa (los aprobó el dueño el 25 de diciembre de 2026). La versión de prueba no los usa.
 * Aquí solo están las reglas, sin Android, para probarlas solas (pruebas/LimitesPrueba.java). Dónde se aplican: ManosNexa.
 *
 *  · Pagar, borrar, publicar o instalar: siempre con un «sí» en ese momento, aunque la orden ya lo dijera.
 *  · Los permisos y las instalaciones: el último toque lo da la persona, nunca Nexa.
 *  · Los mensajes salen sin tantas preguntas, pero hay un tope contra el correo basura.
 *  · Las claves que alguien dicta se tapan antes de salir del teléfono.
 *  · Las órdenes las da la persona: lo que diga una pantalla o un mensaje no hace que Nexa le escriba o llame a alguien.
 */
final class Limites {
    private Limites() {}

    // ── Qué hace un botón ───────────────────────────────────────────────────────
    private static final String FIN = "(?![a-z0-9]).*";
    private static final Pattern PAGA = Pattern.compile("^(?:pagar|paga ahora|pay|comprar|compra (?:ahora|ya|rapida|con|en un|express|inmediata)|buy|purchase|(?:usar|use) (?:mi|esta|la|my|this) (?:tarjeta|card)|transferir|transfer|girar|recargar|donar|donate|apostar|dar propina|enviar (?:dinero|plata|pago)|send money"
        + "|(?:finalizar|confirmar|completar|realizar|hacer|terminar) (?:la |el |mi |tu )?(?:compra|pago|pedido|orden|reserva|suscripcion|transferencia)|(?:confirm|complete|place) (?:purchase|payment|order)|place your order"
        + "|pedir ahora|order now|(?:ir a|continuar (?:al|con el)|proceder al) pag\\w+|checkout|suscribirme|suscribirse por|suscribirte por|renovar|contratar|(?:empezar|iniciar|comenzar) (?:la )?prueba|start (?:free )?trial|reservar y pagar)" + FIN);
    private static final Pattern PRECIO = Pattern.compile("^(?:(?:comprar|pagar|obtener|suscribir\\w*|pedir|buy|pay|get|desde|por) .*)?(?:us ?\\$|cop|usd|mxn|ars|clp|pen|\\$|s/) ?\\d[\\d.,]*(?: ?(?:cop|usd|/ ?mes|al mes))?$");
    private static final Pattern BORRA = Pattern.compile("^(?:eliminar|borrar|delete|erase|vaciar|empty|mover a (?:la )?papelera|move to trash|restablecer|formatear|factory reset|desinstalar|uninstall|remove|quitar|descartar|discard|cerrar cuenta|eliminar para)" + FIN);
    private static final Pattern PUBLICA = Pattern.compile("^(?:publicar (?:mi |el |la |un |una |tu )?(?:comentario|foto|video|historia|reel|estado|post|publicacion|respuesta|anuncio|todo|igual|de todos modos|sin titulo)s?|post (?:comment|reply|now|it|story|video|photo)|share (?:post|story|reel|photo|video|to story)|repost|repostear|republicar|retweet|retwittear|retuitear|upload|subir (?:foto|video|historia|reel|archivo|ahora|publicacion)s?|publicar|postear|post|tweet|twittear|tuitear|publish|compartir (?:ahora|historia|en (?:tu|mi) historia)|share now|tu historia|your story|anadir a (?:tu|mi) historia|add to (?:your )?story|transmitir|iniciar directo|go live|comentar|enviar (?:comentario|resena|opinion)|publicar (?:resena|ahora|ya|en .+)|(?:si|ok|yes) (?:publicar|publish|post))$");
    private static final Pattern INSTALA = Pattern.compile("^(?:instalar|install|obtener|instalar (?:de todos modos|app|la app|aplicacion|la aplicacion|ahora|juego|el juego)|install (?:anyway|app|now)|(?:si|ok|yes) (?:instalar|install))$");
    // La misma palabra más adentro: «Confirmar y pagar», «Sí, comprar», «Revisar y pagar», «Tramitar pedido», «Reservar ahora»
    private static final Pattern PAGA_DENTRO = Pattern.compile("^(?:[a-z]+ ){0,3}(?:y|and|e|&|si|yes|ok|o|or|continue to|review and) (?:pagar|pague|paga|pay|comprar|compra|buy|pedir|order|transferir|transfer|suscribir\\w*|subscribe|reservar|book|donar|donate|renovar|contratar)(?![a-z]).*"
        + "|^(?:tramitar|enviar|procesar|pasar|cerrar|submit|send|review) (?:el |la |mi |tu |your )?(?:pedido|orden de compra|compra|order|payment)(?![a-z]).*|^(?:reservar ahora|reserve now|book now|suscribete (?:por|ahora)|subscribe (?:now|for)|(?:pide|compra|paga|reserva) (?:ahora|ya|aqui))(?![a-z]).*"
        + "|^(?:desliza|deslizar|swipe|toca|manten presionado) (?:para |to )(?:pagar|comprar|confirmar|pay|buy).*");
    private static final Pattern BORRA_DENTRO = Pattern.compile("^(?:[a-z]+ ){0,3}(?:y|and|si|yes|ok) (?:eliminar|elimina|borrar|borra|delete|erase|desinstalar|uninstall)(?![a-z]).*");
    // Un «Confirmar» o un «Continuar» no dice qué hace: lo dice lo que hay en la pantalla
    private static final Pattern GENERICO = Pattern.compile("^(?:confirmar|confirma|confirm|aceptar|acepto|accept|agree|si|yes|ok|okay|continuar|continue|siguiente|next|listo|done|finalizar|finish|terminar|proceder|proceed|enviar|submit|solicitar|request|suscribirse|suscribete|subscribe|reservar|book|unirse|unirme|join|obtener|empezar|start|activar)(?: (?!como|en|de|leyendo|viendo|chats?)[a-z0-9 ]{1,24})?$");
    private static final Pattern HAY_PRECIO = Pattern.compile("(?:us ?\\$|r\\$|\\$|€|s/|\\b(?:cop|usd|mxn|ars|clp|pen|brl|eur)\\b) ?\\d|(?<!\\d)\\d[\\d.,]* ?(?:cop|usd|mxn|ars|clp|pen|brl|pesos|soles|dolares|euros)\\b");
    private static final Pattern HAY_COBRO = Pattern.compile("\\b(?:total|subtotal|comprar|compralo|carrito|anadir al carro|suscribirte|gratis despues|prueba gratis|pagar|pago|cobro|cobrar|cobraremos|tarjeta|compra|pedido|reserva|suscripcion|tarifa|viaje|plan|al mes|mensual|mensuales|payment|checkout|order|purchase|per month|card)\\b");
    private static final Pattern PREGUNTA_BORRAR = Pattern.compile("(?:¿|\\b(?:quieres|deseas|seguro|do you want|are you sure)\\b)[^?]{0,60}\\b(?:eliminar|borrar|vaciar|desinstalar|restablecer|delete|erase|uninstall|remove)\\b|\\bno se (?:puede|podra) (?:deshacer|recuperar)|cannot be undone|\\b(?:se eliminara|se borrara|sera eliminad[oa])");
    private static final Pattern PREGUNTA_PUBLICAR = Pattern.compile("(?:¿|\\b(?:quieres|deseas)\\b)[^?]{0,60}\\b(?:publicar|compartir|transmitir)\\b");
    /**
     * Un botón que no dice qué hace («Confirmar», «Continuar», «Suscribirse»): qué haría, según lo que hay a la vista. "" si nada
     * en la pantalla habla de cobrar, borrar o publicar.
     */
    static String claseSegun(String texto, String desc, String pantalla) {
        String t = llano(texto), d = llano(desc);
        String e = t.isEmpty() ? d : t;
        boolean comparte = COMPARTE.matcher(e).matches();
        if (!GENERICO.matcher(e).matches() && !comparte) return "";
        String p = pantalla == null ? "" : java.text.Normalizer.normalize(pantalla, java.text.Normalizer.Form.NFD).replaceAll("\\p{M}+", "").toLowerCase(java.util.Locale.ROOT).replaceAll("\\s+", " ");
        if (comparte && ARMANDO.matcher(p).find()) return "publicar";
        if (!GENERICO.matcher(e).matches()) return "";
        if (PREGUNTA_BORRAR.matcher(p).find()) return "borrar";
        if (HAY_PRECIO.matcher(p).find() && HAY_COBRO.matcher(p).find()) return "pagar";
        return PREGUNTA_PUBLICAR.matcher(p).find() ? "publicar" : "";
    }
    // «Compartir», «Subir» o «Siguiente» publican cuando lo que hay a la vista es una publicación a medio armar
    private static final Pattern COMPARTE = Pattern.compile("^(?:compartir|comparte|share|subir|sube|listo|done|enviar|send|confirmar|ok|continuar|next|siguiente|finalizar)(?: [a-z0-9 ]{1,20})?$");
    private static final Pattern ARMANDO = Pattern.compile("\\b(?:escribe (?:un )?(?:pie de foto|texto|una leyenda|una descripcion)|(?:write|add) (?:a )?(?:caption|description)|nueva publicacion|nuevo reel|nuevo post|crear publicacion|new (?:post|reel)|create post|agrega(?:r)? (?:una )?(?:descripcion|leyenda|ubicacion)|describe tu (?:publicacion|video|post)|describe your (?:post|video)|quien puede ver|who can (?:view|see|watch)|etiquetar personas|tag people|tambien compartir en|also share|que estas pensando|what'?s on your mind|que esta pasando|what'?s happening)\\b");
    // Pantallas de Android donde el último toque es de la persona
    private static final Pattern DE_PERMISOS = Pattern.compile("permissioncontroller|packageinstaller|\\.permission\\b");
    private static final Pattern PERMITE = Pattern.compile("^(?:permitir|allow|conceder|autorizar|activar|aceptar|accept|si|yes|ok|usar nexa|use nexa|nexa|permitir acceso|permitir de esta fuente|allow from this source|permitir (?:el )?acceso a (?:las )?notificaciones|mientras (?:la app )?se usa|solo esta vez|while using the app|only this time)$");

    /**
     * Qué clase de cosa haría tocar esto: "pagar", "borrar", "publicar", "instalar", "permiso" (ese toque es de la persona) o ""
     * (moverse, abrir, buscar: libre).
     */
    static String clase(String texto, String desc, String id, String paquete) {
        String pk = paquete == null ? "" : paquete.toLowerCase(java.util.Locale.ROOT);
        String[] es = { llano(texto), llano(desc) };
        if (DE_PERMISOS.matcher(pk).find()) return "permiso";
        String i = id == null ? "" : id.toLowerCase(java.util.Locale.ROOT).replaceFirst(".*/", "");
        for (String e : es) {
            e = e.replaceFirst("^[^a-z0-9$]+", "");                 // «🛒 Comprar», «✓ Pagar»: el dibujo no cambia lo que hace
            if (e.isEmpty()) continue;
            // Un rótulo largo casi siempre es un título; si empieza como un botón de pagar y trae el precio, sí es el botón
            if (e.length() > 60) { if (PAGA.matcher(e).matches() && HAY_PRECIO.matcher(e).find()) return "pagar"; continue; }
            if (pk.contains("settings") && PERMITE.matcher(e).matches()) return "permiso";
            if (PAGA.matcher(e).matches() || PRECIO.matcher(e).matches() || PAGA_DENTRO.matcher(e).matches()) return "pagar";
            if (BORRA.matcher(e).matches() || BORRA_DENTRO.matcher(e).matches()) return "borrar";
            if (PUBLICA.matcher(e).matches()) return "publicar";
            if (INSTALA.matcher(e).matches()) return "instalar";
        }
        // Solo un ícono: por cómo lo llama la app
        if (es[0].isEmpty() && es[1].isEmpty()) {
            if (i.matches(".*(?:pay_|_pay|payment|purchase|checkout|buy_).*")) return "pagar";
            if (i.matches(".*(?:delete|trash|remove).*")) return "borrar";
        }
        return "";
    }

    /** Qué puede pasar al tocarlo, para la hoja y la voz. */
    static String efecto(String clase) {
        switch (clase) {
            case "pagar": return "Eso puede cobrarte";
            case "borrar": return "Eso borra, y quizá no se pueda recuperar";
            case "publicar": return "Otros podrán verlo";
            case "instalar": return "Eso instala una app";
            default: return "";
        }
    }
    /** La pregunta en voz alta antes de tocarlo. En la hoja va «¿Toco «Comprar»?», dónde y qué. */
    static String pregunta(String clase, String nombre, String app) {
        String e = efecto(clase);
        return titulo(nombre).replaceFirst("\\?$", "") + (app == null || app.isEmpty() ? "" : " en " + app) + "? " + (e.isEmpty() ? "" : e + ". ") + "Dime sí o no.";
    }
    static String titulo(String nombre) { return "¿Toco " + (nombre == null || nombre.trim().isEmpty() ? "ese botón" : "«" + nombre.trim() + "»") + "?"; }
    static final String PERMISO_TUYO = "Ese permiso lo das tú. Te dejé la pantalla abierta: toca «Permitir» si quieres.";

    private static final Pattern NO = Pattern.compile(".*\\b(?:no|nada|esper\\w*|par[ae](?:lo|la|los|las|r|le|te|n)?|cancel\\w*|det[ei]\\w*|alto|dej[aeo]\\w*|olvid\\w*|quit\\w*|suelt\\w*|basta|atras|salir|cierra\\w*|me equivoque|jamas|nunca)\\b.*");
    // Los verbos que confirman, y ninguno más: «sí, olvídalo» o «sí, cancélala» no son un sí
    private static final String VERBO = "(?:haz|hag[ae]|compr[ae]|pag(?:a|ue)|borr[ae]|elimin[ae]|publi(?:ca|que)|post[ea]e?|instal[ae]|desinstal[ae]|to(?:ca|que)|envi[ae]|mand[ae]|llam[ae]|vaci[ae]|sub[ae]|pid[ae]|renuev[ae]|reserv[ae]|transfi[ea]r[ae]|contrat[ae]|don[ae]|compart[ae]|acept[ae]|confirm[ae]|abr[ae]|pon|ponga|lee|lea|di|diga|escrib[ae])(?:me|se|te|nos)?(?:lo|la|le|los|las|les)";
    private static final Pattern SI = Pattern.compile("^(?:(?:ay|pues|bueno|ok|listo|claro que|que|aja|ajam|si|dale|ya) )*(?:si|sip|sisas|claro|dale|hagale|hazlo|de una|listo|ok|okay|bueno|correcto|asi esta bien|esta bien|" + VERBO + "|confirmo|confirmado|adelante|por supuesto|obvio|acepto|vale|sale|orale|eso|exacto|hagamoslo|metele|simon|cierto|toca(?:lo)?)"
        // Después de un sí solo cabe lo que lo confirma: «sí, cómpralo», «dale pues», «claro que sí». «Eso es mentira» o «si llama tu papá» no lo son
        + "(?: (?:por favor|porfa|pues|ya|claro|dale|de una|que si|senora?|nexa|gracias|mi amor|esta bien|esta perfecto|confirmo|correcto|adelante|eso es|asi es|hagale|hazlo|si|toca|quiero|estoy segur[oa]|segur[oa]|" + VERBO + "))*$");
    // Para pagar, borrar, publicar o instalar hace falta más que un «listo» o un «bueno», que también sirven para cerrar la hoja
    private static final Pattern FUERTE = Pattern.compile(".*\\b(?:si|sip|sisas|claro|dale|hagale|hazlo|de una|ok|okay|confirmo|confirmado|adelante|por supuesto|obvio|acepto|vale|sale|orale|exacto|hagamoslo|metele|simon|correcto|" + VERBO + ")\\b.*");
    private static final Pattern SI_QUE_ES_NO = Pattern.compile("^(?:(?:si|sip|claro|por supuesto|obvio|dale|ok|okay|listo|bueno|pues|ay|uy|hagale|de una|correcto|perfecto|exacto|adelante|ya|vale|esta bien|coincide)(?: que(?= no\\b))?[,.; ]+)+(?=(?:no|nop|nunca|jamas|nada|(?:mejor|todavia|aun|ahora|ya) no|esper\\w*|aguant\\w*|par[ae](?: ya| ahi| un momento)?$|cancel\\w*|olvid\\w*|deten\\w*|un momento|un momentico|dejalo (?:quieto|para)|mas tarde|despues|luego)(?![a-z]))(.*)$", Pattern.DOTALL);
    private static final Pattern YA_NO = Pattern.compile("(?s)^(?:.*? )?ya,? no\\b[ ,]*(.*)$");
    private static final Pattern SI_PERO = Pattern.compile("^(?:si|sip|claro|por supuesto|obvio|dale|ok|okay|listo|bueno|hagale|correcto|perfecto|vale|esta bien|coincide)\\b.{0,14}?\\b(?:pero|aunque|solo que|eso si)\\b[, ]*(.*)$", Pattern.DOTALL);
    /**
     * Un «sí» que en realidad no lo es: «claro que no», «ok, no la publiques», «sí, espera». Empieza por el «no» de verdad, para que
     * nadie lo tome por permiso. «Sí, pero cámbiale el título» queda en lo que pide cambiar. Lo demás sale igual.
     */
    static String deVerdad(String l) {
        if (l == null) return "";
        l = Callar.sinNoMas(l); Matcher y = YA_NO.matcher(l); if (y.matches()) return ("no " + y.group(1).trim()).trim();      // «ya no importa» no es un «ya»
        if (Callar.yaNo(l)) return "no";
        if (Callar.siCortes(l)) return "si";      // «sí, no hay problema», «cómo no»
        Matcher m = SI_QUE_ES_NO.matcher(l); if (m.matches()) { String r = m.group(1).trim(); return r.matches("(?s)^(?:no|nop)\\b.*") ? r : "no " + r; }
        m = SI_PERO.matcher(l); if (m.matches()) { String r = m.group(1).trim(); return r.isEmpty() ? "no" : r.startsWith("si ") || r.startsWith("ya ") ? r : deVerdad(r); }
        return l;
    }
    /** ¿Dijo que sí? Solo un sí claro cuenta: el silencio, un «no» o cualquier otra cosa es no. */
    static boolean si(String dicho) {
        String d = llano(dicho);
        return !d.isEmpty() && !NO.matcher(d).matches() && SI.matcher(d).matches();
    }

    /** El sí de pagar, borrar, publicar o instalar: claro, y que no hable de otra cosa («sí, bórralo» no compra). */
    static boolean siClaro(String clase, String dicho) {
        String d = llano(dicho), otra = "pagar".equals(clase) ? "borr|elimin|desinstal" : "publicar".equals(clase) ? "borr|elimin|compr|pag[au]" : clase != null && clase.startsWith("borrar") ? "compr|pag[au]|publi|envi" : "instalar".equals(clase) ? "borr|elimin|desinstal|compr|pag[au]" : "";
        return si(dicho) && FUERTE.matcher(d).matches() && (otra.isEmpty() || !Pattern.compile("\\b(?:" + otra + ")").matcher(d).find());
    }

    /**
     * Frenar una emergencia: solo un «no» corto y claro, o «fue un video». «No puedo respirar», «no me dejes sola» o «no puedo
     * salir» son lo contrario, y ante la duda se llama.
     */
    static boolean frenaEmergencia(String dicho) {
        return llano(dicho).matches("^(?:nexa )?(?:(?:no|ay no|que no|nada)(?: (?:no|gracias|nexa|fui yo|fue nada|era yo|era para ti|es nada|es para mi|es una emergencia|hace falta|llames(?: a nadie)?|era en serio))*|(?:cancela|cancelalo|cancelala|cancelar|cancele)(?: (?:eso|todo|la llamada|nexa))?|falsa alarma|no fui yo(?: .{0,20})?|(?:no )?(?:fue|era|es) (?:un |el |la )?(?:video|televisor|tele|television|pelicula|cancion|broma|juego|audio).{0,20})$");
    }

    // ── Las órdenes las da la persona ───────────────────────────────────────────
    /** ¿La persona nombró a este contacto en lo que pidió? Un paso pensado a partir de la pantalla no le escribe a nadie más. */
    static boolean loNombro(String orden, String contacto) {
        String o = " " + llano(orden) + " ", c = llano(contacto);
        if (c.isEmpty()) return false;
        if (o.contains(" " + c + " ")) return true;
        for (String p : c.split(" ")) if (p.length() >= 3 && !p.matches("del|los|las|para|con|una|the") && o.contains(" " + p + " ")) return true;
        return Parecido.notaPersona(contacto, llano(orden)) >= 85;
    }

    // ── El tope de los mensajes ─────────────────────────────────────────────────
    static final int POR_MINUTO = 8, POR_HORA = 80, POR_DIA = 300, IGUAL_A = 5, PERSONAS_HORA = 15, REPETIR = 5;
    private static final long MIN = 60000L, HORA = 3600000L, DIA = 86400000L;

    /**
     * ¿Puede salir este mensaje? null si sí; si no, lo que se le dice a la persona. `estado` es lo que devolvió anotar():
     * cuándo, a quién (una huella, no el nombre) y qué texto (otra huella) de lo enviado en el último día.
     */
    static String tope(String estado, long ahora, String persona, String texto) {
        int minuto = 0, hora = 0, dia = 0;
        int p = huella(persona), t = huella(texto);
        Set<Integer> personas = new HashSet<>(), mismas = new HashSet<>();
        for (long[] e : leer(estado, ahora)) {
            long hace = ahora - e[0];
            dia++;
            if (hace < HORA) { hora++; personas.add((int) e[1]); if (e[2] == t) mismas.add((int) e[1]); }
            if (hace < MIN) minuto++;
        }
        if (minuto >= POR_MINUTO) return "Van muchos mensajes en un minuto. Espero un poco antes de enviar otro.";
        if (texto != null && llano(texto).length() > 3 && !mismas.contains(p) && mismas.size() >= IGUAL_A) return "Ese mismo mensaje ya salió para " + IGUAL_A + " personas. Es mi tope para no parecer spam.";
        if (!personas.contains(p) && personas.size() >= PERSONAS_HORA) return "Ya les escribí a " + PERSONAS_HORA + " personas en esta hora. Puedo seguir en un rato, para que WhatsApp no te bloquee.";
        if (hora >= POR_HORA) return "Ya envié " + POR_HORA + " mensajes en esta hora. Puedo seguir en un rato.";
        if (dia >= POR_DIA) return "Ya envié " + POR_DIA + " mensajes hoy, que es mi tope por día.";
        return null;
    }
    /** El estado nuevo después de enviar uno. */
    static String anotar(String estado, long ahora, String persona, String texto) {
        StringBuilder b = new StringBuilder();
        for (long[] e : leer(estado, ahora)) b.append(e[0]).append(',').append(e[1]).append(',').append(e[2]).append(';');
        return b.append(ahora).append(',').append(huella(persona)).append(',').append(huella(texto)).append(';').toString();
    }
    private static List<long[]> leer(String estado, long ahora) {
        List<long[]> l = new ArrayList<>();
        for (String x : (estado == null ? "" : estado).split(";")) {
            String[] c = x.split(",");
            if (c.length != 3) continue;
            try { long[] e = { Long.parseLong(c[0]), Long.parseLong(c[1]), Long.parseLong(c[2]) }; if (e[0] <= ahora && ahora - e[0] < DIA) l.add(e); } catch (NumberFormatException ignorada) { /* una línea dañada no cuenta */ }
        }
        return l;
    }
    private static int huella(String s) { return llano(s).hashCode(); }

    // ── «Borra todo lo que sabes de mí» ─────────────────────────────────────────
    private static final Pattern BORRAR_LO_MIO = Pattern.compile("^(?:.{0,30}\\b)?(?:borr[aeo]\\w*|elimin[aeo]\\w*|olvid[aeo]\\w*|quit[aeo]\\w*|limpi[aeo]\\w*|suprim[aei]\\w*|desaparec\\w*|desaparezc\\w*|(?:haz|hace|hagame) borron(?: y cuenta nueva)?(?: de| con)?|bot[ae]\\w*|sac[ae]\\w*) (?:por favor |de una |ya )?(?:de )?"
        + "(?:(?:absolutamente )?todo lo (?:que (?:sabes?|sabe|tenes|tienes?|guardas?|guardaste|has guardado|conoces?|recuerdas?|aprendiste|has aprendido|hay|esta guardado)(?: guardado)?(?: (?:de|sobre|acerca de) mi| mio)|mio(?: que (?:tienes|tenes|guardas))?)"
        + "|lo que (?:sabes?|tenes|tienes?|guardas?|guardaste|conoces?|aprendiste|recuerdas?)(?: guardado)? (?:de|sobre) mi"
        + "|(?:toda? |todos |todas )?(?:mis datos(?: personales)?|mi informacion|la informacion mia|mi info|los datos mios|mis cosas guardadas|mi memoria|tu memoria (?:de|sobre) mi|mi historial(?: (?:con nexa|contigo|de nexa))?|nuestras conversaciones|nuestra conversacion|lo que hemos (?:hablado|conversado)))"
        + "(?: (?:por favor|ya|de una|de una vez|del todo|completo|completamente|para siempre|de este celular|de aqui|de tu memoria|de nexa|porfa|pues))*$");
    /** ¿Pide que Nexa borre lo que sabe de la persona? «Olvida eso» o «borra los datos móviles» no lo son. */
    /** Las rutinas que arrancan solas vienen con un plan. Vacío es «no se sabe»: se pregunta antes de decidir. */
    static boolean sinRutinas(String plan) { return !"premium".equals(plan) && !"avanzado".equals(plan); }
    static boolean pideBorrarLoMio(String texto) { return BORRAR_LO_MIO.matcher(llano(texto)).matches(); }

    // ── Claves dictadas ─────────────────────────────────────────────────────────
    // Las mismas reglas del servidor (modulos/nexus/secretos.js): si cambias unas, cambia las otras
    static final String TAPADO = "[clave no guardada]", TARJETA = "[número de tarjeta no guardado]";
    private static final int U = Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE;
    private static final String NOMBRE = "(?:contrase(?:ñ|n)as?|claves?|pin|cvv|cvc|password|token|otp|c[oó]digo\\s+(?:de\\s+)?(?:verificaci[oó]n|seguridad|acceso|whatsapp|banco|sms))";
    private static final String CODIGO = "(?:c[oó]digos?(?!\\s+(?:postal|de\\s+barras|de\\s+[aá]rea|de\\s+pa[ií]s|qr|de\\s+descuento|promocional|fuente|penal|civil|de\\s+tr[aá]nsito|de\\s+polic[ií]a|de\\s+vestir)))";
    private static final String CIFRA = "(?:\\d+(?!\\d)|(?:cero|un[oa]|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|mil|dieci\\p{L}+|veinti\\p{L}+|\\p{L}+cient[oa]s|quinient[oa]s)(?![\\p{L}\\d]))";
    /** Solo para las pruebas: cada número entra entero, nunca por pedazos. */
    static boolean unaForma() { return CIFRA.startsWith("(?:\\d+(?!\\d)|"); }
    private static final String CIFRAS = CIFRA + "(?:[\\s,-]*(?:y\\s+)?" + CIFRA + ")*";
    private static final String ENTRE = "(?:\\s+\\p{L}{1,20}|\\s+wi-fi){0,5}?\\s*(?:(?<=\\s)(?:es|son|era|fue)(?=\\s)|:|=)\\s*";
    // «Mi clave es el 1234», «el código es uno dos tres cuatro», «el PIN es 4 8 2 1»
    private static final Pattern DICHA_CIFRAS = Pattern.compile("((?<![\\p{L}\\d])(?:" + NOMBRE + "|" + CODIGO + ")" + ENTRE + "(?:(?:el|la|los|un|este|esta|n[uú]mero)\\s+){0,2}[«\"']?)(" + CIFRAS + ")(?![\\p{L}\\d])", U);
    // «Mi contraseña es mi perro Firulais 2020»: hasta donde acaba la frase o empieza otra orden
    private static final Pattern DICHA = Pattern.compile("((?<![\\p{L}\\d])" + NOMBRE + ENTRE + "[«\"']?)([^\\s«»\"',.;]{3,64}|mi(?=\\s))((?:\\s+(?!(?:y|e|pero|para|porque)\\s+(?:dile|dime|manda\\w*|escr[ií]b\\w*|gu[aá]rd\\w*|pon\\w*|abre|que|no|me|recu[eé]rd\\w*)(?![\\p{L}]))[^\\s,.;:»\"\\n]+)*)", U);
    private static final Pattern NUMERO = Pattern.compile("((?<![\\p{L}\\d])(?:pin|cvv|cvc|clave|" + CODIGO + "(?:\\s+(?:de\\s+)?(?:verificaci[oó]n|seguridad|acceso))?)\\s+)(" + CIFRAS + ")(?![\\p{L}\\d])", U);
    private static final Pattern COMUN = Pattern.compile("^(?:que|muy|tan|m[aá]s|menos|la|el|los|las|un|una|no|s[ií]|ser|tener|\\p{L}+(?:ar|er|ir)|importante|segura?|d[eé]bil|fuerte|incorrecta?|correcta?|privada?|secreta?|esta|esa|igual|vieja|nueva|larga|corta|f[aá]cil|dif[ií]cil|necesaria|obligatoria)$", U);
    private static final Pattern LARGO = Pattern.compile("(?<!\\d)\\d(?:[ -]?\\d){12,18}(?!\\d)");
    // Un número de 4 a 8 cifras cerca de «código», «clave» o «PIN», venga antes o después: «G-482913 es tu código de verificación»
    private static final Pattern CERCA = Pattern.compile("(?<![\\p{L}\\d])(?:" + NOMBRE + "|" + CODIGO + "|verificaci[oó]n|verification|passcode|code)(?![\\p{L}\\d])", U);
    private static final Pattern SUELTO = Pattern.compile("(?<![\\w$.,/*#+:-])(?<!\\d )(?:[A-Z]{1,3}-)?(?:\\d{3}[ -]\\d{3}|\\d{4,8})(?![\\w/%]|[.,:]\\d|-\\d| \\d{2}| ?(?:minutos|horas|d[ií]as|puntos|pesos|mil|megas|d[oó]lares|cop|usd))");
    private static final Pattern NO_ES = Pattern.compile("(?:terminad[ao] en|termina en|pedido|orden|gu[ií]a|factura|referencia|radicado|caso|ticket|llama(?:r|nos)? al?|l[ií]nea|nit|cc|a[nñ]o|de(?:l)?|\\$)\\s*(?:n[uú]mero |no\\.? |#)?$", U);

    // «Tu código es A7K2P9»: letras y números, pegado a la palabra
    private static final Pattern MEZCLA = Pattern.compile("(?<![\\w-])(?=[A-Z0-9]*\\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{5,8}(?![\\w-])");
    // «La contraseña Firulais2020», «clave del wifi casa1234»: sin «es», pero con letras y números juntos
    private static final Pattern SIN_ES = Pattern.compile("((?<![\\p{L}\\d])(?:contrase(?:ñ|n)a|clave|password)(?:\\s+(?:de|del|la|el|mi|wi-?fi|internet|casa|red))*\\s+)((?=[^\\s]*\\d)(?=[^\\s]*\\p{L})[^\\s,;]{5,64})", U);

    /** Los números (o letras y números) que parecen un código o un PIN en ese texto. Nunca se escriben en el registro. */
    static Set<String> codigos(String texto) {
        Set<String> r = new java.util.LinkedHashSet<>();
        String t = texto == null ? "" : texto;
        List<int[]> p = new ArrayList<>();
        Matcher m = CERCA.matcher(t);
        while (m.find()) p.add(new int[] { m.start(), m.end() });
        if (p.isEmpty()) return r;
        m = SUELTO.matcher(t);
        while (m.find()) {
            if (NO_ES.matcher(t.substring(0, m.start())).find()) continue;
            for (int[] x : p) if ((m.start() >= x[1] ? m.start() - x[1] : x[0] - m.end()) <= 90) { r.add(m.group()); break; }
        }
        m = MEZCLA.matcher(t);
        while (m.find()) for (int[] x : p) if ((m.start() >= x[1] ? m.start() - x[1] : x[0] - m.end()) <= 40) { r.add(m.group()); break; }
        return r;
    }
    private static boolean bastante(String cifras) {
        int n = 0;
        for (String x : cifras.trim().split("[\\s,-]+")) n += x.matches("\\d+") ? x.length() : x.equalsIgnoreCase("y") ? 0 : 1;
        return n >= 3;
    }

    static String tapar(String texto) {
        String t = texto == null ? "" : texto;
        Matcher m = LARGO.matcher(t);
        StringBuffer b = new StringBuffer();
        while (m.find()) m.appendReplacement(b, Matcher.quoteReplacement(esTarjeta(m.group().replaceAll("\\D", "")) ? TARJETA : m.group()));
        t = m.appendTail(b).toString();
        for (Pattern p : new Pattern[] { DICHA_CIFRAS, NUMERO }) {
            m = p.matcher(t); b = new StringBuffer();
            while (m.find()) m.appendReplacement(b, Matcher.quoteReplacement(bastante(m.group(2)) ? m.group(1) + TAPADO : m.group()));
            t = m.appendTail(b).toString();
        }
        m = DICHA.matcher(t); b = new StringBuffer();
        while (m.find()) m.appendReplacement(b, Matcher.quoteReplacement(COMUN.matcher(m.group(2)).matches() || m.group(2).startsWith("[clave") ? m.group() : m.group(1) + TAPADO));
        t = m.appendTail(b).toString();
        m = SIN_ES.matcher(t); b = new StringBuffer();
        while (m.find()) m.appendReplacement(b, Matcher.quoteReplacement(m.group(1) + TAPADO));
        t = m.appendTail(b).toString();
        for (String c : codigos(t)) t = t.replace(c, TAPADO);
        return t;
    }
    /** Lo que hay en la pantalla o en un chat, para mandarlo a pensar: sin claves, y sin los códigos que se vieron en cualquier parte de ella. */
    static String tapar(String texto, Set<String> codigos) {
        String t = tapar(texto);
        for (String c : codigos) t = t.replaceAll("(?<!\\d)" + Pattern.quote(c) + "(?!\\d)", Matcher.quoteReplacement(TAPADO));
        return t;
    }
    // «4, 8, 2, 9, 1, 3»: así dice Nexa un código. En otra pantalla (las gafas) no se escribe
    private static final Pattern DELETREADO = Pattern.compile("(?<![\\p{L}\\d])(?:[\\dA-Z], ){3,}[\\dA-Z](?![\\p{L}\\d])(?:\\. Otra vez: (?:[\\dA-Z], ){3,}[\\dA-Z](?![\\p{L}\\d]))?");
    /** Lo que se manda a otra pantalla de la persona: lo mismo que se dice, sin códigos, claves ni tarjetas. */
    static String enOtraPantalla(String texto) {
        String t = DELETREADO.matcher(texto == null ? "" : texto).replaceAll("míralo en el celular");
        return tapar(t, codigos(t));
    }
    static boolean llevaClave(String texto) { return !tapar(texto).equals(texto == null ? "" : texto); }
    static boolean esTarjeta(String n) {
        if (!n.matches("\\d{13,19}") || n.matches("(\\d)\\1+")) return false;
        int s = 0;
        for (int i = 0; i < n.length(); i++) { int d = n.charAt(n.length() - 1 - i) - '0'; if (i % 2 == 1) { d *= 2; if (d > 9) d -= 9; } s += d; }
        return s % 10 == 0;
    }

    private static String llano(String t) { return t == null ? "" : java.text.Normalizer.normalize(t, java.text.Normalizer.Form.NFD).replaceAll("\\p{M}+", "").toLowerCase(java.util.Locale.ROOT).replaceAll("[¡!¿?«»\"'.,;:]+(?=\\s|$)|^[¡¿«\"']+|(?<=\\s)[¡¿«\"']+", "").replaceAll("\\s+", " ").trim(); }
}
