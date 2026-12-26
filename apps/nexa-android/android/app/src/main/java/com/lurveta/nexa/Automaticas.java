package com.lurveta.nexa;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 0.7: rutinas que arrancan solas. Lo pidió el 23 de diciembre («hay que agregarle tareas automáticas»): al despertar, al
 * dormir, con los audífonos, en el carro, al llegar o salir de un lugar y a una hora que se repite. Se crean hablando.
 *
 * Aquí se entiende la frase: cuándo («cuando conecte los audífonos», «todos los días a las 6») y qué («pon mi música»), sin
 * importar cuál va primero. Lo que hace es lo mismo que cabe en una rutina. Escribir o llamar nunca va solo: se guarda para
 * preguntarlo cada vez. Pagar, borrar, publicar y apagar el celular no se guardan. Java puro: pruebas/AutomaticasPrueba.java.
 *
 * `cuando`: despertar · dormir · con:audifonos · sin:audifonos · con:carro · sin:carro · con:cargador · sin:cargador ·
 * llega:<lugar> · sale:<lugar> · hora:HH:MM:<repite> (dia, semana:lunes,…)
 */
final class Automaticas {
    private Automaticas() {}

    static final class A {
        String id = "", cuando = "", pasos = "[]", dicho = "";   // dicho: la acción con las palabras de la persona
        boolean activa = true, una, pide;                        // una: solo la próxima vez · pide: hay que preguntar cada vez
        long ultima, t;                                          // t: cuándo cambió por última vez, para juntarla con la de otro celular
    }

    static final String EN_PAUSA = "Tu plan terminó, así que dejé en pausa tus rutinas. No borré ninguna: si lo renuevas, vuelven como estaban. Las que te leen o te avisan algo siguen igual.";
    static final String SIGUEN = " Tu plan terminó: siguen las que te leen o te avisan algo, y las demás están en pausa. Si lo renuevas, vuelven como estaban.";
    /** Las que le leen, le ajustan la lectura o le avisan algo sirven de asistencia: no se pausan aunque el plan termine. Ante la duda, no se pausa. */
    static boolean deAsistencia(String pasos) {
        boolean soloDice = !Rutinas.leer(pasos).isEmpty();
        for (Map<String, String> p : Rutinas.leer(pasos)) { String t = p.getOrDefault("tipo", ""); if (t.matches("lectura|mensajes|agenda|info|ubicacion|alarma|revisar")) return true; soloDice &= t.equals("decir"); }
        return soloDice;                                        // la que solo recuerda algo es un aviso
    }
    /** De las que tocan ahora, las que se hacen de una vez, sin preguntar el plan (asistencia), o las que esperan lo que diga el servidor. */
    static List<A> aparta(List<A> tocan, boolean asistencia) { List<A> r = new ArrayList<>(); for (A x : tocan) if (deAsistencia(x.pasos) == asistencia) r.add(x); return r; }
    /** Las que siguen por hacer: si mientras esperaba el plan o el turno ya se hizo, o la borró, no sale otra vez. */
    static List<A> porHacer(List<A> tocan, List<A> guardadas) { List<A> r = new ArrayList<>(); for (A x : tocan) for (A y : guardadas) if (y.id.equals(x.id) && y.ultima <= x.ultima) r.add(x); return r; }

    // ── La fila: lo que tocó y todavía no se pudo, porque Nexa hablaba, había una llamada, una emergencia o un banco delante ──
    static final class P {
        String id = "", cuando = "";
        long t;                                                  // cuándo pasó lo que la arranca
        boolean dicho, yaNo, plan, bloqueada, avisada, cerrada;  // dicho: su recordatorio ya salió · yaNo: se deshizo (se quitó los audífonos) · plan: falta lo que diga el servidor · cerrada: Android cerró la app mientras esperaba
    }
    static final long TARDE = 60_000L, HACER = 10 * 60_000L, AL_ABRIR = 30 * 60_000L, DECIR = 2 * 3600_000L;
    static boolean conDecir(A a) { if (!a.pide) for (Map<String, String> p : Rutinas.leer(a.pasos)) if ("decir".equals(p.get("tipo"))) return true; return false; }
    /** Lo que recuerda, junto. */
    static String recuerda(String pasos) { StringBuilder b = new StringBuilder(); for (Map<String, String> p : Rutinas.leer(pasos)) if ("decir".equals(p.get("tipo"))) b.append(b.length() > 0 ? " " : "").append(p.getOrDefault("texto", "").replaceAll("[.]*$", ".")); return b.toString(); }
    /** Lo que hace, sin lo que recuerda. */
    static String sinDecir(String pasos) { StringBuilder b = new StringBuilder(); Matcher o = Pattern.compile("\\{[^{}]*\\}").matcher(pasos); while (o.find()) if (!o.group().contains("\"tipo\":\"decir\"")) b.append(b.length() > 0 ? "," : "").append(o.group()); return "[" + b + "]"; }
    /**
     * Qué le toca a una de la fila. `a`: la rutina guardada, o null si la borró, la apagó o suena en otro celular · `libre`: nadie habla ni hay algo más importante · `puede`: lo que hace no necesita desbloquear.
     * Lo que recuerda se dice aunque sea tarde, con su hora, hasta dos horas; después queda el aviso. Lo que hace se hace si todavía tiene sentido: hasta
     * diez minutos después (media hora si espera a que desbloquee) y si no se deshizo lo que la arrancó. Si no, queda un aviso y no se hace.
     */
    static String turno(P p, A a, long ahora, boolean libre, boolean puede) {
        if (a == null) return "fuera";
        long va = Math.max(0, ahora - p.t);
        if (conDecir(a) && !p.dicho) return va > DECIR ? "aviso" : libre ? "decir" : "espera";
        if (!a.pide && Rutinas.leer(sinDecir(a.pasos)).isEmpty()) return "fin";
        if (va > (p.bloqueada ? AL_ABRIR : HACER) || p.yaNo && libre || p.cerrada && !a.cuando.matches("hora:.*|despertar|dormir")) return "tarde";
        return !libre ? "espera" : puede ? "hacer" : "bloqueada";
    }
    /** La señal que deshace a esta: quitarse los audífonos deshace conectarlos. */
    static String opuesta(String s) { return s.startsWith("con:") ? "sin:" + s.substring(4) : s.startsWith("sin:") ? "con:" + s.substring(4) : s.startsWith("llega:") ? "sale:" + s.substring(6) : s.startsWith("sale:") ? "llega:" + s.substring(5) : ""; }
    /** Lo que pasó, dicho a tiempo o tarde: «Son las 8:00 de la noche», «Era para las 8:00 de la noche», «Hace un rato conectaste los audífonos». */
    static String paso(String cuando, long va) { String p = paso(cuando); return va < TARDE || cuando.matches("despertar|dormir") ? p : cuando.startsWith("hora:") ? p.replaceFirst("^(?:Son|Es) ", "Era para ") : "Hace un rato " + minus(p); }
    /** El aviso de una que no se hizo. Si iba a escribir o a llamar, no dice a quién: se ve con el celular bloqueado. */
    static String noAlcance(A a, P p) {
        String que = a.pide ? "preguntarte si lo hacía" : queHace(sinDecir(a.pasos)), h = paso(a.cuando, a.cuando.startsWith("hora:") ? TARDE : 0);
        return h + (p.yaNo ? ", pero cuando pude ya no era así" : p.bloqueada ? ", pero el celular siguió bloqueado" : ", pero en ese momento no pude") + ". No alcancé a " + que + ".";
    }

    /** De las que tocan ahora, las que se hacen con ese plan. "" es que no se sabe: el servidor no contesta hace más de tres días. */
    static List<A> van(List<A> tocan, String plan) { List<A> r = new ArrayList<>(); for (A x : tocan) if (!Limites.sinRutinas(plan) || deAsistencia(x.pasos)) r.add(x); return r; }
    /** ¿Hay que decirle que quedaron en pausa? Una vez, solo si el servidor lo dijo, y nunca en algo que no se interrumpe. */
    static boolean avisaPausa(String plan, boolean yaDicho, boolean callada) { return !plan.isEmpty() && Limites.sinRutinas(plan) && !yaDicho && !callada; }

    /** Las guardadas, a la mano para entender «borra la de los audífonos» y «me voy a dormir» (las pone AutomaticasNexa). */
    static volatile List<A> cargadas = new ArrayList<>();
    static A buscar(String cuando) { for (A a : cargadas) if (a.cuando.equals(cuando) || cuando.startsWith("hora:") && a.cuando.startsWith(cuando)) return a; return null; }

    private static final String AL = "(?:cuando|apenas|en cuanto|tan pronto(?: como)?|cada (?:(?:vez|ves) )?que|siempre que|una vez que|si)(?: yo)?(?: ya)?";
    private static final String OIDO = "(?:los |mis |unos |el |mi )?(?:audifonos|audifono|auriculares|audis|airpods|cascos|diadema|manos ?libres|parlante|bafle|audifonos bluetooth)(?: bluetooth| inalambricos)?";
    private static final String CARRO = "(?:el |al |mi |del )?(?:bluetooth (?:del |de mi |de la )?)?(?:carro|auto|coche|camioneta|camion|taxi|moto)";
    private static final String CARGADOR = "(?:el |al |mi )?(?:cargador|corriente)";
    // cada fila: el código y cómo se dice, ya sin el «cuando» o el «al»
    private static final String[][] SENALES = {
        { "despertar", AL + " (?:me )?(?:despierte|desperte|levante|levanto|despierto|pare de la cama|abra los ojos)|(?:al|despues de) (?:despertar(?:me)?|levantarme|pararme de la cama)|(?:todas las|por las|en las|cada) mananas?(?! a)" },
        { "dormir", AL + " (?:me )?(?:vaya|voy) a (?:dormir|acostar(?:me)?|la cama)|" + AL + " me (?:acueste|acuesto|duerma|duermo)|(?:al|antes de) (?:dormir(?:me)?|acostarme)|(?:todas las|por las|en las|cada) noches?(?! a)" },
        { "sin:audifonos", AL + " (?:me )?(?:desconecte|desconecto|quite|quito|saque|desenchufe) " + OIDO + "|(?:al|cuando se) (?:desconectar|desconecten|quitar(?:me)?|sacar(?:me)?) " + OIDO },
        { "con:audifonos", AL + " (?:me )?(?:conecte|conecto|ponga|pongo|enchufe|use|prenda|coloque) " + OIDO + "|(?:al|con) (?:conectar|poner(?:me)?|enchufar|colocarme|usar)? ?" + OIDO + "(?: puestos| conectados)?" },
        { "sin:carro", AL + " (?:me baje|me bajo|salga|desconecte|apague) (?:del |de la |el |la |de mi )?(?:carro|auto|coche|camioneta|moto)|al (?:bajarme|salir) (?:del |de la |de mi )(?:carro|auto|coche|camioneta|moto)" },
        { "con:carro", AL + " (?:me )?(?:suba|subo|monte|monto|entre|entro|conecte|conecto|este|vaya|prenda|encienda)(?: manejando)?(?: a| en| con)?(?: la| el| mi)? ?" + CARRO + "|" + AL + " (?:(?:este|vaya|voy|estoy) (?:manejando|conduciendo)|maneje|conduzca|manejo|conduzco)|al (?:subirme|montarme|entrar|conectar)(?: a| en| con)?(?: la| el| mi)? ?" + CARRO + "|al (?:manejar|conducir)|en el carro" },
        { "sin:cargador", AL + " (?:lo |la )?(?:desconecte|quite|saque|desenchufe) (?:del |de |el celular del |el celular de )?" + CARGADOR + "|al (?:quitar|desconectar) " + CARGADOR },
        { "con:cargador", AL + " (?:lo |la )?(?:ponga|pongo|conecte|enchufe|deje)(?: el celular| el telefono)? (?:a cargar|cargando|a " + CARGADOR + "|en " + CARGADOR + "|" + CARGADOR + ")(?: el celular| el telefono)?|al (?:ponerlo|poner el celular|conectar)(?: a| en)? ?(?:cargar|" + CARGADOR + ")" },
    };
    private static final String LUGAR = "(?<q>(?:la |el |mi |los |las )?[a-zñ0-9]+(?: (?!(?:" + "pon|ponme|ponte|ponlo|pone|cuentame|leas|pongas|hazme|dame|deja|dejalo|reproduce|marca|revisa|mira|fijate|acuerdate|contesta|silenciate|lee|leeme|recuerdame|acuerdame|avisa|avisame|avisale|dime|dile|prende|apaga|baja|sube|abre|silencia|escribele|llama|quita|activa|desactiva|manda|mandale|que|me|haz|busca|preguntale|enciende|ve|di|le|les|nos|" + DeUsted.ORDEN + ")\\b)[a-zñ0-9]+){0,3})";
    private static final Pattern LLEGA = Pattern.compile("(?:" + AL + " (?:llegue|llego|este llegando|entre|entro|este|pase) (?:a|al|en|por)|al (?:llegar|entrar) (?:a|al|en)) " + LUGAR);
    private static final Pattern SALE = Pattern.compile("(?:" + AL + " (?:salga|salgo|me vaya|me voy|este saliendo) (?:de|del)|al (?:salir|irme) (?:de|del)) " + LUGAR);

    private static final String DIA = "lunes|martes|miercoles|jueves|viernes|sabados?|domingos?";
    private static final Pattern REPITE = Pattern.compile("\\b(?:(?<dia>todos los dias|cada dia|diario|a diario|diariamente|siempre)|(?<sem>entre semana|entra semana|de lunes a viernes|los dias de semana)|(?<fin>(?:los |cada |todos los )?fin(?:es)? de semana)|(?:todos los|los|cada) (?<l>(?:" + DIA + ")(?:(?:,| y| e)? (?:los |el |cada )?(?:" + DIA + "))*)|(?<l2>(?:" + DIA + ")(?:(?:,| y| e)? (?:" + DIA + "))+)|(?:todas las|por las|en las|cada|toda la) (?<parte>mananas?|tardes?|noches?))\\b");
    private static final Pattern HORA = Pattern.compile("\\b(?:a eso de las|como a las|tipo|a las|a la|sean las|sea la) (?<h>\\d{1,2}|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)(?:(?::| y )(?<m>\\d{1,2}|media|cuarto|cinco|diez|quince|veinte|veinticinco))?(?: en punto)?(?<p>(?: de la| por la| en la)? (?:manana|tarde|noche|madrugada)| ?a\\.? ?m\\.?| ?p\\.? ?m\\.?| del dia)?(?= |,|$)|\\b(?<md>al medio ?dia)\\b|\\b(?<mn>a (?:la )?media ?noche)\\b");

    // Sin tildes y sin eñe, del mismo largo que la frase
    private static String llano(String t) { return Codigos.llano(t).replace('ñ', 'n'); }
    private static String esc(String t) { return t.replace("\\", "\\\\").replace("\"", "\\\"").trim(); }
    private static String di(String t) { return "{\"tipo\":\"decir\",\"texto\":\"" + esc(t) + "\"}"; }

    private static final Pattern LISTA = Pattern.compile("^(?:(?:dime|muestrame|leeme|cuales son|que|cuales) )*(?:(?:mis|las|tus) )?(?:rutinas automaticas|automatizaciones|tareas automaticas|cosas automaticas|automaticas)(?: (?:tengo|tienes|hay))?$|^(?:que|cuales cosas|que cosas) (?:haces|hace nexa|vas a hacer|tienes para hacer)(?: tu)? (?:sola|solita|automaticamente|automatico|por tu cuenta|sin que te (?:lo )?(?:pida|diga))$");
    private static final Pattern QUITA = Pattern.compile("^(?<v>borra|borrame|elimina|quita|quitame|olvida|apaga|desactiva|pausa|prende|enciende|activa|ya no(?: hagas| me hagas)?|no hagas mas|deja de hacer) (?:(?:lo|la|eso|la rutina|la automatica|lo automatico|la tarea|lo que haces)(?: automatica)? (?:de|del|que haces) )(?<c>.+)$");

    /** El paso que crea, lista o cambia una automática; un `decir` si no se puede; null si la frase no es de esto. */
    static String entender(String original) {
        String o = original == null ? "" : original.replaceAll("[¿?¡!«»\"]+", " ").replaceAll("\\s+", " ").trim();
        o = o.replaceAll("(?i)^(?:(?:oye|hey|nexa|porfa|por favor|quiero que|necesito que|me gustar[ií]a que|quisiera que|haz que|crea(?:me)? una rutina(?: autom[aá]tica)? (?:que|para que)|ay[uú]dame a que)[ ,]+)+", "").replaceAll("(?i)[ ,]+(?:por favor|porfa|gracias)$", "").replaceAll("[.]+$", "");
        String l = llano(o);
        if (l.isEmpty() || l.length() != o.length()) return null;
        if (LISTA.matcher(l.replace(",", "")).matches()) return "{\"tipo\":\"auto_lista\"}";
        Matcher x = QUITA.matcher(l.replace(",", ""));
        if (x.matches()) { String c = l.contains("rutina") && !l.contains("automatica") && Rutinas.buscar(x.group("c")) != null ? "" : senal(x.group("c")); if (!c.isEmpty() && (buscar(c) != null || l.contains("automatic"))) return "{\"tipo\":\"auto_cambia\",\"modo\":\"" + (x.group("v").matches("prende|enciende|activa") ? "prender" : x.group("v").matches("apaga|desactiva|pausa") ? "apagar" : "borrar") + "\",\"cuando\":\"" + esc(c) + "\"}"; }

        // «Me voy a dormir»: solo si guardó algo para ese momento (con «buenas noches» también arranca, después de su rutina)
        if (l.replace(",", "").matches("(?:bueno |listo |ya )*(?:me voy a (?:dormir|acostar|la cama)|voy a dormir|a dormir|hasta manana)(?: ya)?") && buscar("dormir") != null) return "{\"tipo\":\"auto_ya\",\"cuando\":\"dormir\"}";

        // ── ¿Cuándo? ──
        int a = -1, b = -1; String cuando = "";
        for (String[] s : SENALES) { Matcher m = Pattern.compile("(?:^|(?<=[ ,]))(?:" + s[1] + ")(?=[ ,]|$)").matcher(l); if (m.find()) { a = m.start(); b = m.end(); cuando = s[0]; break; } }
        Matcher h = HORA.matcher(l), r = REPITE.matcher(l);
        boolean hora = h.find(), repite = r.find();
        if (cuando.matches("despertar|dormir") && hora && l.substring(a, b).matches(".*(?:mananas?|noches?)$")) cuando = "";       // «todas las mañanas a las 6» es una hora
        String accion = null; boolean una = false, primero = true;
        if (cuando.isEmpty()) {
            Matcher m = LLEGA.matcher(l); String t = "llega:";
            if (!m.find()) { m = SALE.matcher(l); t = "sale:"; if (!m.find()) m = null; }
            if (m != null && !m.group("q").matches("(?!(?:la |el )?(?:calle|carrera|cra|diagonal|transversal|avenida|av|autopista|portal|torre|bloque) \\d{1,3}\\b).*\\d.*|(?:un|una) .*|acuerdo|tiempo|mi limite")) { a = m.start(); b = m.end(); cuando = t + lugar(o.substring(m.start("q"), m.end("q"))); }
        }
        if (cuando.isEmpty()) {
            if (!repite || !hora) return null;
            // Las dos partes del cuándo se quitan de la frase, vayan donde vayan; lo que queda es la acción
            String parte = r.group("parte") != null ? r.group("parte") : h.group("p") == null ? "" : h.group("p");
            int[] hm = hora(h, parte);
            if (hm == null) return null;
            String dias = r.group("sem") != null ? "semana:lunes,martes,miercoles,jueves,viernes" : r.group("fin") != null ? "semana:sabado,domingo" : r.group("l") != null || r.group("l2") != null ? "semana:" + dias(r.group("l") != null ? r.group("l") : r.group("l2")) : "dia";
            cuando = String.format("hora:%02d:%02d:%s", hm[0], hm[1], dias);
            StringBuilder s = new StringBuilder(o);
            int i1 = Math.min(r.start(), h.start()), f1 = Math.min(r.end(), h.end()), i2 = Math.max(r.start(), h.start()), f2 = Math.max(r.end(), h.end());
            if (f1 > i2) return null;
            s.replace(i2, f2, " "); s.replace(i1, f1, " ");
            accion = s.toString();
            primero = i1 < 4;
        } else { primero = a < 4; accion = primero ? o.substring(b) : o.substring(0, a); if (!primero && b < o.length() && !llano(o.substring(b)).trim().isEmpty()) { String cola = llano(o.substring(b)).trim(); if (!cola.matches("(?:siempre|cada vez|solo|sola|automaticamente|,)+")) return null; } }
        accion = accion.replaceAll("\\s+", " ").replaceAll("^[ ,.;]+|[ ,.;]+$", "").replaceAll("(?i)^(?:(?:entonces|t[uú]|quiero que|haz que|que|y|cuando)[ ,]+)+", "").trim();
        if (accion.isEmpty()) return null;

        // ── ¿Qué? ──
        String la = llano(accion);
        Matcher rec = Pattern.compile("^(?:recuerdame|acuerdame|recordarme|recordame|avisame|hazme acordar|(?:que |para que )?no se me olvide|no me dejes olvidar|dime)(?: que| de| de que)? (?:tengo que |hay que |debo )?(?<t>.+)$").matcher(la);
        boolean recuerda = rec.matches() && !la.matches("dime (?:como|que|cual|cuanto|cuanta|cuantos|quien|la hora|la fecha|mis|los|las|el).*") && !la.matches("(?:avisame|recuerdame)(?: que| de)?(?: eso)?");
        String pasos; boolean pide = false;
        if (recuerda) {
            if (cuando.startsWith("hora:")) return null;                     // eso es un recordatorio de los de siempre
            String t = accion.substring(rec.start("t"));
            pasos = "[{\"tipo\":\"decir\",\"texto\":\"" + esc(Rutinas.mayuscula(t)) + "\"}]";
            una = !l.matches(".*\\b(?:siempre|cada vez|todos|todas|cada)\\b.*");
        } else {
            // «Avísale a mamá cuando llegue a casa»: el mensaje es justo lo que pasó
            Matcher av = Pattern.compile("^(?:avisale|avisarle|escribele|mandale(?: un)? mensaje|dile)(?: a)? (?:mi )?(?<c>[a-zñ]+(?: [a-zñ]+)?)$").matcher(la);
            if (av.matches() && cuando.matches("(?:llega|sale):.*") && !av.group("c").matches(".*\\bque\\b.*")) {
                String t = cuando.startsWith("llega:") ? "Ya llegué" + (cuando.equals("llega:casa") ? "" : " " + dicho(cuando, false).substring(10)) : "Ya salí " + dicho(cuando, false).substring(9);
                return "{\"tipo\":\"auto_crear\",\"cuando\":\"" + esc(cuando) + "\",\"accion\":\"" + esc(accion) + "\"" + (l.matches(".*\\b(?:siempre|cada vez)\\b.*") ? "" : ",\"una\":\"1\"") + ",\"pide\":\"1\",\"pasos\":\"" + esc("[{\"tipo\":\"whatsapp\",\"contacto\":\"" + esc(accion.substring(av.start("c"), av.end("c"))) + "\",\"texto\":\"" + esc(t) + "\"}]") + "\"}";
            }
            // «Revisa que haya alarma y que esté cargando»: no es una orden de siempre, solo existe aquí
            StringBuilder revisa = new StringBuilder();
            Matcher rv = Pattern.compile("(?:^|[ ,]+(?:y |e )?)(?:(?:revisa|mira|fijate|verifica|confirma|comprueba|asegurate de|acuerdate de)(?: bien)? )?(?:que |si )(?:(?<al>haya(?: una)? alarma|(?:tenga|tengo)(?: puesta)?(?: la| una)? alarma(?: puesta)?|(?:la |mi )?alarma (?:este|quede|quedo|esta) (?:puesta|lista|prendida|activa)|(?:haya puesto|puse) (?:la )?alarma)|(?<ca>(?:el celular |el telefono |lo )?(?:este|quede|quedo|esta|haya puesto|puse) (?:cargando|conectado|enchufado|a cargar)|tenga (?:bateria|carga)))(?=[ ,]|$)").matcher(la);
            String queda = accion; int quitado = 0;
            while (rv.find()) { revisa.append(revisa.length() > 0 ? "," : "").append("{\"tipo\":\"revisar\",\"que\":\"").append(rv.group("al") != null ? "alarma" : "carga").append("\"}"); queda = queda.substring(0, rv.start() - quitado) + queda.substring(rv.end() - quitado); quitado += rv.end() - rv.start(); }
            queda = arregla(queda.replaceAll("^[ ,]*(?:y )?|[ ,]+$", ""));
            // En la acción puede venir más de una cosa: «pon mi música y léeme los mensajes»
            pasos = queda.isEmpty() && revisa.length() > 0 ? "[" + revisa + "]" : null;
            if (pasos == null) { pasos = todo(queda); if (pasos != null && pasos.startsWith("[{") && revisa.length() > 0) pasos = pasos.substring(0, pasos.length() - 1) + "," + revisa + "]"; }
            if (pasos == null) { String imp = arregla(Programadas.limpiar(queda)); if (!imp.isEmpty() && !imp.equals(queda)) pasos = todo(imp); }
            if (pasos == null || !pasos.startsWith("[{")) return noSupe(cuando, la, primero);
            // «Silencia el celular» al dormir es el celular entero (llamadas y avisos), no solo la música; las alarmas siguen
            if (la.matches(".*\\b(?:celular|telefono|silencio|silencioso|mudo|todo|silenciate|silencialo)\\b.*")) pasos = pasos.replace("\"tipo\":\"volumen\",\"nivel\":\"0\"", "\"tipo\":\"volumen\",\"nivel\":\"0\",\"todo\":\"si\"");
            for (Map<String, String> p : Rutinas.leer(pasos)) {
                String t = p.getOrDefault("tipo", "");
                if (t.matches("whatsapp|llamar|responder")) { if (!primero) return null; pide = true; }          // «dile a mamá que le aviso cuando llegue» es un mensaje de ahora
                else if (t.matches("publicar|publicar_subir|apagar|emergencia.*|recordatorio_quitar|rutina_borrar|borrar_datos|clave|privado|planes")) return primero ? di("Eso no lo hago sola, para que nunca pase sin que tú lo decidas. Pídemelo en el momento.") : null;
                else if (t.equals("lurveta") ? !p.getOrDefault("que", "").matches("resumen|numeros|comentarios|mensajes|novedades") : !t.matches(Rutinas.PERMITIDOS + "|rutina|decir|mensajedia|revisar")) return noSupe(cuando, la, primero);
            }
        }
        return "{\"tipo\":\"auto_crear\",\"cuando\":\"" + esc(cuando) + "\",\"accion\":\"" + esc(accion) + "\"" + (una ? ",\"una\":\"1\"" : "") + (pide ? ",\"pide\":\"1\"" : "") + ",\"pasos\":" + "\"" + esc(pasos) + "\"}";
    }

    private static boolean cabe(String p) {
        if (p == null || !p.startsWith("[{") || p.contains("\"modo\":\"duda\"")) return false;
        for (Map<String, String> m : Rutinas.leer(p)) if (!m.getOrDefault("tipo", "").matches(Rutinas.PERMITIDOS + "|rutina|mensajedia|lurveta|llamar|whatsapp")) return false;
        return true;
    }
    // La acción entera, y si así no se entiende, por partes: «léeme la agenda y los mensajes» (el segundo hereda el verbo)
    private static String todo(String t) {
        String p = Ordenes.entender(t); if (p == null) p = Ordenes.entender("nexa " + t);      // «cuando llegue me pone música»: aquí sí se lo piden
        if (cabe(p) || p != null && p.contains("\"tipo\":\"whatsapp\"")) return p;
        String[] partes = t.split("(?i)\\s*,\\s*(?:y |e |luego |despu[eé]s )?|\\s+(?:y|e|luego|despu[eé]s)\\s+(?:de (?:eso|una) )?");
        if (partes.length < 2 || partes.length > Rutinas.MAX_PASOS) return p;
        StringBuilder b = new StringBuilder();
        String verbo = partes[0].trim().split(" ")[0];
        for (String x : partes) {
            String q = Ordenes.entender(x.trim());
            if (!cabe(q)) q = Ordenes.entender(verbo + " " + x.trim());
            if (!cabe(q)) return p;
            b.append(b.length() > 0 ? "," : "").append(q, 1, q.length() - 1);
        }
        return "[" + b + "]";
    }

    // Se entendió cuándo, pero no qué: se dice, en vez de hacerlo de una vez o de callarse. Una pregunta o una charla sigue su camino
    private static String noSupe(String cuando, String la, boolean primero) {
        if (!la.matches("(?:pon|ponme|abre|abreme|lee|leeme|prende|enciende|apaga|baja|bajale|sube|subele|activa|desactiva|quita|silencia|haz|cambia|conecta|reproduce|muestrame|busca|haz)\\b.*")) return null;
        return di("Entendí cuándo: " + dicho(cuando, false).toLowerCase(java.util.Locale.ROOT) + ". Lo que no entendí es qué quieres que haga. Dímelo así: «al conectar los audífonos, pon mi música».");
    }

    // Lo que en una rutina se dice distinto que en una orden suelta
    private static String arregla(String t) {
        String l = llano(t);
        Matcher m = Pattern.compile("(?:cuentame|dime|dame|leeme|resumeme|hazme)(?: un)?(?: (?:el|del|como viene el|como esta el|el resumen de(?:l| mi)|resumen de(?:l| mi)|como pinta el|que hay para el)) dia|ponme al dia").matcher(l);
        if (m.find()) { t = t.substring(0, m.start()) + "dime qué tengo hoy y léeme los mensajes" + t.substring(m.end()); l = llano(t); }
        m = Pattern.compile("(?:ponte|ponlo|pon|ponme|deja|dejalo|dejame|pasa|pasalo)(?: el celular| el telefono| todo)? (?:en|a) (?:modo )?(?:silencio|silencioso|mudo)").matcher(l);
        if (m.find()) { t = t.substring(0, m.start()) + "silencia el celular" + t.substring(m.end()); l = llano(t); }
        m = Pattern.compile("silencia(?:me)? (?:todo|el telefono)").matcher(l);
        if (m.find()) { t = t.substring(0, m.start()) + "silencia el celular" + t.substring(m.end()); l = llano(t); }
        m = Pattern.compile("(?:lo|los mensajes|que|todo lo) que (?:me )?(?:llego|llegaron|haya llegado|hayan llegado|me escribieron|entro)(?: (?:de|en|por|anoche|toda)(?: la)?(?: noche)?| anoche)?").matcher(l);
        if (m.find()) t = t.substring(0, m.start()) + "los mensajes" + t.substring(m.end());
        return t.replaceAll("\\s+", " ").trim();
    }

    /** La señal que nombra una frase corta («los audífonos», «cuando llego a casa», «despertar»), o "". */
    static String senal(String t) {
        String l = llano(t).trim();
        for (String[] s : SENALES) if (Pattern.compile("^(?:" + s[1] + ")$").matcher(l).matches()) return s[0];
        if (l.matches(".*\\b(?:audifonos|auriculares|audis)\\b.*")) return l.matches(".*\\b(?:desconect|quit)\\w*.*") ? "sin:audifonos" : "con:audifonos";
        if (l.matches(".*\\b(?:carro|auto|coche|moto)\\b.*")) return "con:carro";
        if (l.matches(".*\\bcarg(?:ador|ar)\\b.*")) return "con:cargador";
        if (l.matches(".*\\b(?:despertar(?:me)?|despierto|levantarme|levanto|mananas?)\\b.*")) return "despertar";
        if (l.matches(".*\\b(?:dormir|acostarme|acuesto|noches?)\\b.*")) return "dormir";
        Matcher m = LLEGA.matcher(l); if (m.find()) return "llega:" + lugar(m.group("q"));
        m = SALE.matcher(l); if (m.find()) return "sale:" + lugar(m.group("q"));
        m = HORA.matcher(l); if (m.find()) { int[] hm = hora(m, m.group("p") == null ? "" : m.group("p")); if (hm != null) return String.format("hora:%02d:%02d", hm[0], hm[1]); }
        if (!l.matches("(?:al|a) .*")) { String r = senal((l.matches("(?:las|la) (?:\\d|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce).*") ? "a " : "al ") + l); if (!r.isEmpty()) return r; }
        return l.matches("(?:la |el |mi )?(?:casa|trabajo|oficina|gym|gimnasio|colegio|universidad|finca|iglesia)") ? "llega:" + lugar(l) : "";
    }

    private static String lugar(String q) { return llano(q).trim().replaceAll("^(?:la|el|mi|los|las) ", "").replaceAll("[ ,]+$", "").replaceAll(" (?:siempre|cada vez)$", "").replaceAll("^gimnasio$", "gym"); }
    private static final String[] NUMEROS = { "", "una", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce" };
    private static int[] hora(Matcher h, String parte) {
        if (h.group("md") != null) return new int[] { 12, 0 };
        if (h.group("mn") != null) return new int[] { 0, 0 };
        int n = 0, m = 0;
        String s = h.group("h"), mm = h.group("m");
        for (int i = 1; i < NUMEROS.length; i++) if (NUMEROS[i].equals(s)) n = i;
        if (n == 0) try { n = Integer.parseInt(s); } catch (Exception e) { return null; }
        if (mm != null) m = mm.equals("media") ? 30 : mm.matches("cuarto|quince") ? 15 : mm.equals("cinco") ? 5 : mm.equals("diez") ? 10 : mm.equals("veinte") ? 20 : mm.equals("veinticinco") ? 25 : Integer.parseInt(mm);
        if (n > 23 || m > 59) return null;
        if (n <= 12) {
            if (parte.matches(".*(?:tarde|noche|p\\.? ?m\\.?).*")) n = n == 12 ? (parte.contains("noche") ? 0 : 12) : n + 12;
            else if (parte.matches(".*(?:manana|madrugada|a\\.? ?m\\.?).*")) n = n == 12 ? 0 : n;
            else if (parte.contains("dia")) n = n < 7 ? n + 12 : n;
            else if (n < 5) n += 12;                                          // «a las 3», sin decir de qué: de la tarde. De 5 a 11, de la mañana; se le dice al guardar
        }
        return new int[] { n, m };
    }
    private static String dias(String l) { List<String> d = new ArrayList<>(); Matcher m = Pattern.compile(DIA).matcher(l); while (m.find()) { String x = m.group().replaceAll("^(sabado|domingo)s$", "$1"); if (!d.contains(x)) d.add(x); } return String.join(",", d); }

    // ── Decirlo ─────────────────────────────────────────────────────────────────
    static String dicho(String cuando, boolean una) {
        if (cuando.equals("despertar")) return "Al despertar";
        if (cuando.equals("dormir")) return "Al dormir";
        String c = cuando.substring(cuando.indexOf(':') + 1);
        if (cuando.startsWith("con:")) return c.equals("audifonos") ? "Al conectar los audífonos" : c.equals("carro") ? "En el carro" : "Al ponerlo a cargar";
        if (cuando.startsWith("sin:")) return c.equals("audifonos") ? "Al quitar los audífonos" : c.equals("carro") ? "Al bajarte del carro" : "Al quitarle el cargador";
        if (cuando.startsWith("llega:")) return (una ? "La próxima vez que llegues " : "Al llegar ") + (c.equals("clase") ? "a " : c.matches("[a-zñ]+a|universidad") ? "a la " : "al ") + c;
        if (cuando.startsWith("sale:")) return (una ? "La próxima vez que salgas " : "Al salir ") + (c.equals("clase") ? "de " : c.matches("[a-zñ]+a|universidad") ? "de la " : "del ") + c;
        String[] p = cuando.split(":", 4);
        String d = p.length < 4 || p[3].equals("dia") ? "Todos los días" : p[3].equals("semana:lunes,martes,miercoles,jueves,viernes") ? "De lunes a viernes" : p[3].equals("semana:sabado,domingo") ? "Los fines de semana" : "Los " + p[3].substring(7).replace("miercoles", "miércoles").replace("sabado", "sábados").replace("domingo", "domingos").replaceAll(",([^,]+)$", " y $1").replace(",", ", ");
        return d + ", a " + Ordenes.horaDicha(Integer.parseInt(p[1]), Integer.parseInt(p[2]));
    }

    /** ¿Esta señal es la de esa automática? Un lugar se compara por su nombre. */
    static boolean toca(A a, String senal) {
        if (!a.activa) return false;
        return a.cuando.equals(senal);
    }

    /** Lo que acaba de pasar, dicho a la persona: «Conectaste los audífonos». */
    static String paso(String cuando) {
        if (cuando.equals("despertar")) return "Buenos días";
        if (cuando.equals("dormir")) return "Buenas noches";
        String c = cuando.substring(cuando.indexOf(':') + 1);
        if (cuando.startsWith("con:")) return c.equals("audifonos") ? "Conectaste los audífonos" : c.equals("carro") ? "Estás en el carro" : "Lo pusiste a cargar";
        if (cuando.startsWith("sin:")) return c.equals("audifonos") ? "Te quitaste los audífonos" : c.equals("carro") ? "Te bajaste del carro" : "Le quitaste el cargador";
        if (cuando.startsWith("llega:")) return "Llegaste " + dicho(cuando, false).substring(10);
        if (cuando.startsWith("sale:")) return "Saliste " + dicho(cuando, false).substring(9);
        String[] p = cuando.split(":", 4);
        String h = Ordenes.horaDicha(Integer.parseInt(p[1]), Integer.parseInt(p[2]));
        return (h.startsWith("la ") ? "Es " : "Son ") + h;
    }

    private static String describir(Map<String, String> p) {
        String t = p.getOrDefault("tipo", "");
        switch (t) {
            case "musica": return p.containsKey("mias") ? "poner tu música" + (p.get("app") != null ? " en " + p.get("app") : "") : Rutinas.describir(p);
            case "volumen": return "0".equals(p.get("nivel")) ? "ponerlo en silencio" : Rutinas.describir(p);
            case "mensajes": return "leerte los mensajes" + (p.get("app") != null ? " de " + p.get("app") : "");
            case "decir": return "recordarte: " + p.getOrDefault("texto", "").replaceAll("[.]+$", "").replaceFirst("^(.)", p.getOrDefault("texto", " ").substring(0, 1).toLowerCase(java.util.Locale.ROOT));
            case "revisar": return "alarma".equals(p.get("que")) ? "revisar que haya alarma" : "revisar que esté cargando";
            case "noche": return "revisar que todo quede listo";
            case "rutina": return "hacer «" + p.getOrDefault("nombre", "") + "»";
            case "mensajedia": return "decirte el mensaje del día";
            case "lurveta": return "contarte cómo va Lurveta";
            case "whatsapp": return "escribirle a " + p.getOrDefault("contacto", "") + (p.get("texto") != null ? " «" + p.get("texto") + "»" : "");
            case "llamar": return "llamar a " + p.getOrDefault("contacto", "");
            default: return Rutinas.describir(p);
        }
    }
    /** «poner tu música y leerte los mensajes» */
    static String queHace(String pasos) { List<String> c = new ArrayList<>(); for (Map<String, String> p : Rutinas.leer(pasos)) c.add(describir(p)); return Rutinas.lista(c); }

    // ── Lo que se ve (lámina 12): «Cuando · Conectes los audífonos», «Hago · Pongo tu música» ──
    static String cabeza(boolean una) { return una ? "La próxima vez que" : "Cuando"; }
    /** La pieza del cuándo, para leer después de «Cuando». */
    static String pieza(String cuando) {
        if (cuando.equals("despertar")) return "Te despiertes";
        if (cuando.equals("dormir")) return "Te vayas a dormir";
        String c = cuando.substring(cuando.indexOf(':') + 1);
        if (cuando.startsWith("con:")) return c.equals("audifonos") ? "Conectes los audífonos" : c.equals("carro") ? "Te subas al carro" : "Lo pongas a cargar";
        if (cuando.startsWith("sin:")) return c.equals("audifonos") ? "Te quites los audífonos" : c.equals("carro") ? "Te bajes del carro" : "Le quites el cargador";
        if (cuando.startsWith("llega:")) return "Llegues " + dicho(cuando, false).substring(10);
        if (cuando.startsWith("sale:")) return "Salgas " + dicho(cuando, false).substring(9);
        int h = Integer.parseInt(cuando.substring(5, 7)), m = Integer.parseInt(cuando.substring(8, 10)), h12 = h % 12 == 0 ? 12 : h % 12;
        String d = dicho(cuando, false);
        return (h12 == 1 ? "Sea la " : "Sean las ") + h12 + (m == 0 ? "" : String.format(":%02d", m)) + (h < 12 ? " a. m." : " p. m.") + ", " + minus(d.substring(0, d.lastIndexOf(", a "))).replace("todos los días", "cada día");
    }
    private static String minus(String t) { return t.isEmpty() ? t : t.substring(0, 1).toLowerCase(java.util.Locale.ROOT) + t.substring(1); }

    // «poner una alarma» → «Pongo una alarma»: lo que hace, dicho por ella
    private static final String[][] YO = { { "poner ", "Pongo " }, { "ponerlo ", "Lo pongo " }, { "dejar ", "Dejo " }, { "subir ", "Subo " }, { "bajar ", "Bajo " }, { "apagar ", "Apago " }, { "encender ", "Prendo " }, { "cambiar ", "Cambio " }, { "bloquear ", "Bloqueo " },
        { "pausar ", "Pauso " }, { "seguir ", "Sigo " }, { "pasar ", "Paso " }, { "volver ", "Vuelvo " }, { "abrir ", "Abro " }, { "ir ", "Voy " }, { "buscar ", "Busco " }, { "decirte ", "Te digo " }, { "contarte ", "Te cuento " }, { "leerte ", "Leo " }, { "recordarte: ", "Te recuerdo " },
        { "hacer ", "Hago " }, { "escribirle ", "Le escribo " }, { "llamar ", "Llamo " }, { "revisar ", "Reviso " } };
    private static String yo(Map<String, String> p, String cuando) {
        String t = p.getOrDefault("tipo", ""), n = p.get("nivel");
        if (t.equals("volumen") && "0".equals(n)) return "Silencio";
        if (t.equals("volumen") && n != null) return "Volumen al " + n + " %";
        if (t.equals("brillo") && (n != null ? n.matches("1?\\d|20") : !p.getOrDefault("direccion", "").startsWith("sub"))) return "Brillo bajo";
        if (t.equals("brillo") && n != null) return "Brillo al " + n + " %";
        if (t.equals("mensajes")) return "Leo los mensajes" + (p.get("app") != null ? " de " + p.get("app") : cuando.equals("despertar") ? " de la noche" : "");
        if (t.equals("agenda")) return "Leo tu agenda" + ("manana".equals(p.get("dia")) ? " de mañana" : "");
        if (t.equals("noche")) return "Reviso la alarma y la carga";
        if (t.equals("revisar")) return "alarma".equals(p.get("que")) ? "Reviso la alarma" : "Reviso la carga";
        String d = describir(p);
        for (String[] v : YO) if (d.startsWith(v[0])) return v[1] + d.substring(v[0].length());
        return Rutinas.mayuscula(d);
    }
    /** Una pieza por cada cosa que hace. */
    static List<String> hago(String pasos, String cuando) { List<String> l = new ArrayList<>(); for (Map<String, String> p : Rutinas.leer(pasos)) l.add(yo(p, cuando)); return l; }
    /** Todo en un renglón: «Leo tu agenda y los mensajes de la noche», «Silencio, brillo bajo y reviso la alarma». */
    static String frase(String pasos, String cuando) {
        List<String> l = hago(pasos, cuando), c = new ArrayList<>();
        for (int i = 0; i < l.size(); i++) {
            String verbo = l.get(i).split(" ")[0], antes = i == 0 ? "" : l.get(i - 1).split(" ")[0];
            c.add(i == 0 ? l.get(i) : verbo.equals(antes) && verbo.matches("Leo|Reviso|Prendo|Apago|Abro") ? l.get(i).substring(verbo.length() + 1) : minus(l.get(i)));
        }
        return Rutinas.lista(c);
    }
    /** El renglón gris de «¿La guardo?»: cómo cambiarla, con algo que de verdad tiene. */
    static String nota(String pasos, boolean pide) {
        List<Map<String, String>> l = Rutinas.leer(pasos);
        if (pide) return "Te pregunto cada vez antes de " + (pasos.contains("\"llamar\"") ? "llamar" : "escribir") + ". Toca una pieza para cambiarla.";
        String t = l.isEmpty() ? "" : l.get(l.size() - 1).getOrDefault("tipo", ""), sin = t.equals("mensajes") ? "los mensajes" : t.equals("musica") ? "la música" : t.equals("brillo") ? "el brillo" : t.equals("volumen") ? "el silencio" : t.equals("agenda") ? "la agenda" : t.equals("linterna") ? "la linterna" : t.equals("revisar") ? "la alarma" : "";
        return (l.size() > 1 && !sin.isEmpty() ? "Di «mejor sin " + sin + "»" : pasos.contains("\"brillo\"") ? "Di «y también pon mi música»" : "Di «y también baja el brillo»") + " o toca una pieza para cambiarla.";
    }
    /** Los botones cuando pregunta: «Sí, escríbele» o «Sí, llama». */
    static String botonSi(String pasos) { boolean e = pasos.contains("\"whatsapp\""), c = pasos.contains("\"llamar\""); return e && !c ? "Sí, escríbele" : c && !e ? "Sí, llama" : "Sí, hazlo"; }

    private static final Pattern CAMBIAR = Pattern.compile("^(?:(?:no|si|bueno|espera|pero|mejor) )*(?:cambia(?:r|la|le|rla|rle|mela)?|quiero cambiar(?:la|le)?|cambiemos(?:la|le)?|le cambio|dejame cambiar(?:la|le)?|corrige(?:la)?|editar(?:la)?|edita(?:la)?)(?: (?:algo|una cosa|unas cosas|eso|una pieza|algunas cosas))?$");
    /** «Cambiar algo», «no, cámbiala»: todavía no dijo qué. */
    static boolean quiereCambiar(String dicho) { return CAMBIAR.matcher(llano(dicho == null ? "" : dicho).replaceAll("[¿?¡!.,]+", " ").replaceAll("\\s+", " ").trim()).matches(); }
    /** Otro momento para la misma: «mejor cuando me suba al carro», «que sea a las 7», o null si no habla del cuándo. */
    static String otroCuando(String cuando, String dicho) {
        String l = llano(dicho == null ? "" : dicho).replaceAll("[¿?¡!.,]+", " ").replaceAll("\\s+", " ").trim();
        Matcher x = Pattern.compile("^(?:(?:no|si|pero|bueno|dale) )*(?:mejor(?: que sea)?|que sea|que mejor sea|cambialo? (?:a|por|para)|cambiala (?:a|por|para)|ponla(?: mejor)?|hazlo|hazla|pero|no) (?:mejor )?(?<q>.+)$").matcher(l);
        String q = x.matches() ? x.group("q") : l;
        if (cuando.startsWith("hora:")) {
            Matcher h = HORA.matcher(q);
            if (!h.find() || !(q.substring(0, h.start()) + q.substring(h.end())).trim().isEmpty()) { h = HORA.matcher("a " + q); if (!h.find() || !(("a " + q).substring(0, h.start()) + ("a " + q).substring(h.end())).trim().isEmpty()) return null; }
            // Sin decir «de la noche», se queda en la mitad del día que ya tenía
            int[] n = hora(h, h.group("p") == null ? (Integer.parseInt(cuando.substring(5, 7)) >= 12 ? "noche" : "manana") : h.group("p"));
            return n == null ? null : String.format("hora:%02d:%02d%s", n[0], n[1], cuando.substring(10));
        }
        for (String[] s : SENALES) if (Pattern.compile("^(?:" + s[1] + ")$").matcher(q).matches()) return s[0];
        Matcher m = LLEGA.matcher(q); if (m.matches()) return "llega:" + lugar(m.group("q"));
        m = SALE.matcher(q); return m.matches() ? "sale:" + lugar(m.group("q")) : null;
    }

    /** La pregunta de cada vez cuando toca escribir o llamar. */
    static String pregunta(String pasos) {
        List<String> c = new ArrayList<>();
        for (Map<String, String> p : Rutinas.leer(pasos)) {
            String t = p.getOrDefault("tipo", "");
            c.add(t.equals("whatsapp") ? "le escribo a " + p.getOrDefault("contacto", "") + (p.get("texto") != null ? " «" + p.get("texto") + "»" : "") : t.equals("llamar") ? "llamo a " + p.getOrDefault("contacto", "") : "me encargo de " + describir(p));
        }
        String s = Rutinas.lista(c);
        return s.isEmpty() ? "" : "¿" + s.substring(0, 1).toUpperCase(java.util.Locale.ROOT) + s.substring(1) + "?";
    }

    /** Antes de guardar: «mejor sin los mensajes», «y también baja el brillo». Los pasos corregidos, "" si no queda nada, o null si no es una corrección. */
    static String corrige(String pasos, String dicho) {
        String o = dicho == null ? "" : dicho.replaceAll("[¿?¡!.,]+", " ").replaceAll("\\s+", " ").trim(), l = llano(o);
        Matcher x = Pattern.compile("^(?:no )?(?:(?:mejor|pero|si pero|dale pero|solo que) )*(?:sin|quita|quitale|menos|saca|sacale|no me|no) (?:lo de |eso de )?(?<q>.+)$").matcher(l);
        if (x.matches()) {
            String q = x.group("q"), tipo = q.matches(".*\\b(?:mensajes?|leas|whatsapp)\\b.*") ? "mensajes" : q.matches(".*\\b(?:musica|canciones|spotify)\\b.*") ? "musica" : q.matches(".*\\bbrillo\\b.*") ? "brillo" : q.matches(".*\\b(?:silencio|volumen|silencies)\\b.*") ? "volumen"
                : q.matches(".*\\bagenda|pendientes\\b.*") ? "agenda" : q.matches(".*\\blinterna\\b.*") ? "linterna" : q.matches(".*\\b(?:alarma|carga|cargando|cargador)\\b.*") ? "revisar" : "";
            if (tipo.isEmpty()) return null;
            StringBuilder b = new StringBuilder(); boolean hubo = false;
            Matcher p = Pattern.compile("\\{[^{}]*\\}").matcher(pasos);
            while (p.find()) if (p.group().contains("\"tipo\":\"" + tipo + "\"")) hubo = true; else b.append(b.length() > 0 ? "," : "").append(p.group());
            return !hubo ? null : b.length() == 0 ? "" : "[" + b + "]";
        }
        x = Pattern.compile("^(?:(?:si|dale|bueno|pero) )*(?:y )?(?:tambien|ademas|agregale|sumale|ponle)(?: que| tambien)? (?<q>.+)$").matcher(l);
        if (!x.matches()) return null;
        String mas = todo(arregla(o.substring(x.start("q")))), imp = Programadas.limpiar(arregla(o.substring(x.start("q"))));
        if (!cabe(mas) && !imp.isEmpty()) mas = todo(imp);
        if (!cabe(mas) || mas.contains("\"tipo\":\"whatsapp\"") || mas.contains("\"tipo\":\"llamar\"")) return null;
        String r = Rutinas.unir(pasos, mas);
        return Rutinas.leer(r).size() > Rutinas.MAX_PASOS ? null : r;
    }

    /** Para repetirla antes de guardar: «Al conectar los audífonos voy a poner tu música.» */
    static String cuenta(A a) { return dicho(a.cuando, a.una) + (a.cuando.startsWith("hora:") ? "," : "") + " voy a " + queHace(a.pasos) + (a.pide ? ". Te pregunto cada vez antes de " + (a.pasos.contains("\"llamar\"") ? "llamar" : "escribir") : "") + "."; }

    static String todas(List<A> l) {
        if (l.isEmpty()) return "Todavía no hago nada sola. Dime cuándo y qué, por ejemplo: «cuando conecte los audífonos, pon mi música».";
        StringBuilder s = new StringBuilder(l.size() == 1 ? "Hago una cosa sola: " : "Hago " + l.size() + " cosas solas: ");
        for (int i = 0; i < l.size(); i++) { String d = dicho(l.get(i).cuando, l.get(i).una); s.append(i == 0 ? "" : ". ").append(i == 0 ? d.substring(0, 1).toLowerCase(java.util.Locale.ROOT) + d.substring(1) : d).append(", ").append(queHace(l.get(i).pasos)).append(l.get(i).activa ? "" : " (está en pausa)"); }
        return s.append(". Para quitar una, dime cuál: «borra la de ").append(corto(l.get(0).cuando)).append("».").toString();
    }
    static String corto(String cuando) {
        if (cuando.equals("despertar") || cuando.equals("dormir")) return cuando;
        String c = cuando.substring(cuando.indexOf(':') + 1);
        if (cuando.startsWith("con:") || cuando.startsWith("sin:")) return c.equals("audifonos") ? "los audífonos" : c.equals("carro") ? "cuando me subo al carro" : "cuando lo pongo a cargar";
        if (cuando.startsWith("hora:")) { int h = Integer.parseInt(cuando.substring(5, 7)); return (h % 12 == 1 ? "la " : "las ") + (h % 12 == 0 ? 12 : h % 12); }
        return (cuando.startsWith("llega:") ? "llegar" : "salir") + dicho(cuando, false).substring(cuando.startsWith("llega:") ? 9 : 8);
    }

    /**
     * ¿Está dentro del lugar? 1 sí, 0 no, −1 no se sabe (y queda como estaba). Entra a menos de 150 metros y sale pasados 300:
     * así una ubicación que baila no dispara «llegaste» y «saliste» una y otra vez. Una posición muy imprecisa no cuenta.
     */
    static int dentro(double metros, float precision) {
        if (precision > 400) return -1;
        if (metros <= 150 + Math.min(precision, 100) / 2) return 1;
        return metros - precision > 300 ? 0 : -1;
    }
    static double metros(double a1, double o1, double a2, double o2) {
        double r = Math.PI / 180, x = Math.sin((a2 - a1) * r / 2), y = Math.sin((o2 - o1) * r / 2), h = x * x + Math.cos(a1 * r) * Math.cos(a2 * r) * y * y;
        return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
    }

    /** De noche, para «al dormir»: de 9 de la noche a 4 de la madrugada. */
    static boolean deNoche(int hora) { return hora >= 21 || hora < 4; }

    /** La próxima vez que toca una «hora:HH:MM:…», después de `ahora`; −1 si no es de hora. */
    static long proxima(String cuando, long ahora, java.util.TimeZone tz) {
        if (!cuando.startsWith("hora:")) return -1;
        String[] p = cuando.split(":", 4);
        java.util.Calendar c = java.util.Calendar.getInstance(tz);
        c.setTimeInMillis(ahora);
        c.set(java.util.Calendar.HOUR_OF_DAY, Integer.parseInt(p[1])); c.set(java.util.Calendar.MINUTE, Integer.parseInt(p[2])); c.set(java.util.Calendar.SECOND, 0); c.set(java.util.Calendar.MILLISECOND, 0);
        String[] n = { "domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado" };
        for (int i = 0; i < 9; i++) {
            if (c.getTimeInMillis() > ahora && (p.length < 4 || p[3].equals("dia") || ("," + p[3].substring(7) + ",").contains("," + n[c.get(java.util.Calendar.DAY_OF_WEEK) - 1] + ","))) return c.getTimeInMillis();
            c.add(java.util.Calendar.DAY_OF_MONTH, 1);
        }
        return -1;
    }
}
