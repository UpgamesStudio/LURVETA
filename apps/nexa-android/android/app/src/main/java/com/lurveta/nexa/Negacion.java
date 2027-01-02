package com.lurveta.nexa;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Lo que se pide que NO, y lo que se pide y enseguida se retira. Va antes de reconocer cualquier orden, porque las reglas de después
 * buscan «sube» y «volumen» y no se fijan en el «no»: «no suba el volumen» lo subía.
 *
 * Es una regla general y no una lista de frases:
 *  - prohibir es «no» + un verbo en la forma de prohibir (subas, suba, subás) o en infinitivo («sin subir», «no quiero que subas»,
 *    «no vaya a subir», «deje de subir»). «¿No subes el volumen?» y «no sube el volumen» no lo son: son un pedido y una queja;
 *  - arrepentirse es cerrar la orden con «mejor no», «ah no no», «no lo mande», «olvídelo», «cancele»;
 *  - lo demás de la frase sí se hace: «no suba el volumen, baje el brillo» baja el brillo.
 * Lo que se dicta no se toca: «dile que no voy», «recuérdame no comprar pan», «pon la canción No me llames». Si de verdad no se sabe
 * si el «mejor no» era para Nexa o parte del mensaje, no se envía y se dice cómo pedirlo. Un pedido de ayuda no pasa por aquí.
 * Java puro, sin Android: pruebas/NegacionPrueba.java.
 */
final class Negacion {
    private Negacion() {}

    // infinitivo · usted (y la forma de prohibir) · yo · tú · como prohíbe quien habla de vos, si cambia
    private static final String TABLA = "subir suba subo sube|bajar baje bajo baja|aumentar aumente aumento aumenta|incrementar incremente incremento incrementa|reducir reduzca reduzco reduce|disminuir disminuya disminuyo disminuye|"
        + "poner ponga pongo pon|colocar coloque coloco coloca|quitar quite quito quita|apagar apague apago apaga|prender prenda prendo prende|encender encienda enciendo enciende encendas|activar active activo activa|desactivar desactive desactivo desactiva|"
        + "conectar conecte conecto conecta|desconectar desconecte desconecto desconecta|abrir abra abro abre|cerrar cierre cierro cierra cerres|llamar llame llamo llama|marcar marque marco marca|timbrar timbre timbro timbra|"
        + "escribir escriba escribo escribe|mandar mande mando manda|enviar envie envío envia|reenviar reenvie reenvío reenvia|decir diga digo di|avisar avise aviso avisa|contar cuente cuento cuenta contes|contestar conteste contesto contesta|responder responda respondo responde|preguntar pregunte pregunto pregunta|"
        + "borrar borre borro borra|eliminar elimine elimino elimina|cancelar cancele cancelo cancela|buscar busque busco busca|reproducir reproduzca reproduzco reproduce|tocar toque toco toca|pausar pause pauso pausa|parar pare paro para|detener detenga detengo deten|"
        + "pasar pase paso pasa|saltar salte salto salta|cambiar cambie cambio cambia|adelantar adelante adelanto adelanta|silenciar silencie silencio silencia|bloquear bloquee bloqueo bloquea|desbloquear desbloquee desbloqueo desbloquea|reiniciar reinicie reinicio reinicia|"
        + "tomar tome tomo toma|sacar saque saco saca|capturar capture capturo captura|grabar grabe grabo graba|publicar publique publico publica|compartir comparta comparto comparte|pagar pague pago paga|comprar compre compro compra|transferir transfiera transfiero transfiere transfiras|consignar consigne consigno consigna|"
        + "pedir pida pido pide|reservar reserve reservo reserva|leer lea leo lee|traducir traduzca traduzco traduce|describir describa describo describe|mostrar muestre muestro muestra mostres|recordar recuerde recuerdo recuerda recordes|programar programe programo programa|agendar agende agendo agenda|"
        + "anotar anote anoto anota|guardar guarde guardo guarda|crear cree creo crea|hacer haga hago haz|entrar entre entro entra|colgar cuelgue cuelgo cuelga colgues|reanudar reanude reanudo reanuda|instalar instale instalo instala|descargar descargue descargo descarga|actualizar actualice actualizo actualiza|"
        + "despertar despierte despierto despierta despertes|levantar levante levanto levanta|repetir repita repito repite|seguir siga sigo sigue|usar use uso usa|mover mueva muevo mueve movas|esperar espere espero espera|demorar demore demoro demora|meter meta meto mete|dejar deje dejo deja|alumbrar alumbre alumbro alumbra|iluminar ilumine ilumino ilumina|oprimir oprima oprimo oprime|presionar presione presiono presiona|hundir hunda hundo hunde|elegir elija elijo elige";
    /** Estos solo cuentan al prohibir: «no corra la rutina», «no reciba llamadas». */
    private static final String TABLA_NO = "correr corra corro corre|ejecutar ejecute ejecuto ejecuta|iniciar inicie inicio inicia|empezar empiece empiezo empieza empeces|arrancar arranque arranco arranca|recibir reciba recibo recibe|aceptar acepte acepto acepta|atender atienda atiendo atiende";
    /** Cada forma → { infinitivo, yo, tú para mandar, tú para prohibir }. */
    private static final Map<String, String[]> PROHIBE = new LinkedHashMap<>(), INF = new LinkedHashMap<>(), MANDA = new LinkedHashMap<>();
    private static final java.util.Set<String> USTED = new java.util.HashSet<>();
    static {
        for (String f : TABLA.split("\\|")) {
            String[] x = f.split(" "), v = { x[0], x[2], x[3], x[1] + "s" };
            for (String s : new String[] { x[1], x[1] + "s", x[1] + "n", x.length > 4 ? x[4] : x[1] + "s" }) PROHIBE.put(s, v);
            INF.put(x[0], v); MANDA.put(x[3], v); MANDA.put(x[1], v); USTED.add(x[1]);
        }
        for (String f : TABLA_NO.split("\\|")) { String[] x = f.split(" "), v = { x[0], x[2], x[3], x[1] + "s" }; for (String s : new String[] { x[1], x[1] + "s", x[1] + "n", x.length > 4 ? x[4] : x[1] + "s" }) PROHIBE.put(s, v); INF.put(x[0], v); USTED.add(x[1]); }
    }
    private static String una(Map<String, ?> m) { return String.join("|", m.keySet()); }
    private static final String B = "(?<![a-zñ])", F = "(?![a-zñ])", PEGA = "(?:mel[ao]s?|sel[ao]s?|nos|les|le|los|las|lo|la|me|te|se)?",
        CLI = "(?:(?:me|te|se|le|les|lo|la|los|las|nos|ya|mas|nunca|todavia|aun|por ahora|por favor|porfa) )*",
        NEG = "(?:(?:no|nunca|jamas|tampoco|ni) )+",
        RODEO = "(?:(?:vaya|vayas|vayan|vuelva|vuelvas|vuelvan) a|(?:quiero|quisiera|necesito|hay|tienes|tiene|tenes) que|quiero|quisiera|necesito|debes?(?: de)?|deberias?|hace falta|es necesario|(?:se te|se le|te|le) ocurra)",
        RODEO_Y = "(?:vayas?|vayan|vengas?|cojas?|agarres?) (?:ahora |ahorita |luego )?y", RODEO_QUE = "(?:(?:vaya a ser|no sea|quiero|quisiera|necesito|hace falta|es necesario|me gusta|me gustaria|dejes?|deje|permitas?|permita) que)";
    private static final Pattern NO = Pattern.compile(B + "(?:"
        + NEG + CLI + "(?:" + RODEO_Y + " " + CLI + "(?<s3>" + una(PROHIBE) + ")|" + RODEO + " " + CLI + "(?<i1>" + una(INF) + ")" + PEGA + "|(?:" + RODEO_QUE + " " + CLI + ")?(?<s1>" + una(PROHIBE) + ")|(?<i2>" + una(INF) + ")" + PEGA + ")"
        + "|sin (?:que " + CLI + "(?<s2>" + una(PROHIBE) + ")|(?<i3>" + una(INF) + ")" + PEGA + ")"
        + "|(?:(?:evita|evite|eviten|evites|evitar)(?: de)?|prohibido|cuidado con|(?:deja|deje|dejen|dejes|para|pare|paren) de) (?<i4>" + una(INF) + ")" + PEGA + ")" + F);
    /** «No deje de llamar», «no pare de…»: dos negaciones son un sí. */
    private static final Pattern DOBLE_NO = Pattern.compile("^ (?:de )(?:" + una(INF) + ")" + PEGA + F);
    /** Lo que se dice alrededor y no cambia nada. */
    private static final String RELLENO = "(?:(?:nexa|oye|oiga|hey|ey|por favor|porfa|porfavor|porfis|gracias|ah|ay|uy|eh|no|pero|y|e|que|bueno|pues|mira|mire|vea|parce|parcero|hombre|mujer|mejor|entonces|ok|listo|ya|es que|yo|de verdad|en serio|le pido|te pido|le digo|te digo|le dije|te dije|te estoy diciendo|le estoy diciendo|prefiero|quiero|necesito|le ruego|te ruego|por nada del mundo|para nada|bajo ninguna circunstancia|de ninguna manera|hagame el favor(?: de)?|hazme el favor(?: de)?|hoy|ahora|ahorita|por ahora|todavia|aun|tan|mas|solo|un momento|espera|espere)(?:[ ,]+|$))*";
    private static final Pattern VACIO = Pattern.compile(RELLENO);
    // ── Cuándo ── «mañana no…», «esta noche no…», «el lunes no…», «a las 6 no…»: el día y la hora dicen cuándo no, y no son otra orden. «Mañana», solo, corría «buenos días»
    private static final String N_ = "(?:[0-9]{1,2}(?::[0-9]{2})?|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)", DIA_ = "(?:lunes|martes|miercoles|jueves|viernes|sabados?|domingos?|fin(?:es)? de semana|festivos?|proxim[oa]s? [a-z]+|dia (?:de )?[a-z0-9]+)",
        TIEMPO = "(?:(?:pasado )?manana|hoy|temprano|entre semana|(?:a|al) (?:medio ?dia|media ?noche)|(?:en|por|de|a) la (?:manana|tarde|noche|madrugada)|esta (?:noche|tarde|manana|semana|madrugada)|(?:a|para|antes de|despues de|desde|hasta|pasadas) las? " + N_ + "(?: y (?:media|cuarto|[0-9]+|diez|veinte)| en punto)?(?: ?[ap] ?m)?|(?:(?:todos )?(?:el|los|este|cada|ningun)|para el|desde el|hasta el) " + DIA_ + "(?: que viene| siguiente)?|(?:la|esta) (?:proxima semana|semana que viene|otra semana)|todos los dias|cada dia|(?:todo el|en el) dia|toda la (?:noche|tarde|manana|semana)|(?:en|dentro de|por|durante) (?:un rato|una hora|media hora|un momento|(?:un[oa]?|" + N_ + ") (?:horas?|minutos?|dias?|semanas?))|(?:desde|a partir de|para|por|hasta) (?:hoy|manana)|buen[oa]s (?:dias|tardes|noches)|hola)";
    private static final Pattern SOLO_CUANDO = Pattern.compile("(?:" + TIEMPO + "(?:[ ,]+(?:y |o )?|$))+"), CUANDO_FIN = Pattern.compile("(?:[ ,]+" + TIEMPO + ")+$"), DE_AHORA = Pattern.compile("(?:(?:hoy|por hoy|buen[oa]s (?:dias|tardes|noches)|hola)(?:[ ,]+|$))+");
    private static boolean soloCuando(String l) { String x = l.replaceAll("^[ ,]+|[ ,]+$", "").replaceFirst("^" + RELLENO, "").trim(); return !x.isEmpty() && SOLO_CUANDO.matcher(x).matches(); }
    private static boolean despues(String l) { return soloCuando(l) && !DE_AHORA.matcher(l.replaceAll("^[ ,]+|[ ,]+$", "").replaceFirst("^" + RELLENO, "").trim()).matches(); }
    /** Desde aquí habla otra persona o es algo que hay que guardar tal cual: el «no» es del mensaje. */
    private static final String VMSJ = "(?:di|diga|escrib[ea]|escribi|mand[ae]|envi[ae]|avis[ae]|contest[ae]|respond[ea]|pregunt[ae]|cuent[ae]|recuerd[ae]|record[ae]|acuerd[ae]|anot[ae]|apunt[ae]|public[ae]|publique|traduc[ae]|traduzca|agend[ae])";
    private static final Pattern DICTA = Pattern.compile(B + "(?:" + VMSJ + "(?:me|les|le)(?:l[oa]s?)?|dec[ia]le|decirles?|escribirles?|avisarles?|mandarles?|enviarles?|recordarme|recordale|(?:recuerd[ae]|anot[ae]|apunt[ae]|escrib[ea]|respond[ea]|contest[ae]|traduc[ea]|traduzca|public[ae]|publique|agend[ae])(?= )|(?:mand[ae]|envi[ae]|pon|ponga|dej[ae])(?:me|le|les)? (?:un |una )?(?:mensaje|mensajito|nota|recado|texto|whatsapp|razon)|que diga|como se dice)" + F);
    private static final Pattern LITERAL = Pattern.compile(B + "(?:tal cual|textualmente|literal|literalmente)" + F);
    /** Un título o una búsqueda: «pon la canción No me llames», «busca cómo no subir de peso». */
    private static final Pattern TITULO = Pattern.compile("^" + RELLENO + "(?:pon|ponga|pone|reproduce|reproduzca|busca|busque|googlea|investiga|investigue)(?:me|le)? .*");
    private static final Pattern TITULO_VACIO = Pattern.compile("^" + RELLENO + "(?:pon|ponga|pone|reproduce|reproduzca|busca|busque|toca|toque|escucha|escuche|abre|abra)(?:me|le)?(?: (?:la|el|los|las|esa|ese))?(?: (?:cancion|tema|video|disco|album|pelicula|serie))?(?: (?:de|llamad[ao]|que se llama|que dice|titulad[ao]))?$");
    private static final String COSA = "(?:volumen|sonido|audio|brillo|pantalla|wifi|bluetooth|linterna|celular|telefono|musica|datos|mensajes?|notificaciones)";
    private static final Pattern AYUDA = Pattern.compile("^(?:(?:nexa|oye|por favor|ay|ah|no)[ ,]+)*(?:ayuda|ayudenme|auxilio|socorro|emergencia)" + F);
    /** Antes de estas palabras, el «no» es un motivo o parte de otra idea: «baja el volumen que no quiero despertar al niño». */
    private static final Pattern MOTIVO = Pattern.compile(".*" + B + "(?:que|porque|si|cuando|como|para|pa|por|de|donde|quien|lo|cual|aunque|mientras|pues|en|a|con|o)$");
    private static final Pattern FRENTE = Pattern.compile("^(?!a las? |al (?:rato|mediodia)|esta (?:noche|tarde|manana)|(?:el|la|los) (?:lunes|martes|miercoles|jueves|viernes|sabado|domingo|proxim[oa]))(?:a|al|el|la|los|las|mi|mis|ese|esa|este|esta|esos|esas)(?: [a-z0-9ñ]+){1,4}$|^a la (?!una$)[a-zñ]+$");
    /** Un verbo de mandar que abre otra orden, aunque nadie haya dicho una coma. */
    private static final String MANDA_ALGO; static {
        List<String> f = new ArrayList<>(MANDA.keySet()); f.removeAll(java.util.Arrays.asList("para", "pare", "marca", "marque", "cuenta", "cuente", "toma", "tome", "pasa", "pase", "guarda", "guarde", "saca", "anota", "entra", "entre", "deja", "deje", "usa", "use", "crea", "cree", "sigue", "siga", "compra", "compre", "graba", "timbra", "timbre", "meta", "di", "agenda", "agende", "programa", "programe"));
        MANDA_ALGO = "(?<!(?:^|[ ,])(?:que|si|cuando|aunque|para|me|te|se|le|lo|la|nos|y|o) )(?:(?:" + String.join("|", f) + ")(?: (?:un poco |un poquito )?(?:el|la|los|las|mi|mis|un|una|a|al|musica|algo)(?= )|(?:me|le|les|lo|la|los|las)" + F + ")|(?:dile|digale|decile)" + F + ")";
    }
    private static final String MANDA_FORMA = "(?:(?:me |le |nos )?(?:" + una(MANDA) + ")" + PEGA + F + ")";
    /** «No suba el volumen y llame a mamita», de usted: puede ser «y no llame». Con lo que envía, llama, paga o borra, sigue siendo parte del «no». */
    private static final String DELICADO = "(?:me |le |nos )?(?:llame|marque|mande|envie|escriba|diga|avise|conteste|responda|publique|comparta|pague|compre|transfiera|consigne|borre|elimine|apague|reinicie|cancele)" + PEGA + F;
    /** Lo que se le iba a decir a alguien, o lo que iba dentro de una rutina, va entero con su «no». */
    private static final String GUARDA = "decir|mandar|enviar|reenviar|escribir|avisar|contar|preguntar|contestar|responder|recordar|anotar|guardar|crear|programar|agendar";
    private static final Pattern HASTA_DICHO = Pattern.compile(" (?<!(?:que|y|o|si|me|te|se|le|lo|la) )(?=(?:di|dig[ae]|dec[i]|escrib[aei]|mand[ae]|envi[ae]|avis[ae]|contest[ae]|respond[aei]|pregunt[ae]|cuent[ae]|llam[ae]|marc[a]|marqu[e])(?:le)? (?:a|al) )|, (?=(?:(?:y|pero|mejor|mas bien|solo) )*" + MANDA_FORMA + ")| (?=(?:pero|sino|mejor|mas bien) )| (?=y (?:que |mejor |luego )?(?!" + DELICADO + ")(?!(?:suba|baje|ponga|quite|prenda|encienda|abra|cierre|lea|silencie|venga|traiga|busque)" + F + ")" + MANDA_FORMA + ")");
    private static final Pattern HASTA = Pattern.compile(", | (?=(?:pero|sino|mejor|mas bien|solo|solamente|porque|es que|pues) )| (?=y (?:que |mejor |tambien |luego |despues )?(?:" + NEG + "|(?!" + DELICADO + ")" + MANDA_FORMA + "))| (?=" + NEG + CLI + "(?:" + una(PROHIBE) + ")" + F + ")| (?=" + MANDA_ALGO + ")");

    // ── Arrepentirse ──
    private static final String PARTE = "(?:ah|ay|eh|uy|oh|mm+|no|bueno|pues|(?<!(?<![a-zñ])(?:el|la|lo|los|las|es|un|una|mucho|muy) )mejor|(?<!(?<![a-zñ])(?:me|te|se|le|les|lo|la|nos|que|y|no) )esper[ae]|esperate|esperese|aguant[ae]|perdon|mentiras?|que digo|que va|ya|sabes? que|o sea|(?<!(?<![a-zñ])(?:me|te|se|le|les|lo) )digo|pensandolo bien|un momento)";
    private static final String BASTA = "(?:no[ ,]+mejor(?=[ ,]*$)|(?:no )*mejor (?:ya )?no(?: gracias)?|olvid(?:al|el)[oa]|olvidate(?: de eso)?|olvidese(?: de eso)?|cancel(?:al[oa]|el[oa]|ar|a|e)(?: eso)?|(?:ah|ay|uy|oh|bueno|pues|pensandolo bien) no(?: no)*|no(?: no)+|ya no(?: quiero| hace falta)?|dej(?:al|el)[oa](?: asi| quiet[oa]| ahi)?|dej[ae] asi|mentiras?|falsa alarma|no gracias)";
    private static String retira(String g) { return NEG + "(?:(?:se|lo|la|los|las|le|les|ya|me) )*(?<" + g + ">" + una(PROHIBE) + ")(?: (?:nada|eso|todavia|aun|ya|mas))*"; }
    private static final String COLA_FIN = "}?)(?<c>(?:[ ,]+" + PARTE + F + ")*[ ,]+(?:" + BASTA + "|" + retira("v") + ")" + F + "(?:[ ,]+(?:" + PARTE + "|" + BASTA + "|" + retira("w") + "|porfa|por favor|gracias|nexa))*)$";
    private static final Pattern COLA = Pattern.compile("^(?<b>.{1," + COLA_FIN);
    private static final Pattern CAMBIA = Pattern.compile("^(?<b>.+?)(?<c>(?:[ ,]+" + PARTE + F + ")*[ ,]+" + retira("v") + F + ")[ ,]+(?:mejor |mas bien |y |solo )*(?<n>(?!cancel|olvid|dej)" + MANDA_FORMA + ".*)$");
    private static final Pattern FIN_SUELTO = Pattern.compile("^(?<b>.+?)(?<c>(?:[ ,]+" + PARTE + F + ")*[ ,]+no)$");
    private static final String AL_MENSAJE = "mandar|enviar|reenviar|escribir|decir|hacer|avisar|contestar|responder|preguntar|contar|recordar|anotar|guardar|crear|poner|programar|agendar|publicar";
    private static final Pattern ENLACE = Pattern.compile("(?:^|.*[ ,])(?:que|y|e|pero|porque|o|de|a|al|lo|la|los|las|le|les|me|te|se|con|para|por|como|cuando|aunque|creo|es|muy|el|un|una|en|ni)$|(?:^|.*[ ,])(?<!(?:a|de|por|para|con|en) )(?:mi|su|tu)$");
    /** «hoy», «mañana», «a la fiesta», «el informe»: sin un verbo, el «mejor no» que sigue es del mensaje. */
    private static final Pattern SIN_VERBO = Pattern.compile("^(?:(?:a|al|en|el|la|los|las|esta|este|ese|esa|eso|esto|por|con|de|del|para|hoy|manana|pasado manana|ahora|ahorita|asi|todavia|entonces|tal vez|lo de|lo del)(?: [a-zñ0-9]+){0,4}|(?:yo|tu|usted|nosotros|ella|ellos)(?: hoy| manana| ahora| por ahora| tampoco)?|si(?: (?!no )[a-zñ0-9]+){1,3})$");
    private static final Pattern CON_VERBO; static { java.util.Set<String> f = new java.util.LinkedHashSet<>(MANDA.keySet()); f.addAll(PROHIBE.keySet()); for (String[] v : INF.values()) f.add(Ordenes.llano(v[1])); f.removeAll(java.util.Arrays.asList("para", "entre", "nota", "marca", "programa", "agenda", "cuenta", "recibo", "inicio"));
        CON_VERBO = Pattern.compile("^.*" + B + "(?:" + String.join("|", f) + "|voy|vas|va|vamos|van|estoy|esta(?!s? (?:noche|tarde|semana|manana|vez))|estan|llego|llega|llegue|salgo|sale|sali|tengo|tiene|puedo|puede|quiero|quiere|amo|extrano|espero|espera|espere|vengo|viene|soy|es|son|fue|era|hay|sigo|necesito|gusta|compro|compra|veo|ve|ves|vemos|vale|vino|dio|doy|dije|dijo|fui|comi|quedo|queda|creo|se siente|siento|perdi|deje|puse|llevo|lleva)" + F + ".*$"); }
    private static boolean sinVerbo(String s) { return SIN_VERBO.matcher(s).matches() && !CON_VERBO.matcher(s).matches(); }

    /** Lo que ya entiende el «no» por su cuenta: «no contestes por mí» apaga, «ya no me avises de la pila» quita. Con «no apagues» o «no borres», apagar o borrar es justo lo contrario. */
    private static final Pattern APAGA = Pattern.compile("\"(?:modo|que|accion|estado)\":\"(?:apagar|cancelar|soltar|quitar|menos|sin|no_familia)\"|\"(?:si|clara)\":\"no\"|\"tipo\":\"recordatorio_quitar\"|\"tipo\":\"inicio_os\"");
    private static final String QUITA = "borrar|eliminar|quitar|cancelar|apagar|desactivar|desconectar|parar|detener|silenciar|bloquear|pausar";
    private static boolean consciente(String p, String verbo) {
        if (p == null || verbo.matches(QUITA)) return false;
        if (p.startsWith("[{\"tipo\":\"luego\"") && !verbo.matches("publicar|subir|compartir|poner")) return false;
        return APAGA.matcher(p).find() || p.startsWith("[{\"tipo\":\"privado\"") && verbo.equals("pedir");
    }

    private static final Pattern RAPIDO = Pattern.compile(B + "(?:no|nada de|ni|nunca|jamas|tampoco|sin|evit\\w*|prohibido|cuidado|cancel\\w*|olvid\\w*|dej\\w*|para de|pare de|paren de|mentiras?|falsa alarma|(?:era|es|iba) para|esper[ae]|esperate|esperese|aguant[ae]|un momento|digo|perdon|mejor|(?:borr|elimin|anul)[ae]l[oa]|(?:borr|elimin|anul|quit)[ae] eso|bueno|despues|mas tarde)" + F);

    private static String limpia(String t) {
        return Normalizer.normalize(t == null ? "" : t, Normalizer.Form.NFC).replaceAll("[¿?¡!«»\"“”]", " ").replaceAll("\\s*[,;]+\\s*|\\s*\\.+(?:\\s+|$)", ", ").replaceAll("\\s+", " ").replaceAll("^[ ,]+|[ ,]+$", "").trim();
    }

    /**
     * null: aquí no hay ningún «no» que mirar, sigue como siempre. "": hay uno, y lo que queda no es una orden que el teléfono entienda.
     * Si no, los pasos. dentro: la frase es un pedazo de otra (la acción de una rutina o de algo programado) y no se contesta nada.
     */
    static String entender(String texto, boolean dentro) {
        String t = limpia(texto), l = Ordenes.llano(t);
        if (t.isEmpty() || l.length() != t.length() || !RAPIDO.matcher(l).find()) return null;
        // Pedir ayuda no se frena nunca con un «no» que se oyó en la misma frase
        if (AYUDA.matcher(l).find() || LITERAL.matcher(l).find()) return null;
        String r = arrepentido(texto, t, l, dentro);
        if (r == null) r = tanto(l);
        if (r == null) r = prohibido(texto, t, l, dentro);
        return r;
    }

    // ── «No más volumen», «no tan duro»: aquí el «no» le da la vuelta a la palabra ──
    private static final Pattern TANTO = Pattern.compile("^" + RELLENO + "(?:(?:" + NEG + ")(?:(?:lo|la|me|le) )*(?:(?:pongas?|dejes?|quiero|suene) )?|(?<=no ))(?:(?<mas>mas)|tan|tanto|tanta|muy) (?:(?<alto>duro|alto|fuerte|recio|ruidoso)|(?<claro>brillante|clar[oa])|(?<bajo>bajo|bajito|pasito|suave)|(?<osc>oscur[oa]|opac[oa]))?(?: ?(?:el |la |de |con el )?(?<c>volumen|sonido|musica|brillo|pantalla))?(?:[ ,]+(?:por favor|porfa|gracias|ya))*$");
    private static String tanto(String l) {
        Matcher m = TANTO.matcher(l); if (!m.matches()) return null;
        String c = m.group("c"); boolean brillo = "brillo".equals(c) || "pantalla".equals(c), adj = m.group("alto") != null || m.group("claro") != null || m.group("bajo") != null || m.group("osc") != null;
        if (!adj && (c == null || c.matches("musica|pantalla"))) return null;      // «ya no más música» la entiende quien sigue
        if (m.group("mas") != null) return "[" + Ordenes.paso("decir", "texto", "Listo, dejo " + (brillo || m.group("claro") != null || m.group("osc") != null ? "el brillo" : "el volumen") + " como está.") + "]";
        if (m.group("claro") != null || m.group("osc") != null || brillo && !adj) return "[" + Ordenes.paso("brillo", "direccion", m.group("osc") != null ? "subir" : "bajar") + "]";
        return "[" + Ordenes.paso(brillo ? "brillo" : "volumen", "direccion", m.group("bajo") != null ? "subir" : "bajar") + "]";
    }
    /** ¿Un «no» manda sobre lo que la frase pide? Para que el último recurso (Ordenes.suelta) no adivine lo contrario. */
    static boolean rige(String l) {
        return !NO_MAS.matcher(l).matches() && Pattern.compile("(?<!pero )" + B + NEG + CLI + "(?:mas|tan|tanto|tanta|muy|demasiado)" + F + "(?!(?:[ ,]+(?:por favor|porfa|gracias|nexa|ya|pues|si))*$)").matcher(l).find() && !Pattern.compile(B + "no (?:me |se )?(?:veo|ve|oigo|oye|escucho|escucha|alcanzo|puedo|aguanto)" + F).matcher(l).find()
            || clausulas(l, l).stream().anyMatch(c -> c.verbo != null);
    }

    // ── Para el plan del servidor (PlanNo): el mismo «no», aunque el teléfono no haya entendido la orden ──
    /** Lo que la frase pide que no: { infinitivo, de qué }. */
    static List<String[]> niega(String frase) {
        String t = limpia(frase), l = Ordenes.llano(t); List<String[]> r = new ArrayList<>(); if (l.length() != t.length() || AYUDA.matcher(l).find()) return r;
        for (C c : clausulas(l, t)) r.add(new String[] { c.verbo, Ordenes.llano(c.cosa.isEmpty() ? c.frente : c.cosa) }); return r;
    }
    /** ¿Trae una orden clara, además de lo que cuenta? «Nati me dijo que ya llegó, escríbele que ya voy». */
    static boolean manda(String frase) { return ORDEN.matcher(Ordenes.llano(limpia(frase))).find(); }
    private static final Pattern ORDEN = Pattern.compile("(?:^|, | y | pero | entonces | asi que | mejor )(?:(?:nexa|oye|por favor|porfa|ya|entonces|mejor)[ ,]+)*" + MANDA_FORMA);
    /** La frase sin lo que pide que no. */
    static String resto(String frase) {
        String t = limpia(frase), l = Ordenes.llano(t); if (l.length() != t.length()) return l; StringBuilder b = new StringBuilder(); int x = 0;
        for (C c : clausulas(l, t)) { b.append(l, Math.min(x, c.a), c.a).append(" , "); x = c.z; } return b.append(l.substring(Math.min(x, l.length()))).toString().replaceAll("\\s+", " ").trim();
    }
    /** Lo que queda, sin el día ni la hora: «mañana no llame a Nati» es solo un «no». */
    static boolean nadaMas(String l) { String x = l.replaceAll("(?: ?, ?)+", ", ").replaceAll("^[ ,]+|[ ,]+$", ""); return relleno(x) || soloCuando(x); }
    static boolean relleno(String l) { return VACIO.matcher(l.replaceAll("^[ ,]+|[ ,]+$", "").replaceAll("(?: ?, ?)+", ", ")).matches(); }
    /** «…mejor no», «…espere», «…cancele eso», «…no, era para mamita»: lo que se pidió, se retiró. */
    static boolean retirada(String frase) {
        String t = limpia(frase), l = Ordenes.llano(t); if (l.length() != t.length() || frase.contains("?") || AYUDA.matcher(l).find() || LITERAL.matcher(l).find()) return false;
        Matcher m = ESPERA.matcher(l); if (m.matches() && !relleno(m.group("b")) && !deMensaje(m.group("b"), "espere", false)) return true;
        m = ERA.matcher(l); if (m.matches() && !m.group("b").matches("(?:.*[ ,])?(?:que|y|o|si|como|porque|eso|esto|esta|este|lo|el|la)") && (!m.group("p").isEmpty() || m.group("s").contains(","))) return true;
        if (cambio(l) == null) return true;
        m = ESPERA_YA.matcher(l); if (m.matches() && !relleno(m.group("b")) && !ENLACE.matcher(m.group("b")).matches() && CON_VERBO.matcher(m.group("b")).matches() && !(aOtro(m.group("b")) && deMensaje(m.group("b"), "espere", false))) return true;
        m = DESHACE.matcher(l); if (m.matches() && !relleno(m.group("b")) && !ENLACE.matcher(m.group("b")).matches() && !m.group("b").endsWith(" y") && CON_VERBO.matcher(m.group("b")).matches()) return true;
        m = COLA.matcher(l); if (!m.matches()) return false; String b = m.group("b").replaceAll("[ ,]+$", ""), c = m.group("c").trim(), v = m.group("v");
        if (Pattern.compile("(?i)(?<!\\p{L})cancel(?:é|ó)(?!\\p{L})").matcher(t.substring(b.length())).find()) return false;
        return !VACIO.matcher(b).matches() && !TITULO_VACIO.matcher(b).matches() && (v == null || mismo(b, v)) && !deMensaje(b, c, v != null) && !b.matches("(?:.*[ ,])?(?:que|o|es|era|para|por|de|una?|el|la|lo|si|como|en)");
    }
    /** Lo que se pidió de última, cuando la frase cambia de idea: «llama a Nati, no no, llama a mamita» → «llama a mamita». "" si no cambia. */
    static String ultima(String frase) {
        String l = Ordenes.llano(limpia(frase)); if (frase.contains("?") || AYUDA.matcher(l).find() || LITERAL.matcher(l).find()) return ""; Matcher k = CAMBIA.matcher(l);
        if (k.matches() && mismo(l.substring(0, k.end("b")), k.group("v")) && !deMensaje(l.substring(0, k.end("b")), k.group("c"), true)) return k.group("n"); String r = cambio(l); return r == null ? "" : r;
    }
    /** El mismo giro de las órdenes del teléfono, sin saber si la orden se entendió: null si al final no queda nada que hacer; "" si no hay giro. */
    private static String cambio(String l) {
        if (l.length() > 500) return "";
        Matcher g = GIRO.matcher(l);
        for (int de = 1; de < l.length() && g.find(de); de = g.start() + 1) {
            String b = l.substring(0, g.start()).replaceAll("[ ,]+$", ""), m = g.group("m").replaceAll("[ ,]+", " ").trim(), r = g.group("r"), sep = g.group("m") + g.group("s"); boolean firme = FIRME.matcher(m).find(), solo = m.equals("no"), coma = sep.trim().endsWith(",");
            if (!firme && !solo && !m.contains("mejor") || relleno(b) || TITULO_VACIO.matcher(b).matches() || ENLACE.matcher(b).matches() || b.endsWith(" y") || !CON_VERBO.matcher(b).matches() || !b.matches(RELLENO + "publi.*") && deMensaje(b, m, false)) continue;
            if (m.equals("un momento") && !sep.trim().startsWith(",") || m.matches(".*no esper(?:e|es)") && r.matches("(?:mas|tanto|a que|a|hasta)(?!.*(?:tarde|rato|adelante))(?:[ ,]+.*)?")) continue;
            boolean pausa = m.matches(".*(?:esper|aguant|momento).*"), quieto = r.matches(QUIETO + CIERRE) && (firme || !r.startsWith("importa"));
            if (quieto && (firme || solo && coma) || r.matches("(?:no )?" + LUEGO + CIERRE) || r.matches(BORRA + CIERRE) || pausa && r.matches(PAUSA)) return null;
            if (ORDEN_SUELTA.matcher(r).find() && !pausa && (firme || solo && coma) && !(aOtro(b) && !firme && !coma)) return r;
        }
        return "";
    }
    private static final Pattern ESPERA_YA = Pattern.compile("^(?<b>.+?) (?:esper[ae]|esperate|esperese|aguant[ae]|no esper[ae])$");
    private static final Pattern ESPERA = Pattern.compile("^(?<b>.+?)(?:, | (?:no|ah|ay|uy|un momento)[ ,]+)(?:(?:no|ah|ay|uy|un momento)[ ,]+)*(?:esper[ae]|esperate|esperese|aguant[ae]|un momento)(?: un (?:momento|segundo|minuto|momentico|segundito))?$");

    // ── «Llame a mamita, mejor no» ──
    private static String arrepentido(String texto, String t, String l, boolean dentro) {
        String e = equivocado(texto, t, l, dentro); if (e != null) return e;
        // «…ah no no lo mande, llame a mamita»: lo último es lo que vale
        Matcher k = CAMBIA.matcher(l);
        if (k.matches() && mismo(l.substring(0, k.end("b")), k.group("v")) && !deMensaje(l.substring(0, k.end("b")), k.group("c"), true)) { String p = Ordenes.entender(t.substring(k.start("n"))); return p == null ? "" : p; }
        Matcher m = COLA.matcher(l);
        if (m.matches()) {
            String r = cola(texto, t, l, m, false, dentro);
            // «Escríbele a Juan que no mande nada, mejor no»: el primer «no» es del mensaje y el último no. Se prueba cada vez más al final
            for (int i = 0; r == null && i < 4; i++) { m = Pattern.compile("^(?<b>.{" + (m.end("b") + 1) + "," + COLA_FIN).matcher(l); if (!m.matches()) break; r = cola(texto, t, l, m, false, dentro); }
            return r != null ? r : giro(texto, t, l, dentro);
        }
        m = FIN_SUELTO.matcher(l); String r = !m.matches() || texto.contains("?") || DICTA.matcher(l).find() ? null : cola(texto, t, l, m, true, dentro);
        return r != null ? r : giro(texto, t, l, dentro);
    }
    // ── El giro: «…, no no, así está bien», «…, bueno no, después», «…, espérese que la reviso», «…, mejor a las 4» ──
    // Después de arrepentirse vale lo último: si ahí hay otra orden, esa; si solo cambia la hora o la cosa, la misma orden con eso; si no hay
    // nada que hacer, nada. Con lo que se envía, se llama, se publica o se borra, la duda es no hacerlo y decirlo.
    private static final String CIERRE = "(?:[ ,]+(?:por favor|porfa|gracias|nexa|ya|no|mejor|pues|parce|si|mas bien|todavia))*",
        QUIETO = "(?:(?:asi|ya|ahi) (?:esta|estaba|quedo|va|queda|como esta) ?(?:bien|bueno|perfecto|listo)?|esta bien(?: asi| ahi| como esta)?|dej(?:al|el)[oa](?: (?:asi|quiet[oa]|ahi|como (?:esta|estaba)))?|dej[ae] (?:asi|quieto|eso|eso (?:asi|quieto))|como (?:esta|estaba)|asi|nada|(?:no )?(?:hace falta|importa|es necesario)|olvid[ae]?(?:l[oa]|te|se)?(?: de)?(?: eso)?|ya no(?: quiero)?)",
        LUEGO = "(?:(?:mejor )?(?:despues|mas tarde|luego|otro dia|otro momento|en otro momento|al rato|mas rato|ahorita no|mas adelante|todavia no|aun no)(?: (?:te|le) (?:digo|aviso|cuento|llamo)| (?:lo|la) (?:hago|llamo|miro|mando|publico|hacemos)| mejor)?)",
        BORRA = "(?:(?:borr|elimin|cancel|anul|quit|par|deten|detenga|fren)[aei]?(?:l[oa]|me l[oa])?(?: (?:eso|ese|esa|esto|todo|(?:el|ese) mensaje|la orden|lo que dije))?|descart[ae](?:l[oa]| eso)?)",
        PAUSA = "que .*|(?:(?:la|lo|le|los|las) )?(?:reviso|miro|pienso|leo|veo|busco|confirmo|pregunto|corrijo|cambio|arreglo) ?.*|un (?:momento|segundo|minuto|momentico|segundito|poco)|ahi|tantico|tantito";
    private static final Pattern GIRO = Pattern.compile("(?<m>(?:[ ,]+(?:no esper(?:e|es|a|ate|ese)|" + PARTE + ")" + F + ")+)(?<s>[ ,]+)(?<r>.+)$"), FIRME = Pattern.compile("(?:^|[ ,])(?:no no|(?:bueno|ah|ay|uy|oh|eh|perdon|pues|esper[ae]|esperate|esperese|mejor|pensandolo bien|ya)[ ,]+no|no[ ,]+mejor|esper[ae]s?|esperate|esperese|aguant[ae]|un momento)(?:$|[ ,])"),
        DESHACE = Pattern.compile("^(?<b>.+?)(?<c>[ ,]+(?:borr|elimin|anul|cancel)[aei](?:l[oa]| eso| ese mensaje| el mensaje))(?:[ ,]+(?:por favor|porfa|gracias|ya|mejor))*$");
    private static final String NH = "(?:[0-9]{1,2}(?::[0-9]{2})?|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)", PARTE_DIA = "(?: (?:de|en|por) la (?:manana|tarde|noche|madrugada)| del mediodia| ?[ap] ?m)";
    private static final String HORA = "(?:(?:a|para|pa) las? " + NH + "(?: y (?:media|cuarto|[0-9]{1,2}|cinco|diez|quince|veinte|veinticinco)| menos (?:cuarto|cinco|diez|veinte))?" + PARTE_DIA + "?|al mediodia|a (?:la )?medianoche|en (?:una?|media|[0-9]+|dos|tres|cinco|diez|quince|veinte|treinta) (?:horas?|minutos?))",
        DIA = "(?:(?:para |pa )?(?:el )?(?:hoy|pasado manana|manana(?! es)|lunes|martes|miercoles|jueves|viernes|sabado|domingo))";
    private static final Pattern CUANDO = Pattern.compile("^(?:mejor |es |era |para |que sea )*(?<x>" + HORA + "|" + DIA + "(?: " + HORA + ")?)" + CIERRE + "$"), UNA_HORA = Pattern.compile(B + HORA + F), UN_DIA = Pattern.compile("(?<!(?:de|en|por) la )" + B + DIA + F),
        OTRA_COSA = Pattern.compile("^(?:mejor |es |era )*(?<x>(?<art>el|la|los|las) (?<q>.+?))" + CIERRE + "$"), COSA_DE = Pattern.compile("^(?<a>.*?" + B + "(?:el|la|los|las|mi|mis|un|una) [a-zñ]+) (?:de|del|que|para) .+$"), VERBO_COSA = Pattern.compile("^(?<a>" + RELLENO + "(?:(?:me |le )?(?:" + una(MANDA) + ")" + PEGA + ")) (?:el|la|los|las|mi|mis|al?|un|una) .+$");
    private static final String TOCA_A_OTROS = "(?s).*\"tipo\":\"(?:whatsapp|responder|escribir|llamar|publicar|borrar\\w*|rutina_borrar|recordatorio_quitar|recordatorio_hecho|apagar|enviar|tocar)\".*";
    private static String duda(String c) { return decir("No mandé nada: no supe si «" + c.replaceAll("^[ ,]+", "") + "» era para mí o parte del mensaje. Si era del mensaje, repítelo diciendo «tal cual»."); }
    private static boolean aOtro(String b) { Matcher d = DICTA.matcher(b); return d.find() && !d.group().matches("(?:recuerd|recorda|acuerd|anot|apunt|agend|publi)[a-z]*(?:me)?.*"); }
    private static String giro(String texto, String t, String l, boolean dentro) {
        if (texto.contains("?") || l.length() > 500) return null; Matcher g = GIRO.matcher(l);
        for (int de = 1; de < l.length() && g.find(de); de = g.start() + 1) {
            String b = l.substring(0, g.start()).replaceAll("[ ,]+$", ""), m = g.group("m").replaceAll("[ ,]+", " ").trim(), r = g.group("r"), sep = g.group("m") + g.group("s"); int ini = g.start("r");
            if (m.matches(".*no esper(?:e|es)") && r.matches("(?:mas|tanto|a que|a|hasta)(?!.*(?:tarde|rato|adelante))(?:[ ,]+.*)?") || m.matches(".*(?:esper[ae]|aguant[ae])") && r.matches("(?:[0-9]+|un|una|unos|dos|tres|cinco|diez|media) (?:segundos?|segunditos?|minutos?|minuticos?|horas?) .+")) continue;      // «no espere más» es que corra; «abre X, espera 2 segundos, abre Y»
            if (m.equals("un momento") && !sep.trim().startsWith(",")) continue;      // «baja un momento lo que suena»: es por cuánto
            boolean firme = FIRME.matcher(m).find(), solo = m.equals("no"), pausa = firme && m.matches(".*(?:esper|aguant|momento).*"), corrige = m.matches(".*(?:mentira|digo|perdon).*");
            if (!firme && !m.matches("(?:.* )?(?:no|mejor|mentiras?|digo|perdon)(?: .*)?") || relleno(b) || TITULO_VACIO.matcher(b).matches() || ENLACE.matcher(b).matches() || b.endsWith(" y")) continue;
            boolean quieto = r.matches(QUIETO + CIERRE) && (firme || !r.startsWith("importa")), luego = r.matches("(?:no )?" + LUEGO + CIERRE), borra = r.matches(BORRA + CIERRE), espera = pausa && r.matches(PAUSA), nada = quieto && (firme || solo && sep.matches("(?s),.*") || m.equals("mejor") && r.matches("(?:dej|no |olvid).*")) || luego || borra || espera;
            if (pausa && !m.contains("no") && !nada && ORDEN_SUELTA.matcher(r).find()) continue;
            boolean orden = !nada && ORDEN_SUELTA.matcher(r).find() && !VERBO_NO.matcher(r).find(); Matcher h = CUANDO.matcher(r), o = OTRA_COSA.matcher(r); boolean hora = !nada && !orden && h.matches(), cosa = !nada && !orden && !hora && o.matches();
            if (aOtro(b)) {
                String k = b.substring(DICTAR(b)); if (deMensaje(b, m, false) && !(firme && borra) || LITERAL.matcher(l).find()) continue; String p = Ordenes.sinMirarElNo(t.substring(0, b.length())); if (p == null) continue;
                boolean coma = sep.matches("(?s)\\s*,.*"), completo = !k.trim().isEmpty() && !sinVerbo(k.replaceFirst("^.*?(?:^| )(?:que|si|diciendo(?:le)?) ", "").trim());
                if (nada) { if (dentro) return ""; if (!completo && !firme) continue; return firme && (borra || coma) || borra ? decir(p.matches("(?s).*\"tipo\":\"publicar\".*") ? "Listo, no publiqué nada." : "Listo, no mandé nada.") : duda(t.substring(b.length())); }
                if (orden && !corrige && (firme || solo && sep.trim().endsWith(",")) && !pausa) { String q = Ordenes.entender(t.substring(ini)); return q == null ? dentro ? "" : decir("No mandé nada. Dime otra vez qué quieres.") : q; }
                if (hora && UNA_HORA.matcher(k).find() && !corrige) { Matcher u = UNA_HORA.matcher(k); String una = ""; while (u.find()) una = u.group(); return dentro ? "" : decir("No mandé nada. ¿Es " + una + " o " + h.group("x") + "? Dímelo otra vez completo."); }
                if (firme && !corrige && (coma || r.matches("(?:que|no|asi|ya) .+")) && !orden && completo) return dentro ? "" : duda(t.substring(b.length()));
                continue;
            }
            if (DICTA.matcher(b).find() && !hora && !b.matches(RELLENO + "publi.*") && deMensaje(b, m, false)) continue;
            String p = Ordenes.sinMirarElNo(t.substring(0, b.length())); if (p == null || p.contains("\"modo\":\"falsa\"")) continue;
            if (p.startsWith("[{\"tipo\":\"emergencia\"")) return p;                         // aquí la duda nunca quita la ayuda
            boolean delicado = p.matches(TOCA_A_OTROS);
            if (nada) return dentro ? "" : decir(p.contains("\"tipo\":\"publicar\"") ? "Listo, no publiqué nada." : p.contains("\"tipo\":\"llamar\"") ? "Listo, no llamé." : p.contains("\"tipo\":\"recordatorio\"") ? "Listo, no guardé nada." : "Listo, no hago nada.");
            if (orden && (firme || m.contains("mejor") || solo && sep.trim().endsWith(","))) { String q = Ordenes.entender(t.substring(ini)); if (q != null) return q; if (delicado) return dentro ? "" : decir("No hice nada. Dime otra vez qué quieres."); continue; }
            if (hora && p.matches("(?s).*\"tipo\":\"(?:recordatorio|alarma|programar)\".*")) { String q = Ordenes.entender(otraHora(t.substring(0, b.length()), t.substring(ini + h.start("x"), ini + h.end("x")))); return q != null ? q : dentro ? "" : decir("No guardé nada. Dímelo otra vez solo con la hora que quieres."); }
            if (r.matches("(?:a|al) (?!las? )[a-zñ]+(?: [a-zñ]+){0,2}") && p.contains("\"tipo\":\"llamar\"") && (!solo || sep.trim().endsWith(","))) return Ordenes.entender("llama " + t.substring(ini));
            if (cosa) {
                String x = t.substring(ini + o.start("x"), ini + o.end("x")), de2 = Ordenes.llano(x), q = null; Matcher c = COSA_DE.matcher(b), v = VERBO_COSA.matcher(b);
                if (o.group("q").matches("(?:de|del|que|para) .+") || o.group("q").matches("(?:de|del)")) { if (c.matches()) q = Ordenes.entender(t.substring(0, c.end("a")) + x.substring(o.group("art").length())); }
                else if (v.matches() && !(solo && !sep.trim().endsWith(",") && !delicado)) q = Ordenes.entender(t.substring(0, v.end("a")) + " " + x);
                if (q != null && q.replaceAll("[^\"]*\"tipo\":\"([a-z_]+)\".*", "$1").equals(p.replaceAll("[^\"]*\"tipo\":\"([a-z_]+)\".*", "$1"))) return q;
                if (q != null && !delicado && firme) return q;
            }
            if (!delicado && firme && (!m.contains("mejor") && !corrige || r.startsWith("que ") || m.endsWith("mejor no"))) return dentro ? "" : decir("Listo, no hago nada.");
            if (delicado && !corrige && (firme || solo && sep.trim().endsWith(","))) return dentro ? "" : decir(p.contains("\"llamar\"") ? "No llamé. Dime otra vez a quién." : "No hice nada. Dime otra vez qué quieres.");
        }
        Matcher d = DESHACE.matcher(l);
        if (d.matches() && !relleno(d.group("b")) && !ENLACE.matcher(d.group("b")).matches() && !l.startsWith("y ", Math.min(l.length(), d.start("c") + 1))) {
            String b = d.group("b"), p = Ordenes.sinMirarElNo(t.substring(0, b.length())); if (p == null || !p.matches(TOCA_A_OTROS) || p.startsWith("[{\"tipo\":\"tocar\"")) return null;
            return dentro ? "" : aOtro(b) ? duda(t.substring(b.length(), d.end("c"))) : decir("Listo, no hago nada.");
        }
        return null;
    }
    private static final Pattern VERBO_NO = Pattern.compile("^" + BORRA + "$");
    private static int DICTAR(String b) { Matcher d = DICTA.matcher(b); return d.find() ? d.end() : 0; }
    /** La misma orden con la hora o el día de última. Si antes dijo «de la tarde» y ahora no, sigue siendo la tarde. */
    private static String otraHora(String b, String x) {
        String l = Ordenes.llano(b), lx = Ordenes.llano(x); boolean conHora = UNA_HORA.matcher(lx).find(), conDia = UN_DIA.matcher(lx).find(); if (l.length() != b.length()) return b + " " + x;
        if (conHora) { Matcher m = UNA_HORA.matcher(l); int a = -1, z = -1; while (m.find()) { a = m.start(); z = m.end(); } if (a >= 0) { Matcher p = Pattern.compile(PARTE_DIA + "$").matcher(l.substring(a, z)); String parte = p.find() && !Pattern.compile(PARTE_DIA + "$").matcher(lx).find() && lx.matches(".*las? .*") ? b.substring(a + p.start(), z) : ""; b = b.substring(0, a) + (conDia ? "" : x + parte) + b.substring(z); if (!conDia) return b.replaceAll("\\s+", " ").trim(); } }
        l = Ordenes.llano(b); if (conDia && l.length() == b.length()) { Matcher m = UN_DIA.matcher(l); int a = -1, z = -1; while (m.find()) { a = m.start(); z = m.end(); } if (a >= 0) return (b.substring(0, a) + x + b.substring(z)).replaceAll("\\s+", " ").trim(); }
        return (b.trim() + " " + x).replaceAll("\\s+", " ");
    }

    /** «Llama a mamita, no, era para otra persona», «dile a Nati que ya voy, era para mamita»: se nombró a quien no era. */
    private static final Pattern ERA = Pattern.compile("^(?<b>.+?)(?<p>(?:[ ,]+" + PARTE + F + ")*)(?<s>[ ,]+)(?:era|es|iba|eso (?:era|es)) para (?<q>(?!eso|esto|hoy|manana|que |cuando|nadie|nada|tanto|menos)[a-zñ]+(?: [a-zñ]+){0,3})$");
    /** «Llame a Nati ah no espere a mamita», «…no a mamita mejor»: la última persona. En un mensaje no se adivina: se pregunta. */
    private static final Pattern OTRA_PERSONA = Pattern.compile("^(?<v>" + RELLENO + "(?:llama|llame|marca|marque)(?:me|le)?) (?:a|al) (?<x>[^,]+?)(?<p>(?:[ ,]+(?:" + PARTE + "|es|esper[ae]) *)+?)[ ,]+(?<y>(?:a|al) (?!las? )[a-zñ]+(?: [a-zñ]+){0,2}?)(?<f> mejor)?$"),
        OTRO_DESTINO = Pattern.compile("^(?<b>.+?)(?:[ ,]+" + PARTE + F + ")*[ ,]+(?:digo|perdon|mentiras?|que digo)[ ,]+(?:(?:es |era |mejor )?)(?:a|al) (?!las? )[a-zñ]+(?: [a-zñ]+){0,2}$");
    private static String equivocado(String texto, String t, String l, boolean dentro) {
        Matcher o = OTRA_PERSONA.matcher(l); String corr = o.matches() ? o.group("p") : "";
        if (o.matches() && !texto.contains("?") && (corr.matches(".*(?:perdon|mentira|digo|esper|aguant).*") || o.group("f") != null || corr.matches(".*(?:ah|ay|uy) no.*"))) return Ordenes.entender("llama " + t.substring(o.start("y"), o.end("y")));
        o = OTRO_DESTINO.matcher(l);
        if (o.matches() && DICTA.matcher(o.group("b")).find() && !o.group("b").matches("(?:.*[ ,])?(?:que|y|o|si|lo|me|te|se|le|ped[a-z]*|pid[a-z]*|di|doy|da|dar)")) { String p = Ordenes.sinMirarElNo(t.substring(0, o.end("b"))); if (p != null && p.matches("(?s).*\"tipo\":\"(?:whatsapp|responder)\".*")) return dentro ? "" : decir("No mandé nada. Dime otra vez a quién y qué le digo."); }
        // «Llama a Nati espérese», sin pausa: con lo que se dicta se pregunta, porque puede ser del mensaje
        o = ESPERA_YA.matcher(l);
        if (o.matches() && !texto.contains("?") && !relleno(o.group("b")) && !ENLACE.matcher(o.group("b")).matches() && !TITULO_VACIO.matcher(o.group("b")).matches()) {
            String b = o.group("b"), p = Ordenes.sinMirarElNo(t.substring(0, b.length())); boolean otro = aOtro(b);
            if (p != null && !p.contains("\"emergencia\"") && !p.matches("\\[\\{\"tipo\":\"(?:musica|video|buscar)\".*") && (!otro || b.matches(".* que (?:si|no|ok|listo|bueno|claro|gracias|bien|de una)") || CON_VERBO.matcher(b.substring(DICTAR(b))).matches() && !deMensaje(b, "espere", false))) return dentro ? "" : otro ? duda(t.substring(b.length())) : decir("Listo, espero: no hice nada.");
        }
        o = ESPERA.matcher(l);
        if (o.matches() && !relleno(o.group("b")) && !deMensaje(o.group("b"), "espere", false)) {
            String p = Ordenes.sinMirarElNo(t.substring(0, o.end("b"))); if (p != null && l.endsWith("un momento") && !p.matches(TOCA_A_OTROS)) return null;      // «baja el volumen, un momento»: es por cuánto
            if (p != null && !p.contains("\"emergencia\"")) return dentro ? "" : decir(p.matches("(?s).*\"tipo\":\"(?:whatsapp|responder)\".*") ? "Listo, espero: no mandé nada." : "Listo, espero: no hice nada.");
        }
        Matcher m = ERA.matcher(l); if (!m.matches() || texto.contains("?")) return null;
        String b = m.group("b"); if (b.matches("(?:.*[ ,])?(?:que|y|o|si|como|porque|eso|esto|esta|este|lo|el|la)")) return null;
        Matcher d = DICTA.matcher(b); boolean seguro = !m.group("p").isEmpty() || m.group("s").contains(","), dictado = d.find(); if (!seguro && l.startsWith("es ", m.end("s"))) return null;
        if (dictado && !seguro) { String k = b.substring(d.end()).replaceFirst("^.*? (?:que|si) ", ""); if (k.matches("(?:el|la|los|las|mi|mis|su|tu|un|una|eso|esto|lo|ese|esa|esos|esas) .*") || k.split(" ").length < 2) return null; }
        String p = Ordenes.sinMirarElNo(t.substring(0, m.end("b"))); if (p == null || !p.matches("(?s).*\"tipo\":\"(?:llamar|whatsapp|responder)\".*")) return null;
        if (dentro) return "";
        return decir(p.contains("\"llamar\"") ? "No llamé. Dime otra vez a quién." : "No mandé nada. Dime otra vez a quién y qué le digo.");
    }
    private static String cola(String texto, String t, String l, Matcher m, boolean suelto, boolean dentro) {
        String b = m.group("b").replaceAll("[ ,]+$", ""), c = m.group("c").trim(), v = suelto ? null : m.group("v");
        if (Pattern.compile("(?i)(?<!\\p{L})cancel(?:é|ó)(?!\\p{L})").matcher(t.substring(b.length())).find()) return null;      // «ya lo cancelé» lo cuenta
        if (VACIO.matcher(b).matches()) return null;                                       // «mejor no», a secas, es una respuesta
        if (v != null && !mismo(b, v)) return null;                                        // «ponga música y no la suba»: es otra cosa
        if (deMensaje(b, c, v != null)) return null;
        if (DICTA.matcher(b).find()) {
            boolean seguro = v != null && c.matches(",? ?(?:" + PARTE + ")[ ,].*") || c.matches(".*(?:cancel|olvid).*");
            String p = Ordenes.sinMirarElNo(t.substring(0, b.length())); if (p == null && Ordenes.sinMirarElNo(texto) == null) return null;
            if (dentro) return "";
            boolean envia = p != null && p.matches("(?s).*\"tipo\":\"(?:whatsapp|responder|escribir)\".*");
            return decir(!envia ? (b.matches(RELLENO + "publi.*") ? "Listo, no publiqué nada." : "Listo, no guardé nada.") : seguro ? "Listo, no mandé nada." : "No mandé nada: no supe si «" + c.replaceAll("^[ ,]+", "") + "» era para mí o parte del mensaje. Si era del mensaje, repítelo diciendo «tal cual».");
        }
        if (b.endsWith(" y") && c.startsWith("dej")) return null;                          // «ponlo ahí y déjalo quieto»
        b = b.replaceAll("[ ,]+(?:y|pero|e)$", ""); if (b.matches("(?:.*[ ,])?(?:que|o|es|era|para|por|de|una?|el|la|lo|si|como|en)")) return null;      // «¿es verdad o mentira?»
        if (suelto && !Pattern.compile("^" + RELLENO + MANDA_FORMA).matcher(b).find()) return null;      // «ese no»
        if (TITULO_VACIO.matcher(b).matches()) return null;                                // «pon la canción Ya no»
        String p = Ordenes.entender(t.substring(0, b.length())), todo = Ordenes.sinMirarElNo(texto);
        if (p == null && todo == null || todo != null && todo.contains("\"modo\":\"falsa\"")) return null;
        // «Llame a la ambulancia, no, no…» puede ser el susto: solo la frena un «no la llame» o un «mejor no»
        if (p != null && p.startsWith("[{\"tipo\":\"emergencia\"") && !p.contains("\"modo\":\"falsa\"") && !p.contains("\"modo\":\"prueba\"") && v == null && !c.matches(".*(?:mejor|cancel|olvid|falsa|mentira|dej).*")) return p;
        if (p != null && p.matches("^\\[\\{\"tipo\":\"(?:musica|video|buscar)\".*") && v == null && (suelto || c.matches("(?:ya no|mentiras?|dejal[oa]|dejel[oa]|olvidal[oa]|olvidel[oa]|cancela|cancele)"))) return null;
        if (suelto && (p == null || Pattern.compile(B + "(?:que|si|como|porque)" + F).matcher(b).find())) return null;
        return dentro ? "" : decir("Listo, no hago nada.");
    }
    /** ¿El verbo que se retira es el de la orden? «Mándele… no lo mande», «llame… no la llame», «lo que sea… no lo haga». */
    private static boolean mismo(String b, String v) {
        String inf = PROHIBE.get(v)[0]; if (inf.equals("hacer")) return true;
        if (DICTA.matcher(b).find()) return inf.matches(AL_MENSAJE);
        Matcher m = Pattern.compile(B + "(" + una(MANDA) + "|" + una(INF) + "|" + una(PROHIBE) + ")" + PEGA + F).matcher(b);
        while (m.find()) { String[] x = MANDA.get(m.group(1)); if (x == null) x = INF.get(m.group(1)); if (x == null) x = PROHIBE.get(m.group(1)); if (x != null && (x[0].equals(inf) || x[0].matches("llamar|marcar|timbrar") && inf.matches("llamar|marcar|timbrar"))) return true; }
        return false;
    }
    /** ¿El final («mejor no», «no lo mande») es parte de lo que se dicta? */
    private static boolean deMensaje(String b, String c, boolean retira) {
        Matcher d = DICTA.matcher(b); if (!d.find()) return false;
        if (retira && c.matches("(?:.*[ ,])?no (?:me|te|se me) .*")) return true;           // «…no me escriba» se lo dice a la otra persona
        String k = b.substring(d.end()); Matcher q = Pattern.compile("(?:^| )(?:que diga|diciendo(?:le)?(?: que)?|que|si)(?: |$)|: ?").matcher(k);
        boolean nota = d.group().matches("(?:recuerd|recorda|acuerd|anot|apunt|escrib[ea]$|agend|traduc|public).*");
        if (q.find()) k = k.substring(q.end()); else { k = k.trim(); return nota && (k.isEmpty() && d.group().startsWith("escrib") || ENLACE.matcher(k).matches()); }
        k = k.trim(); if (k.isEmpty() || ENLACE.matcher(k).matches()) return true;
        // «…ah no no», «…, no, no lo haga», «…, cancele»: nadie dicta eso detrás de un mensaje completo
        if (c.matches(",? ?(?:(?:ah|ay|uy|oh|no|espera|espere|perdon|mentiras?)[ ,]+)+(?:no|cancel|olvid).*|,? ?cancel.*")) return false;
        String[] p = k.split("(?:^|[ ,]+)(?:que|porque|pero|y|pues)[ ]+|, "); String u = p.length == 0 ? "" : p[p.length - 1].trim();
        if (Pattern.compile(" y (?:a|al) [a-zñ ]+$").matcher(k).find()) return false;       // «…y a mamita mejor no»: no se sabe a quién sí
        if (c.matches("(?:dejal[oa]|dejel[oa]|dej[ae] asi|ya no|no gracias|mentiras?).*") && !sinVerbo(u)) return c.matches("(?:dejal|dejel|deja asi|deje asi|no gracias).*");
        return sinVerbo(u);
    }

    // ── «No suba el volumen» ──
    private static final class C { int a, z; String forma, verbo, cosa, frente = "", cuando = ""; boolean usted; }
    /** Lo que la frase pide que no, sin contar lo dictado. a y z: desde dónde y hasta dónde llega ese «no» en la frase. */
    private static List<C> clausulas(String l, String original) {
        List<C> r = new ArrayList<>(); Matcher d = DICTA.matcher(l), m = NO.matcher(l); int desde = 0, dicta = -1;
        while (d.find()) { String antes = l.substring(0, d.start()); if (!antes.matches("(?:.*" + "(?<![a-zñ]))?(?:" + NEG + CLI + "|deja de |deje de )")) { dicta = d.start(); break; } }
        while (m.find(desde)) {
            desde = m.end(); if (dicta >= 0 && m.start() > dicta) break;
            String s = m.group("s1") != null ? m.group("s1") : m.group("s2") != null ? m.group("s2") : m.group("s3"), i = m.group("i1") != null ? m.group("i1") : m.group("i2") != null ? m.group("i2") : m.group("i3") != null ? m.group("i3") : m.group("i4");
            String[] v = s != null ? PROHIBE.get(s) : INF.get(i);
            Matcher dn = DOBLE_NO.matcher(l.substring(m.end())); if (dn.find() && v[0].matches("dejar|parar")) { desde += dn.end(); continue; }
            // «No me dejes olvidar», «que no se me pase»: es pedir que se lo recuerden. «No llamé» es algo que ya pasó
            if (v[0].equals("dejar") && l.substring(m.end()).matches(" (?:olvid|pasar|que (?:se )?(?:(?:me|nos) )?(?:olvid|pas)).*") || v[0].equals("pasar") && m.group().matches(".*\\bse (?:me|nos|te|le) pas.*")) return new ArrayList<>();
            if (s != null && original.length() == l.length() && USTED.contains(s) && original.substring(m.start(), m.end()).trim().matches("(?s).*[éÉ]")) continue;
            if (original.length() == l.length() && original.substring(m.start(), m.end()).matches("(?is).*\\bs[éÉ] .*")) continue;      // «no sé, suba el volumen»
            if (v[0].equals("entrar") && l.substring(m.end()).matches(" (?:semana|las|los|la|el|ellos|ellas|todos|nosotros) .*")) continue;      // «no entre semana»
            int ini = r.isEmpty() ? 0 : r.get(r.size() - 1).z; String antes = l.substring(Math.min(ini, m.start()), m.start()).replaceAll("^[ ,]+", ""), a = antes.replaceAll("[ ,]+$", "");
            boolean sin = l.startsWith("sin ", m.start()), vacio = VACIO.matcher(a).matches(), corte = antes.matches("(?s).*,\\s*|.* (?:y|pero|e|ni|mejor|solo|ah|ay|uy) ");
            C c = new C();
            if (!vacio && !sin) {
                String f = a.replaceFirst("^" + RELLENO, "");
                if (soloCuando(a)) c.cuando = a;
                else if (FRENTE.matcher(f).matches() && !corte && !Pattern.compile(" (?:que|" + una(MANDA) + ")" + F).matcher(f.replaceFirst("^\\S+", "")).find()) c.frente = f;
                else if (MOTIVO.matcher(a).matches()) continue;
            }
            int fin = l.length(); Matcher h = (v[0].matches(GUARDA) ? HASTA_DICHO : HASTA).matcher(l); int de = m.end(); while (h.find(de)) { if (h.start() == m.end() && l.startsWith(" sol", h.start())) { de = h.start() + 1; continue; } fin = h.start(); break; }
            // «No espere más y llame a la policía»: lo que se niega es esperar
            if (v[0].matches("esperar|demorar")) { int y = l.indexOf(" y ", m.end()); if (y >= 0 && y < fin && ORDEN_SUELTA.matcher(l.substring(y + 3)).find()) fin = y; }
            // «No pongas salsa pon vallenato»: el mismo verbo, ahora mandando, abre lo que sí se quiere
            Matcher otra = Pattern.compile("(?<= [a-z0-9ñ]{2,40}) (?=(?:" + String.join("|", formas(v[0])) + ")(?:me|le|nos)? )").matcher(l.substring(m.end(), fin)); if (s != null && !v[0].matches(GUARDA) && otra.find() && !l.substring(m.end(), m.end() + otra.start()).matches(".* (?:que|si|me|te|se|le|lo|la|nos|y|o|de|a|para)")) fin = m.end() + otra.start();
            if (sin && !Pattern.compile(B + COSA + F).matcher(l.substring(m.end(), fin)).find() && !(vacio && m.end() < fin)) continue;      // «comentarios sin responder»
            c.cosa = original.length() == l.length() ? original.substring(m.end(), fin).trim() : l.substring(m.end(), fin).trim();
            // Dentro de un título o una búsqueda, el «no» es del título
            if (!vacio && TITULO.matcher(l.substring(0, m.start())).matches() && !corte && !(sin && !a.matches(".*" + B + "(?:busca|busque|googlea|investiga)\\w*.*") && Pattern.compile(B + COSA + F).matcher(l.substring(m.end(), fin)).find())) continue;
            c.a = m.start() - (c.frente.isEmpty() ? 0 : antes.length()); c.z = fin; c.forma = s != null ? s : i; c.verbo = v[0]; c.usted = USTED.contains(s); r.add(c); desde = Math.max(desde, fin);
        }
        return r;
    }

    /** Cómo se manda ese verbo: de tú y de usted. */
    private static List<String> formas(String inf) { List<String> r = new ArrayList<>(); for (Map.Entry<String, String[]> e : MANDA.entrySet()) if (e.getValue()[0].equals(inf)) r.add(e.getKey()); return r; }

    private static final String SIN_SALTO = "No cambié nada: todavía no sé saltarme una rutina. Si quieres, dime que la borre.", AUN_NO = "No cambié nada: todavía no sé dejarlo para después. Dímelo cuando llegue el momento.", SEGURO = "No cambié nada. Si eso ya estaba programado, sigue igual: dime que lo quite.",
        SE_QUITA = "\\[\\{\"tipo\":\"(?:recordatorio_quitar|luego|programar|decir)\".*";
    /** «Hoy nada de rutinas», «mañana no quiero la rutina de la mañana», «la rutina de la noche hoy no»: sin un verbo que prohibir. */
    private static final Pattern RUTINA_NO = Pattern.compile("^" + RELLENO + "(?:" + TIEMPO + "[ ,]+)*(?:(?:ya )?(?:no|nada de|sin|ni) (?:(?:quiero|mas|la|las|mi|mis|el|los|ninguna|esa) )*(?:rutinas?(?: .*)?|buen[oa]s (?:dias|noches)(?: " + TIEMPO + ")*)|(?:(?:la|las|mi|mis|esa) )?rutinas?(?: (?:de )?(?:" + TIEMPO + "|[a-z]+))*[ ,]+no)(?:[ ,]+(?:por favor|porfa|gracias|nexa))*$");
    private static final Pattern NOMBRE_NO = Pattern.compile("^(?<b>.+?)(?:(?:,| y| pero)+ no (?:a |al |el |la |los |las )[a-zñ0-9 ]{2,30}|(?<=" + COSA + ") no (?:al |el |la )" + COSA + ")$");
    private static final Pattern CAMBIA_COSA = Pattern.compile("^" + RELLENO + "(?<v>(?:" + una(MANDA) + ")(?:le|me)?) (?:al |el |la )?" + COSA + ",? no,(?: mejor)? (?<u>(?:al |el |la )" + COSA + "(?: .*)?)$");
    private static final String TODO_AVISO = "(?:(?:las|los|mis|todas|todos|todas las|todos los|todos mis|todas mis|mas) )*(?:notificaciones|mensajes|avisos|whatsapps?|chats|lo que llega|lo que llegue|todo|nada|eso|cosas)(?![a-zñ]).*";
    private static final Pattern DEJA_DE = Pattern.compile("^" + RELLENO + "(?:deja|deje|para|pare) de (?:avisar(?:me)?|anunciar(?:me)?) (?:de |del |sobre |lo de |lo del )(?<q>(?!" + TODO_AVISO + ").+)$");
    private static final Pattern DORMIR = Pattern.compile("^ dormir (?:mas (?:de|alla de)|despues de|pasad[ao]s?) (?<h>las? [a-z0-9: ]+)$");
    private static final Pattern ORDEN_SUELTA = Pattern.compile("^(?:(?:mejor|y|pero|solo|entonces)[ ,]+)*" + MANDA_FORMA),
        NO_MAS = Pattern.compile("^" + RELLENO + "(?:(?:ya )?no mas|basta de|nada de|no tanto|no tanta|demasiad[oa]) (?:de )?(?<q>(?!" + MANDA_FORMA + ")[a-zñ]+(?: [a-zñ]+){0,2}?)[ ,]+(?<n>" + MANDA_FORMA + "(?: .*)?)$");
    private static String prohibido(String texto, String t, String l, boolean dentro) {
        List<C> cs = clausulas(l, t); String ya = Ordenes.sinMirarElNo(texto);
        // «Deja de avisarme de mamita» es solo eso: callar todos los avisos sería otra cosa
        Matcher de = DEJA_DE.matcher(l); if (de.matches() && ya != null && ya.contains("\"tipo\":\"avisos\"")) return dentro ? "" : "[" + Ordenes.paso("recordatorio_quitar", "texto", t.substring(de.start("q"), de.end("q"))) + "]";
        boolean sigue = !cs.isEmpty() && cs.get(cs.size() - 1).z < l.length() && ORDEN_SUELTA.matcher(l.substring(cs.get(cs.size() - 1).z).trim().replaceAll("^[ ,]+", "")).find();
        boolean luego = !cs.isEmpty() && despues(cs.get(0).cuando);
        if (!cs.isEmpty() && !sigue && consciente(ya, cs.get(0).verbo)) return luego && !ya.matches(SE_QUITA) ? dentro ? "" : decir(AUN_NO) : ya;
        if (RUTINA_NO.matcher(l).matches()) return dentro ? "" : decir(SIN_SALTO);
        if (cs.isEmpty()) {
            // «No más ruido, bájale al volumen»: el «no» es el motivo, y la orden es la de después
            Matcher nm = NO_MAS.matcher(l); if (nm.matches()) { String q = Ordenes.entender(t.substring(nm.start("n"))); return q == null || !nm.group("q").matches("(?:la )?(?:musica|canciones)") || !q.startsWith("[") || q.contains("\"tipo\":\"musica\"") ? q : "[" + Ordenes.paso("media", "tecla", "pausa") + "," + q.substring(1); }
            // «No dejes de decirme el resumen»: dos negaciones son un sí, y apagarlo sería lo contrario
            if (ya != null && APAGA.matcher(ya).find() && Pattern.compile(B + NEG + CLI + "(?:dejes?|dejen|pares?|paren) de " + F).matcher(l).find()) return "";
            // «Suba el brillo, no, el volumen»: lo último
            Matcher k = CAMBIA_COSA.matcher(l); if (k.matches()) { String q = Ordenes.entender(t.substring(k.start("v"), k.end("v")) + " " + t.substring(k.start("u"))); if (q != null) return q; }
            // «Llame a mamita no a papá», sin pausa: no se sabe a quién sí
            if (l.matches(RELLENO + "(?:llama|llame|marca|marque)(?:me|le)? (?:a|al) [^,]+ no (?:a|al) [a-zñ ]+")) return dentro ? "" : decir("No hice nada: no me quedó claro a quién sí. Dímelo otra vez, solo con esa persona.");
            // «Suba el volumen pero no el brillo»
            Matcher n = NOMBRE_NO.matcher(l); if (!n.matches() || DICTA.matcher(l).find() || TITULO.matcher(l).matches() ) return null;
            String p = Ordenes.entender(t.substring(0, n.end("b"))); return p == null ? null : p;
        }
        // Lo que queda sin lo prohibido
        List<String> quedan = new ArrayList<>(); int x = 0; boolean condicion = false, hora = false, otra = false;
        for (int i = 0; i <= cs.size(); i++) {
            int hasta = i < cs.size() ? cs.get(i).a : t.length(); C previa = i == 0 ? null : cs.get(i - 1);
            String q = t.substring(Math.min(x, hasta), hasta).trim(); if (i < cs.size()) x = cs.get(i).z;
            for (String s : q.split(", ")) { s = pedazo(s, previa); if (s.isEmpty()) continue; if (soloCuando(Ordenes.llano(s))) hora = true; else otra = true; if (Ordenes.llano(s).matches("(?:cuando|si|apenas|cada|todos|a las?|al|en|dentro de|manana|el|esta|por la|hasta|mientras|antes|despues) ?.*") && Ordenes.sinMirarElNo(s) == null) { condicion = true; continue; } if (!esMotivo(s)) quedan.add(s); }
        }
        if (hora && !otra) { quedan.clear(); condicion = false; }
        if (!quedan.isEmpty()) {
            // «Llame a mamita no llame a papá», de usted y sin pausa: no se sabe a quién sí
            C c = cs.get(0); String antes = l.substring(0, c.a);
            if (c.usted && c.verbo.matches("llamar|marcar|mandar|enviar|escribir|pagar|transferir|comprar|publicar|borrar|eliminar") && !antes.matches("(?s).*,\\s*|.* (?:y|pero|e|ni) ") && mismo(antes, c.forma) && !dentro && Ordenes.sinMirarElNo(String.join(", ", quedan)) != null) return decir("No hice nada: no me quedó claro cuál sí. Dímelo otra vez, solo con lo que quieres.");
            String p = condicion ? null : Ordenes.entender(String.join(", ", quedan)); return p == null || p.startsWith("[{\"tipo\":\"enviar\"") || p.contains("\"destino\":\"aqui\"") ? "" : p;      // «no escriba eso y envíe»: sin saber qué hay escrito, no se envía
        }
        if (condicion) return "";
        C c = cs.get(0); String cosa = Ordenes.llano(c.cosa).replaceAll("^(?:mas|nunca|ya|nada)(?= |$)|(?: (?:mas|nunca|ya|por favor|porfa|gracias|nexa|todavia|aun|por ahora))+$", "").trim(); if (cosa.isEmpty()) cosa = c.frente;
        // De usted, de vos o con rodeos: la misma prohibición de tú, que es como la conocen «Contesto por ti», lo programado y los permisos
        boolean cesa = Pattern.compile(B + "(?:ya|mas|vuelv[ao]s?|dej[ae]s?|par[ae]n?) ").matcher(l.substring(0, Math.min(l.length(), c.z)) + " ").find(); String me = Pattern.compile(B + "me" + F + "|(?:ar|er|ir)me" + F).matcher(l.substring(c.a, Math.max(c.a, c.z))).find() ? "me " : "", como = INF.get(c.verbo)[3] + " " + cosa;
        for (String tu : new String[] { t.substring(0, c.a) + deTu(l.substring(c.a, c.z), c) + t.substring(c.z), cesa ? "ya no " + me + como : "", "no " + me + como }) { String pt = l.startsWith("sin ") ? null : Ordenes.sinMirarElNo(tu.trim()); if (consciente(pt, c.verbo)) return luego && !pt.matches(SE_QUITA) ? dentro ? "" : decir(AUN_NO) : pt; }
        // «Ya no me recuerde lo del banco»: quitar ese recordatorio, que pregunta antes de borrar y dice cuáles hay si no sabe cuál
        if (c.verbo.matches("mandar|enviar|mostrar|decir|leer|poner") && cosa.matches("(?:(?:el|los|las|mas|esos?|la) )*(?:mensajes?|frases?) (?:del dia|de cada dia|diari[oa]s?|de animo)")) { String q = Ordenes.sinMirarElNo("ya no quiero el mensaje del día"); if (q != null) return q; }
        // Lo que Nexa todavía no sabe parar se dice: «listo, no lo hago» sería mentira, porque sigue igual
        String que = CUANDO_FIN.matcher(" " + cosa).replaceFirst("").trim();      // «no reciba llamadas hoy»
        if (que.matches("(?:(?:mas|las|la|mis|ninguna|ni una) )*(?:llamadas?|llamada de .*)") && c.verbo.matches("pasar|mostrar|avisar|poner|anunciar|recibir|aceptar|atender") || que.matches("(?:(?:mas|las|mis|ningunas?) )*llamadas") && c.verbo.matches("contestar|responder") || c.verbo.equals("dejar") && que.matches("(?:entrar|pasar|que (?:me )?(?:entren|pasen|suenen|lleguen|llamen)) ?(?:(?:mas|las|la|mis|ninguna) )*(?:llamadas?)?") && l.contains("llam")) return dentro ? "" : decir("No cambié nada: todavía no sé atajar las llamadas. Si quieres, dime «silencia el celular».");
        if (c.verbo.equals("recibir")) return dentro ? "" : decir(que.matches(".*(?:mensajes?|whatsapps?|correos?|notificaci[a-z]*|avisos?)") ? "No cambié nada: todavía no sé atajar los mensajes. Si quieres, dime «silencia el celular»." : "No cambié nada: eso todavía no lo sé parar.");
        if (((cosa + " " + c.frente).matches(".*(?:^| )rutinas?(?: .*)?") || que.matches("(?:(?:el|la|los|las) )?buen[oa]s (?:dias|noches)") || cosa.matches("buen[oa]s (?:dias|noches).*")) && c.verbo.matches("correr|ejecutar|iniciar|arrancar|abrir|hacer|poner|activar|prender|encender|seguir|usar|repetir|empezar|programar") && !cosa.contains(" cuando ")) return dentro ? "" : decir(SIN_SALTO);
        // Una alarma que ya está puesta vive en el Reloj del teléfono y Nexa no la puede quitar: se dice, nunca «listo»
        if (c.verbo.matches("despertar|levantar") && me.length() > 0 || luego && que.matches("(?:(?:el|la|las|una|otra|mi|mis|ninguna|mas) )*(?:alarmas?|despertador)(?: .*)?")) return dentro ? "" : decir("No puse ninguna alarma nueva. Si ya tenías una" + (cosa.matches(".*(?:^| )las? .*") ? " a esa hora" : "") + ", apágala en el Reloj: todavía no sé quitarlas.");
        if (c.verbo.equals("dejar")) { Matcher h = DORMIR.matcher(" " + cosa); if (h.matches()) { String q = Ordenes.sinMirarElNo("despiértame a " + h.group("h")); return q == null ? "" : q; } }
        if (c.verbo.equals("recordar") && cosa.matches("(?:nada|eso|mas|cosas)?(?: ?(?:hoy|manana|esta (?:noche|tarde|semana)|por hoy))+")) return dentro ? "" : decir("No guardé ningún recordatorio. Los que ya tienes siguen: dime cuál quito.");
        // «No me avise cuando llegue el paquete»: ese aviso, y no todos
        if (c.verbo.equals("avisar") && me.length() > 0 && cosa.matches("(?:cuando|si|que|apenas) .+") && !l.startsWith("sin ")) {
            if (dentro) return ""; if (cosa.matches(".*(?:^| )(?:algo|alguien|notificacion(?:es)?|mensajes?|whatsapps?)") || cosa.matches("(?:cuando|si) (?:me )?(?:escriban|escriben|hablen)")) return "[" + Ordenes.paso("avisos", "modo", "apagar") + "]";
            if (cosa.matches(".*(?:coment|descarg|public|seguidor|like|me gusta).*")) return decir("No apagué ningún aviso. Si son los de Lurveta, dime «ya no me avises de Lurveta».");
            String q = cosa.replaceFirst("^(?:cuando|si|que|apenas) (?:me )?(?:(?:escrib|llegu|llam|respond|contest|llueva|llueve|haya|hay|sea|salga|sale)[a-z]* )?(?:(?:el|la|los|las|un|una|mi|mis|a) )*", "").trim(); int en = q.isEmpty() ? -1 : l.lastIndexOf(q); if (en >= 0) q = t.substring(en, en + q.length()); return q.isEmpty() ? "" : "[" + Ordenes.paso("recordatorio_quitar", "texto", q) + "]"; }
        boolean cosaDe = cosa.matches("lo (?:de|del) .*|de(?:l)? (?!nada|eso|esto|todo).*|el recordatorio.*|la cita.*");
        if ((c.verbo.equals("recordar") && !cosa.startsWith("a ") || c.verbo.equals("avisar") && cosaDe) && !l.startsWith("sin ")) {
            String q = cosa.replaceFirst("^(?:el recordatorio|la cita|eso|nada|que|de que|sobre)(?: |$)", "").replaceFirst("^(?:lo )?(?:del|de la|de los|de las|de)(?: |$)", "").replaceFirst("^(?:el|la|los|las) ", "").trim();
            if (dentro) return ""; int en = q.isEmpty() ? -1 : l.lastIndexOf(q); if (en >= 0) q = t.substring(en, en + q.length());
            return "[" + Ordenes.paso("recordatorio_quitar", "texto", q) + "]";
        }
        String p = ya;
        if (c.verbo.equals("alumbrar")) return p != null && p.contains("\"estado\":\"apagar\"") || dentro ? p == null ? "" : p : "[" + Ordenes.paso("linterna", "estado", "apagar") + "]";
        // «Mañana no llame a Nati»: hoy no hay nada que hacer, y «listo» sería mentira si eso ya estaba programado
        if (luego) return dentro ? "" : decir(SEGURO);
        // Lo que PlanNo ya contesta igual («no abras WhatsApp» → «Listo, no lo hago») se queda como está
        if (p == null && (PlanNo.pura(texto) || c.verbo.matches("avisar|despertar|leer|contestar|responder|recordar"))) return "";      // eso quizá ya lo hace: no se dice que no sin apagarlo
        if (p == null && (cosa.isEmpty() || Ordenes.sinMirarElNo(INF.get(c.verbo)[2] + " " + cosa) == null)) return "";
        return dentro ? "" : decir("Listo, no " + dicho(c, (c.cosa.isEmpty() ? c.frente : c.cosa).replaceAll("(?i)^(?:m[aá]s|nunca|ya|nada)(?= |$)|(?: (?:m[aá]s|nunca|ya|por favor|porfa|gracias|nexa|todav[ií]a|a[uú]n|por ahora))+$", "").trim()));
    }
    /** ¿Es algo que se le dicta para otra persona o para guardarlo? */
    static boolean dictado(String t) { return DICTA.matcher(Ordenes.llano(t)).find(); }
    private static String deTu(String s, C c) { return c.usted ? s.replaceFirst(B + c.forma + F, PROHIBE.get(c.forma)[3]) : s; }
    private static boolean esMotivo(String s) { return Ordenes.llano(s).matches("(?:porque|es que|pues|que|para que|pa que) .*") && Ordenes.sinMirarElNo(s) == null; }
    /** Un pedazo que sí se hace: sin enganches, y con el verbo o la cosa que se callaron («…sino el brillo», «…bájelo»). */
    private static String pedazo(String s, C no) {
        String a; s = s.replaceAll("^[ ,]+|[ ,]+$", "");
        boolean sino = Ordenes.llano(s).matches("(?:sino|solo|solamente|mejor|pero) .*");
        do { a = s; s = s.replaceFirst("(?i)^(?:y|e|pero|sino|mejor|m[aá]s bien|solo|solamente|entonces|tambi[eé]n|ah|ay|no|bueno|pues|ni)(?:[ ,]+|$)", "").replaceFirst("(?i)(?:^|[ ,]+)(?:y|e|pero|mejor|ni|ah|ay|solo)$", "").trim(); } while (!a.equals(s));
        String l = Ordenes.llano(s); if (VACIO.matcher(l).matches()) return ""; if (no == null) return s;
        Matcher m = Pattern.compile("^(" + una(MANDA) + ")(le|lo|la|los|las)((?: (?:un poco|un poquito|mas|ya|porfa|por favor))*)$").matcher(l);
        String cosa = no.cosa.isEmpty() ? no.frente : no.cosa.replaceFirst("(?i) (?:porque|que|es que) .*$", "");
        if (m.matches() && !cosa.isEmpty()) { String tu = MANDA.get(m.group(1))[2], c = Ordenes.llano(cosa); return m.group(2).equals("le") && c.startsWith("a ") ? tu + "le " + cosa + m.group(3) : tu + " " + (c.startsWith("al ") ? "el " + cosa.substring(3) : cosa) + m.group(3); }
        // «No llame a mamita, escríbale que ya voy»: a ella
        m = Pattern.compile("^(" + una(MANDA) + ")le (?!a |al ).+$").matcher(l);
        if (m.matches() && Ordenes.llano(cosa).startsWith("a ") && Ordenes.llano(cosa).split(" ").length <= 4) return s.substring(0, m.end(1) + 2) + " " + cosa + s.substring(m.end(1) + 2);
        m = Pattern.compile("^(?:el|la|los|las|a|al) .*").matcher(l);
        if (sino && m.matches()) return MANDA_TU(no) + " " + s.replaceFirst("(?i) s[ií]$", "");
        return s;
    }
    private static String MANDA_TU(C no) { return INF.get(no.verbo)[2]; }
    /** «no subo el volumen», «no borro tus datos», «no la llamo». */
    private static String dicho(C c, String cosa) {
        String q = (" " + cosa + " ").replace(" mis ", " tus ").replace(" mi ", " tu ").trim(); String yo = INF.get(c.verbo)[1];
        if (q.split(" ").length > 6 || q.contains(" que ") || yo.equals("hago")) return "lo hago.";
        if (q.isEmpty()) return "lo hago."; if (q.startsWith("al ")) return "le " + yo + " " + q + ".";
        return yo + " " + q + ".";
    }
    private static String decir(String t) { return "[" + Ordenes.paso("decir", "texto", t) + "]"; }
}
