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
        { "El sol es nuevo cada día.", "Heráclito", "de Heráclito" },
        { "No puedes entrar dos veces en el mismo río, porque aguas nuevas fluyen siempre.", "Heráclito", "de Heráclito" },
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
        { "Sé como el promontorio contra el que rompen las olas: sigue firme y calma el agua a su alrededor.", "Marco Aurelio, Meditaciones", "de Marco Aurelio" },
        { "Está en tu poder retirarte en ti mismo cuando quieras.", "Marco Aurelio, Meditaciones", "de Marco Aurelio" },
        { "El universo es cambio; la vida es opinión.", "Marco Aurelio, Meditaciones", "de Marco Aurelio" },
        { "La mejor manera de vengarte es no parecerte a quien te hizo daño.", "Marco Aurelio, Meditaciones", "de Marco Aurelio" },
        { "Aprovecha el día y confía lo menos posible en el mañana.", "Horacio, Odas", "de Horacio" },
        { "Quizá algún día también esto sea grato de recordar.", "Virgilio, Eneida", "de Virgilio" },
        { "Resistan, y guárdense para los días mejores.", "Virgilio, Eneida", "de Virgilio" },
        { "La gota horada la piedra.", "Ovidio, Epístolas desde el Ponto", "de Ovidio" },
        { "El viaje de mil leguas empieza con un solo paso.", "Lao Tse, Tao Te Ching", "de Lao Tse" },
        { "El árbol que llena los brazos nació de un brote diminuto.", "Lao Tse, Tao Te Ching", "de Lao Tse" },
        { "La torre de nueve pisos se levantó de un montón de tierra.", "Lao Tse, Tao Te Ching", "de Lao Tse" },
        { "Todo lo difícil empezó siendo fácil.", "Lao Tse, Tao Te Ching", "de Lao Tse" },
        { "Quien conoce a los demás es perspicaz; quien se conoce a sí mismo es sabio.", "Lao Tse, Tao Te Ching", "de Lao Tse" },
        { "Quien vence a otros es fuerte; quien se vence a sí mismo es poderoso.", "Lao Tse, Tao Te Ching", "de Lao Tse" },
        { "Quien está contento con lo que tiene es rico.", "Lao Tse, Tao Te Ching", "de Lao Tse" },
        { "Nada hay más blando que el agua, y nada la supera para vencer lo duro.", "Lao Tse, Tao Te Ching", "de Lao Tse" },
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
        { "Si lloras cuando te falta el sol, también te pierdes las estrellas.", "Tagore, Pájaros perdidos", "de Tagore" },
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
        { "Aquí estoy. Vamos por este día.", "", "" }
    };

    /** Desde qué hora y hasta cuál cuenta como «la mañana» (hora del teléfono). */
    static final int DESDE = 4, HASTA = 13;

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
    static int siguiente(String usadas, long semilla, String[] nuevas) {
        int n = FRASES.length;
        boolean[] ya = new boolean[n];
        int cuenta = 0, ultima = -1;
        if (usadas != null) for (String s : usadas.split(",")) {
            try { int k = Integer.parseInt(s.trim()); if (k >= 0 && k < n && !ya[k]) { ya[k] = true; cuenta++; ultima = k; } }
            catch (NumberFormatException ignorada) { /* un resto viejo: no cuenta */ }
        }
        String base = usadas == null ? "" : usadas.trim();
        int evitar = -1;
        if (cuenta >= n) { ya = new boolean[n]; cuenta = 0; base = ""; evitar = ultima; }   // otra vuelta, sin repetir la última
        int libres = n - cuenta - (evitar >= 0 ? 1 : 0);
        int salto = new java.util.Random(semilla).nextInt(Math.max(1, libres)), elegida = -1;
        for (int i = 0; i < n; i++) {
            if (ya[i] || i == evitar) continue;
            if (salto-- == 0) { elegida = i; break; }
        }
        if (elegida < 0) elegida = 0;
        if (nuevas != null && nuevas.length > 0) nuevas[0] = base.isEmpty() ? String.valueOf(elegida) : base + "," + elegida;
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
}
