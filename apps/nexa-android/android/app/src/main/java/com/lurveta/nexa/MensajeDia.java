package com.lurveta.nexa;

/**
 * 0.6.8 · El mensaje del día: una frase al primer desbloqueo de la mañana, una vez al día, sin repetir hasta agotar la lista.
 * Clase pura (sin Android) para probarla en la compilación. Las frases van guardadas aquí, dentro del teléfono: no salen al
 * servidor. Cada frase de autor está comprobada en el texto de su obra (lista y fuentes en mensajes-del-dia-0.6.8.md).
 */
final class MensajeDia {
    private MensajeDia() { }

    /** { frase, línea del autor en el banner (vacía si es de Nexa), cómo se nombra en voz («de Séneca») }. */
    static final String[][] FRASES = {
        { "Una vida sin examen no merece ser vivida.", "Platón, Apología de Sócrates", "de Platón" },
        { "Nos hacemos justos haciendo cosas justas, y valientes haciendo cosas valientes.", "Aristóteles, Ética a Nicómaco", "de Aristóteles" },
        { "El sol es nuevo cada día.", "Heráclito", "de Heráclito", "naturaleza,filosofia" },
        { "No puedes entrar dos veces en el mismo río, porque aguas nuevas fluyen siempre.", "Heráclito", "de Heráclito", "naturaleza,filosofia" },
        { "El carácter del hombre es su destino.", "Heráclito", "de Heráclito" },
        { "Si no esperas lo inesperado, no lo encontrarás.", "Heráclito", "de Heráclito" },
        { "Me busqué a mí mismo.", "Heráclito", "de Heráclito" },
        { "Saber muchas cosas no enseña a entender.", "Heráclito", "de Heráclito" },
        { "Conócete a ti mismo.", "Templo de Apolo en Delfos", "del templo de Apolo en Delfos" },
        { "No son las cosas las que nos perturban, sino las opiniones que tenemos sobre ellas.", "Epicteto, Enquiridión", "de Epicteto" },
        { "De las cosas, unas dependen de nosotros y otras no.", "Epicteto, Enquiridión", "de Epicteto" },
        { "Quiere que las cosas sucedan como suceden, y tu vida fluirá serena.", "Epicteto, Enquiridión", "de Epicteto" },
        { "Nunca digas de nada \"lo perdí\", sino \"lo devolví\".", "Epicteto, Enquiridión", "de Epicteto" },
        { "No digas cómo se debe comer: come como se debe.", "Epicteto, Enquiridión", "de Epicteto" },
        { "Dite primero quién quieres ser; luego haz lo que haces de acuerdo con eso.", "Epicteto, Disertaciones", "de Epicteto" },
        { "No es que tengamos poco tiempo, sino que perdemos mucho.", "Séneca, Sobre la brevedad de la vida", "de Séneca" },
        { "La vida, si sabes usarla, es larga.", "Séneca, Sobre la brevedad de la vida", "de Séneca" },
        { "Aprender a vivir lleva toda la vida.", "Séneca, Sobre la brevedad de la vida", "de Séneca" },
        { "El mayor obstáculo para vivir es la espera: depende del mañana y pierde el hoy.", "Séneca, Sobre la brevedad de la vida", "de Séneca" },
        { "Mientras lo dejamos para después, la vida pasa corriendo.", "Séneca, Cartas a Lucilio", "de Séneca" },
        { "Nada es nuestro, salvo el tiempo.", "Séneca, Cartas a Lucilio", "de Séneca" },
        { "Sufrimos más en la imaginación que en la realidad.", "Séneca, Cartas a Lucilio", "de Séneca" },
        { "Los hombres aprenden mientras enseñan.", "Séneca, Cartas a Lucilio", "de Séneca" },
        { "No es pobre el que tiene poco, sino el que desea más.", "Séneca, Cartas a Lucilio", "de Séneca" },
        { "Es áspero el camino que lleva a la cima.", "Séneca, Cartas a Lucilio", "de Séneca" },
        { "Un gran piloto navega aun con la vela rota.", "Séneca, Cartas a Lucilio", "de Séneca" },
        { "El fuego prueba el oro; la adversidad, a los valientes.", "Séneca, Sobre la providencia", "de Séneca" },
        { "Lo que fue duro de sufrir es dulce de recordar.", "Séneca, Hércules furioso", "de Séneca" },
        { "Nada es tan amargo que un ánimo sereno no encuentre en ello consuelo.", "Séneca, Sobre la tranquilidad del ánimo", "de Séneca" },
        { "Me levanto para hacer el trabajo de un ser humano.", "Marco Aurelio, Meditaciones", "de Marco Aurelio" },
        { "El alma se tiñe del color de sus pensamientos.", "Marco Aurelio, Meditaciones", "de Marco Aurelio" },
        { "Muy poco se necesita para vivir una vida feliz.", "Marco Aurelio, Meditaciones", "de Marco Aurelio" },
        { "Lo que es obstáculo en el camino nos ayuda a avanzar por él.", "Marco Aurelio, Meditaciones", "de Marco Aurelio" },
        { "Sé como el promontorio contra el que rompen las olas: sigue firme y calma el agua a su alrededor.", "Marco Aurelio, Meditaciones", "de Marco Aurelio", "naturaleza,filosofia" },
        { "Está en tu poder retirarte en ti mismo cuando quieras.", "Marco Aurelio, Meditaciones", "de Marco Aurelio" },
        { "El universo es cambio; la vida es opinión.", "Marco Aurelio, Meditaciones", "de Marco Aurelio" },
        { "La mejor manera de vengarte es no parecerte a quien te hizo daño.", "Marco Aurelio, Meditaciones", "de Marco Aurelio" },
        { "Aprovecha el día y confía lo menos posible en el mañana.", "Horacio, Odas", "de Horacio" },
        { "Quizá algún día también esto sea grato de recordar.", "Virgilio, Eneida", "de Virgilio" },
        { "Resistan, y guárdense para los días mejores.", "Virgilio, Eneida", "de Virgilio" },
        { "La gota horada la piedra.", "Ovidio, Epístolas desde el Ponto", "de Ovidio", "naturaleza,filosofia" },
        { "El viaje de mil leguas empieza con un solo paso.", "Lao Tse, Tao Te Ching", "de Lao Tse" },
        { "El árbol que llena los brazos nació de un brote diminuto.", "Lao Tse, Tao Te Ching", "de Lao Tse", "naturaleza,filosofia" },
        { "La torre de nueve pisos se levantó de un montón de tierra.", "Lao Tse, Tao Te Ching", "de Lao Tse" },
        { "Todo lo difícil empezó siendo fácil.", "Lao Tse, Tao Te Ching", "de Lao Tse" },
        { "Quien conoce a los demás es perspicaz; quien se conoce a sí mismo es sabio.", "Lao Tse, Tao Te Ching", "de Lao Tse" },
        { "Quien vence a otros es fuerte; quien se vence a sí mismo es poderoso.", "Lao Tse, Tao Te Ching", "de Lao Tse" },
        { "Quien está contento con lo que tiene es rico.", "Lao Tse, Tao Te Ching", "de Lao Tse" },
        { "Nada hay más blando que el agua, y nada la supera para vencer lo duro.", "Lao Tse, Tao Te Ching", "de Lao Tse", "naturaleza,filosofia" },
        { "¿No es grato aprender con constancia y practicar lo aprendido?", "Confucio, Analectas", "de Confucio" },
        { "Aprender sin pensar es trabajo perdido; pensar sin aprender es peligroso.", "Confucio, Analectas", "de Confucio" },
        { "Saber lo que sabes y reconocer lo que no sabes: eso es conocimiento.", "Confucio, Analectas", "de Confucio" },
        { "Cuando veas a alguien valioso, piensa en igualarlo.", "Confucio, Analectas", "de Confucio" },
        { "No hagas a otros lo que no quieras para ti.", "Confucio, Analectas", "de Confucio" },
        { "El hombre noble quiere ser lento al hablar y diligente al actuar.", "Confucio, Analectas", "de Confucio" },
        { "Pasarse es tan malo como quedarse corto.", "Confucio, Analectas", "de Confucio" },
        { "Todo lo que somos es el resultado de lo que hemos pensado.", "Dhammapada", "del Dhammapada" },
        { "El odio nunca cesa con odio; el odio cesa con amor.", "Dhammapada", "del Dhammapada" },
        { "Quien se vence a sí mismo es el mayor de los vencedores.", "Dhammapada", "del Dhammapada" },
        { "Como la roca firme no se mueve con el viento, el sabio no vacila ante la crítica ni el elogio.", "Dhammapada", "del Dhammapada" },
        { "Vence la ira con amor y el mal con el bien.", "Dhammapada", "del Dhammapada" },
        { "El contento es la mayor riqueza.", "Dhammapada", "del Dhammapada" },
        { "Una mente domada trae felicidad.", "Dhammapada", "del Dhammapada" },
        { "La constancia es el camino a lo que no muere.", "Dhammapada", "del Dhammapada" },
        { "Si lloras cuando te falta el sol, también te pierdes las estrellas.", "Tagore, Pájaros perdidos", "de Tagore", "naturaleza,filosofia" },
        { "Lo que no me mata me hace más fuerte.", "Nietzsche, Crepúsculo de los ídolos", "de Nietzsche" },
        { "Si tenemos nuestro porqué de la vida, nos arreglamos con casi cualquier cómo.", "Nietzsche, Crepúsculo de los ídolos", "de Nietzsche" },
        { "Sin música, la vida sería un error.", "Nietzsche, Crepúsculo de los ídolos", "de Nietzsche" },
        { "La fórmula de mi felicidad: un sí, un no, una línea recta, una meta.", "Nietzsche, Crepúsculo de los ídolos", "de Nietzsche" },
        { "Confía en ti: todo corazón vibra con esa cuerda de hierro.", "Emerson, Confianza en uno mismo", "de Emerson" },
        { "Nada puede traerte paz sino tú mismo.", "Emerson, Confianza en uno mismo", "de Emerson" },
        { "Insiste en ti mismo; nunca imites.", "Emerson, Confianza en uno mismo", "de Emerson" },
        { "Nada es al final sagrado salvo la integridad de tu propia mente.", "Emerson, Confianza en uno mismo", "de Emerson" },
        { "Ten paciencia con todo lo que no está resuelto en tu corazón y trata de amar las preguntas mismas.", "Rilke, Cartas a un joven poeta", "de Rilke" },
        { "Vive ahora las preguntas.", "Rilke, Cartas a un joven poeta", "de Rilke" },
        { "Entra en ti mismo.", "Rilke, Cartas a un joven poeta", "de Rilke" },
        { "La libertad, Sancho, es uno de los más preciosos dones que a los hombres dieron los cielos.", "Cervantes, Don Quijote", "de Cervantes" },
        { "Caminante, no hay camino, se hace camino al andar.", "Antonio Machado, Campos de Castilla", "de Antonio Machado" },
        { "Nunca te rindas: lo que hoy pesa, mañana será tu fuerza.", "", "" },
        { "Tú puedes. Y si hoy cuesta, igual puedes: solo ve más despacio.", "", "" },
        { "El mundo es tuyo. Empieza por este día.", "", "" },
        { "Hoy no tienes que hacerlo todo, solo lo siguiente.", "", "" },
        { "Eres más fuerte de lo que te dice el cansancio.", "", "" },
        { "Un paso pequeño también es avanzar.", "", "" },
        { "Respira. Lo que construyes con calma dura más.", "", "" },
        { "Trátate hoy con la paciencia que le tienes a quien quieres.", "", "" },
        { "No compitas con nadie más que con quien eras ayer.", "", "" },
        { "Lo difícil no te está deteniendo: te está preparando.", "", "" },
        { "Buenos días. Hoy también cuentas conmigo.", "", "" },
        { "Lo que siembras en silencio un día florece en voz alta.", "", "" },
        { "No tienes que verlo todo claro para dar el primer paso.", "", "" },
        { "Cada mañana es una página en blanco, y la pluma es tuya.", "", "" },
        { "Lo que haces con cariño nunca se pierde.", "", "" },
        { "Tu valor no depende de lo que salga hoy.", "", "" },
        { "Hay días para correr y días para sostenerse. Los dos cuentan.", "", "" },
        { "Si ayer no salió, hoy es otra oportunidad, no una repetición.", "", "" },
        { "Pide ayuda cuando la necesites: eso también es fuerza.", "", "" },
        { "La constancia le gana al talento que no se levanta.", "", "" },
        { "Hoy haz algo que tu yo de mañana te agradezca.", "", "" },
        { "Eres el arquitecto de lo que construyes, ladrillo a ladrillo.", "", "" },
        { "Que el miedo te acompañe si quiere, pero que no maneje.", "", "" },
        { "Celebra lo pequeño: así se llega a lo grande.", "", "" },
        { "Nadie sabe todo lo que llevas encima. Lo estás haciendo bien.", "", "" },
        { "Aprender algo nuevo hoy también es avanzar.", "", "" },
        { "Tu historia todavía se está escribiendo.", "", "" },
        { "Elige una cosa importante y dale lo mejor de ti.", "", "" },
        { "La disciplina es quererte a largo plazo.", "", "" },
        { "Un día a la vez. Y este es el de hoy.", "", "" },
        { "Lo que hoy parece lento, mañana se verá firme.", "", "" },
        { "Mereces el mismo respeto que le das a los demás.", "", "" },
        { "Hoy no tienes que ser perfecto, solo presente.", "", "" },
        { "Las grandes obras se hicieron con días normales, uno tras otro.", "", "" },
        { "Si te caes, que sea hacia adelante.", "", "" },
        { "Tienes permiso para descansar sin sentir culpa.", "", "" },
        { "Tu curiosidad es un regalo: síguela.", "", "" },
        { "Lo que hoy cuesta te está enseñando algo.", "", "" },
        { "Agradece una cosa, aunque sea pequeña. Cambia el día.", "", "" },
        { "Lo que no puedes cambiar, suéltalo; lo que sí, empiézalo hoy.", "", "" },
        { "Aquí estoy. Vamos por este día.", "", "" },
        // 0.7, lámina 17-2: naturaleza y ciencia, leídas en su obra (fuentes en 0.7/mensajes-por-tema.md). Van al final: lo que ya salió se guarda por número
        { "La naturaleza ama esconderse.", "Heráclito", "de Heráclito", "naturaleza" },
        { "El cielo está bajo nuestros pies tanto como sobre nuestras cabezas.", "Thoreau, Walden", "de Thoreau", "naturaleza" },
        { "El sol no es más que una estrella de la mañana.", "Thoreau, Walden", "de Thoreau", "naturaleza" },
        { "Todavía queda más día por amanecer.", "Thoreau, Walden", "de Thoreau", "naturaleza" },
        { "El tiempo no es más que el río donde voy a pescar.", "Thoreau, Walden", "de Thoreau", "naturaleza" },
        { "En lo salvaje está lo que conserva al mundo.", "Thoreau, Caminar", "de Thoreau", "naturaleza" },
        { "Si intentas apartar una sola cosa, la encuentras enganchada a todo lo demás del universo.", "John Muir, Mi primer verano en la Sierra", "de John Muir", "naturaleza" },
        { "Ir a las montañas es volver a casa.", "John Muir, Nuestros parques nacionales", "de John Muir", "naturaleza" },
        { "En los bosques volvemos a la razón y a la fe.", "Emerson, Naturaleza", "de Emerson", "naturaleza" },
        { "La tierra se ríe en flores.", "Emerson, Hamatreya", "de Emerson", "naturaleza" },
        { "Creo que una hoja de hierba no es menos que la jornada de trabajo de las estrellas.", "Walt Whitman, Canto a mí mismo", "de Walt Whitman", "naturaleza" },
        { "¿Qué lengua es la tuya, mar? La de la pregunta eterna. ¿Y la tuya, cielo? La del silencio eterno.", "Tagore, Pájaros perdidos", "de Tagore", "naturaleza" },
        { "En cada reino de la naturaleza hay algo maravilloso.", "Aristóteles, Partes de los animales", "de Aristóteles", "naturaleza,ciencia" },
        { "Hay algo más grande que el mar: el cielo. Y algo más grande que el cielo: el fondo del alma.", "Victor Hugo, Los miserables", "de Victor Hugo", "naturaleza" },
        { "El hombre es solo una caña, la más débil de la naturaleza, pero es una caña que piensa.", "Pascal, Pensamientos", "de Pascal", "ciencia,naturaleza" },
        { "La naturaleza, mirada con la razón, es unidad en la diversidad.", "Humboldt, Cosmos", "de Humboldt", "ciencia,naturaleza" },
        { "De un comienzo tan sencillo han surgido, y siguen surgiendo, infinitas formas bellísimas.", "Darwin, El origen de las especies", "de Darwin", "ciencia,naturaleza" },
        { "Para mandar en la naturaleza hay que obedecerla.", "Francis Bacon, Novum Organum", "de Francis Bacon", "ciencia" },
        { "Quien empieza con certezas acabará en dudas; quien acepta empezar con dudas acabará en certezas.", "Francis Bacon, El avance del saber", "de Francis Bacon", "ciencia" },
        { "La vida es breve; el arte, largo; la ocasión, fugaz; la experiencia, peligrosa; la decisión, difícil.", "Hipócrates, Aforismos", "de Hipócrates", "ciencia" },
        { "Todos deseamos por naturaleza saber.", "Aristóteles, Metafísica", "de Aristóteles", "ciencia" },
        { "Por el asombro se empezó a filosofar, y por el asombro se sigue.", "Aristóteles, Metafísica", "de Aristóteles", "ciencia" },
        { "La máquina analítica teje figuras de álgebra como el telar teje flores y hojas.", "Ada Lovelace, Notas a la máquina analítica", "de Ada Lovelace", "ciencia" },
        { "Vendrá un tiempo en que nuestros descendientes se asombren de que no supiéramos cosas tan claras.", "Séneca, Cuestiones naturales", "de Séneca", "ciencia" },
        { "El trabajo científico debe hacerse por sí mismo, por la belleza de la ciencia.", "Marie Curie, El descubrimiento del radio", "de Marie Curie", "ciencia" },
        { "La filosofía está escrita en ese grandísimo libro siempre abierto ante nuestros ojos: el universo.", "Galileo, El ensayador", "de Galileo", "ciencia" },
        { "Todo hombre puede ser, si se lo propone, escultor de su propio cerebro.", "Ramón y Cajal, Reglas y consejos", "de Santiago Ramón y Cajal", "ciencia" },
        { "No hay cuestiones agotadas, sino hombres agotados en las cuestiones.", "Ramón y Cajal, Reglas y consejos", "de Santiago Ramón y Cajal", "ciencia" },
        { "La ciencia se crea, pero nunca está creada.", "Ramón y Cajal, Reglas y consejos", "de Santiago Ramón y Cajal", "ciencia" },
        { "El presente está preñado del porvenir.", "Leibniz, Monadología", "de Leibniz", "ciencia" },
        { "Divide cada dificultad en tantas partes como se pueda.", "Descartes, Discurso del método", "de Descartes", "ciencia" },
        { "Que espere a su lector cien años, si Dios mismo esperó seis mil a quien contemplara su obra.", "Kepler, La armonía del mundo", "de Kepler", "ciencia" },
        { "El hierro se oxida si no se usa; también la inteligencia se daña si no se ejercita.", "Leonardo da Vinci, Cuadernos", "de Leonardo da Vinci", "ciencia" },
        { "La verdad fue la única hija del tiempo.", "Leonardo da Vinci, Cuadernos", "de Leonardo da Vinci", "ciencia" },
        { "En medio de todo reposa el sol.", "Copérnico, Sobre las revoluciones", "de Copérnico", "ciencia" },
        { "Nada ha nacido jamás de la nada.", "Lucrecio, De la naturaleza de las cosas", "de Lucrecio", "ciencia" },
        { "Cuántas cosas se creen imposibles hasta que se ven hechas.", "Plinio, Historia natural", "de Plinio", "ciencia" },
        { "Siéntate ante los hechos como un niño, dispuesto a soltar toda idea preconcebida.", "Huxley, Carta a Charles Kingsley", "de Huxley", "ciencia" },
        { "Quien tiene una fe excesiva en sus ideas está mal dispuesto para descubrir.", "Claude Bernard, Medicina experimental", "de Claude Bernard", "ciencia" }
    };

    /** Desde qué hora y hasta cuál cuenta como «la mañana» (hora del teléfono). */
    static final int DESDE = 4, HASTA = 13;

    // ── 0.7, lámina 17-2: los temas ──
    static final String[] TEMA = { "filosofia", "animo", "naturaleza", "ciencia" }, TEMA_NOMBRE = { "Filosofía", "Ánimo", "Naturaleza", "Ciencia" }, TEMA_SUB = { "Séneca, Epicteto, Heráclito", "Corto, para días pesados", "El mar, el cielo, el tiempo", "Quienes miraron más lejos" };
    /** Los de siempre, gratis: lo que salía antes de poder escoger. */
    static final String SIEMPRE = "filosofia,animo";
    static String nombreTema(String t) { for (int i = 0; i < TEMA.length; i++) if (TEMA[i].equals(t)) return TEMA_NOMBRE[i]; return ""; }
    static java.util.List<String> temas(int i) { return java.util.Arrays.asList((FRASES[i].length > 3 ? FRASES[i][3] : FRASES[i][1].isEmpty() ? "animo" : "filosofia").split(",")); }
    /** ¿Es de alguno de esos temas? null o vacío: cualquiera. */
    static boolean es(int i, String temas) { if (temas == null || temas.isEmpty()) return true; for (String t : temas.split(",")) if (temas(i).contains(t)) return true; return false; }
    /** De los escogidos, el que le va a esta frase. */
    static String temaDe(int i, String temas) { for (String t : temas(i)) if (("," + temas + ",").contains("," + t + ",")) return t; return temas(i).get(0); }

    static int total() { return FRASES.length; }
    static String frase(int i) { return FRASES[i][0]; }
    static String autor(int i) { return FRASES[i][1]; }
    static boolean deNexa(int i) { return FRASES[i][1].isEmpty(); }

    /** ¿Toca hoy? Solo si no salió ya este día y es de mañana. hoy y ultimo como «2026-12-25». */
    static boolean toca(String ultimo, String hoy, int hora) {
        if (hoy == null || hoy.isEmpty()) return false;
        if (hoy.equals(ultimo)) return false;
        return hora >= DESDE && hora < HASTA;
    }

    /**
     * La siguiente frase sin repetir: usadas es la lista «3,17,40» de las que ya salieron. Devuelve { índice } y la lista
     * nueva en nuevas[0]. Cuando se agotan todas, empieza otra vuelta (sin repetir la última de la vuelta anterior).
     */
    static int siguiente(String usadas, long semilla, String[] nuevas) { return siguiente(usadas, semilla, null, nuevas); }
    /** Igual, solo entre las de esos temas. Al agotarse un tema empiezan otra vez las suyas; las de los demás no se tocan. */
    static int siguiente(String usadas, long semilla, String temas, String[] nuevas) {
        java.util.List<Integer> ya = new java.util.ArrayList<>(), libres = new java.util.ArrayList<>(); int ultima = -1;
        if (usadas != null) for (String s : usadas.split(",")) { try { int k = Integer.parseInt(s.trim()); if (k >= 0 && k < FRASES.length && !ya.contains(k)) ya.add(k); } catch (NumberFormatException ignorada) { /* un resto viejo: no cuenta */ } }
        for (int i = 0; i < FRASES.length; i++) if (es(i, temas) && !ya.contains(i)) libres.add(i);
        if (libres.isEmpty()) {     // otra vuelta, sin repetir la última
            if (!ya.isEmpty()) ultima = ya.get(ya.size() - 1);
            for (java.util.Iterator<Integer> it = ya.iterator(); it.hasNext(); ) if (es(it.next(), temas)) it.remove();
            for (int i = 0; i < FRASES.length; i++) if (es(i, temas) && i != ultima) libres.add(i);
        }
        int elegida = libres.isEmpty() ? 0 : libres.get(new java.util.Random(semilla).nextInt(libres.size())); ya.add(elegida);
        if (nuevas != null && nuevas.length > 0) { StringBuilder b = new StringBuilder(); for (int k : ya) b.append(b.length() > 0 ? "," : "").append(k); nuevas[0] = b.toString(); }
        return elegida;
    }

    /** Lo que dice en voz alta: «Tu mensaje de hoy, de Séneca: …» o, si es de Nexa, «Tu mensaje de hoy: …». */
    static String dicho(int i) {
        String[] f = FRASES[i];
        return "Tu mensaje de hoy" + (f[2].isEmpty() ? "" : ", " + f[2]) + ": " + f[0];
    }

    /** Lo que lee TalkBack en el banner. */
    static String paraLector(int i) {
        String[] f = FRASES[i];
        return "Tu mensaje de hoy. " + f[0] + (f[1].isEmpty() ? "" : " " + f[1] + ".") + " Toca para cerrar.";
    }

    /** ¿Pide el mensaje de hoy? («nexa, ¿cuál es el mensaje de hoy?», «repíteme la frase del día»). Texto ya en llano. */
    static boolean pide(String llano) {
        if (llano == null) return false;
        String t = llano.trim().replaceFirst("^(?:oye |hola |hey )?nexa ", "").replaceAll("[¿?¡!.,]", "").trim();
        return t.matches("^(?:y )?(?:cual es|cual era|dime|dame|repite(?:me)?|repiteme|lee(?:me)?|vuelve a decir(?:me)?|di(?:me)? otra vez|que dice|que decia|muestrame|ensename|pon(?:me)?)"
            + " (?:el|la|tu|mi) (?:mensaje|frase|pensamiento|reflexion)(?: (?:de hoy|del dia|diario|de la manana|de esta manana))(?: otra vez| de nuevo)?$")
            || t.matches("^(?:el|la) (?:mensaje|frase) (?:de hoy|del dia)$");
    }

    // ── Lo que se pide de los temas y de si sale ──
    private static final String TM = "(?<t>[a-z]+(?: y (?:de )?[a-z]+)?)", MSJ = "(?:(?:el|mi|mis|tu|tus|los|las|la|del) )?(?:mensajes?|frases?|pensamientos?|reflexion(?:es)?)(?: (?:de hoy|del dia|diari[oa]s?|de (?:la|cada) manana|de las mananas|de todos los dias))?";
    private static String tema(String w) {
        if (w.matches("filosofia|filosofos?|filosofic[oa]s?|pensadores")) return "filosofia"; if (w.matches("animo|animos|motivacion|motivacional(?:es)?|aliento|superacion|energia")) return "animo";
        if (w.matches("naturaleza|natura|monta[nñ]as|mar|cielo|bosques?")) return "naturaleza"; return w.matches("ciencias?|cientific[oa]s?|cientificos|inventores") ? "ciencia" : "";
    }
    private static String paso(String que, String temas, String... mas) { String[] y = new String[4 + mas.length]; y[0] = "que"; y[1] = que; y[2] = "tema"; y[3] = temas; System.arraycopy(mas, 0, y, 4, mas.length); return "[" + Ordenes.paso("mensajedia", y) + "]"; }

    /** «Hoy háblame de ciencia», «ya no más de ánimo», «apaga el mensaje del día». null si no habla de eso. */
    static String entender(String original) {
        String l = Parecido.llano(original).replaceAll("[¿?¡!.,]", " ").replaceAll("\\s+", " ").trim().replaceAll("^(?:(?:nexa|oye|hola|hey|ey|por favor|porfa|bueno|listo|quiero que|me gustaria que|puedes|podrias) )+", "").replaceAll(" (?:por favor|porfa|nexa|gracias)$", "");
        if (l.matches("(?:apaga|apagame|quita|quitame|desactiva|para|cancela|elimina|ya no quiero|no quiero|no quiero mas|no me des|no me des mas|deja de darme|deja de decirme|no me digas mas|ya no me des) (?:mas )?" + MSJ + "(?: nunca mas)?") && l.matches(".*(?:del dia|diari|manana|todos los dias).*")) return paso("apagar", "");
        if (l.matches("(?:prende|activa|enciende|vuelve a (?:darme|decirme|poner|prender)|quiero otra vez|dame otra vez|quiero|dame|dime|ponme) " + MSJ + "(?: (?:otra vez|de nuevo))?(?: (?:todos los dias|cada manana|cada dia|en las mananas))") || l.matches("(?:prende|activa|enciende|vuelve a (?:darme|decirme|prender)) (?:el|mi) mensaje del dia")) return paso("prender", "");
        if (l.matches("(?:de que (?:me )?hablas|de que (?:temas )?(?:me )?puedes hablar|(?:cambia|cambiar|escoger|escojo|elegir|muestrame|ver|cuales son|que)(?: (?:los|el|de|otros|quiero))* temas?(?: tienes| hay)?)(?: (?:en|de|del|para))? " + MSJ) || l.matches("(?:los )?temas del mensaje del dia|de que es (?:el|mi) mensaje del dia|que temas tiene el mensaje del dia|configura(?:r)? (?:el|mi) mensaje del dia")) return paso("ver", "");
        if (l.matches("(?:dime|dame|quiero|leeme|mandame|sueltame) (?:una|otra|una nueva|otra nueva)? ?(?:frase|reflexion|mensaje del dia|frase del dia)(?: nueva| bonita| linda| mas| de hoy| corta)?|otra frase")) return paso("una", "");
        java.util.regex.Matcher m; 
        String[][] formas = {
            { "una", "hoy (?:hablame|quiero|dame|dime|quiero oir|quiero escuchar)(?: algo| una frase| una| una cosa| que me hables)? de(?:l| la| el)? " + TM }, { "una", "(?:hablame|dime|dame) (?:algo |una frase |una )?(?:hoy|ahora) de(?:l| la| el)? " + TM }, { "una", "(?:hablame|dime|dame|quiero) (?:algo |una frase |una )?de(?:l| la| el)? " + TM + " (?:hoy|por hoy|solo hoy|ahora)" },
            { "una", "(?:dime|dame|quiero|leeme|sueltame|una|otra) ?(?:una |otra )?(?:frase|reflexion|mensaje|pensamiento)s? (?:del? |de la |sobre |sobre la )?" + TM },
            { "solo", "(?:hablame solo|solo hablame|solo quiero|quiero solo|solo|nada mas|unicamente)(?: (?:frases|mensajes|cosas))? de(?:l| la| el)? " + TM + "(?: (?:en|para) " + MSJ + ")?" }, { "solo", "(?:que )?" + MSJ + " (?:que )?(?:sea|sean|sea solo|sean solo|sea solamente) de(?:l| la| el)? " + TM },
            { "menos", "(?:ya no|no)(?: mas| me hables| me hables mas| me hables ya| quiero| quiero mas| me digas(?: mas)?| me des(?: mas)?)?(?: (?:frases|mensajes|cosas))?(?: mas)?(?: de)? (?:la |el )?" + TM }, { "menos", "(?:quita|quitame|saca|borra|elimina|deja de hablarme de|deja)(?: (?:las|lo|los|el tema|el))?(?: frases)?(?: de)? ?(?:la |el )?" + TM + "(?: (?:de|del|en) " + MSJ + ")?" }, { "menos", "(?:me aburrio|me aburrieron|me aburren|me cansan?|estoy cansado de)(?: las| la| el| los)?(?: frases)?(?: de)? " + TM },
            { "mas", "(?:agrega|agregame|ponle|pon|ponme|a[nñ]ade|suma|mete|quiero|prende|incluye)(?: (?:tambien|frases|temas?|algo|mensajes|cosas))*(?: de)?(?: la| el)? " + TM + "(?: tambien)?(?: (?:a|en|al|para) " + MSJ + ")?" }, { "masya", "hablame (?:tambien |mas |mas seguido )?de " + TM + "(?: tambien)?" }, { "mas", "hablame (?:tambien |mas )?de(?:l| la| el)? " + TM + " (?:en|todos|cada|por) (?:" + MSJ + "|los dias|las mananas|la manana|dia|manana)" } };
        for (String[] f : formas) {
            m = java.util.regex.Pattern.compile(f[1]).matcher(l); if (!m.matches()) continue;
            StringBuilder b = new StringBuilder(); boolean todos = true; for (String w : m.group("t").split(" y (?:de )?")) { String t = tema(w); if (t.isEmpty()) todos = false; else if (b.indexOf(t) < 0) b.append(b.length() > 0 ? "," : "").append(t); }
            // «Pon ánimo», «quita la naturaleza» o «no quiero ciencia» solos pueden ser otra cosa: sin «frases», «mensaje» o «de», no
            if (!todos) { if (l.matches(".*(?:mensajes? del dia|frases? del dia|mensaje de la manana).*") && f[0].matches("una|solo|mas")) return paso("ver", "", "otro", m.group("t")); continue; }
            if (f[0].matches("mas|menos") && !l.matches(".*(?:\\bde\\b|frases|mensaje|del dia).*")) continue;
            return f[0].equals("masya") ? paso("mas", b.toString(), "frase", "si") : paso(f[0], b.toString());
        }
        return null;
    }
}
