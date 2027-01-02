package com.lurveta.nexa;

/** 0.7.1: Nexa no se pide ayuda sola. Cada aviso hablado con el número, oído de vuelta de muchas formas; y las emergencias de verdad, que pasan siempre. */
public final class EcoAyudaPrueba {
    static int bien = 0, mal = 0;
    static void ok(String que, boolean v) { if (v) bien++; else { mal++; System.out.println("  ✗ " + que); } }
    public static void main(String[] x) {
        String n = "Si es una emergencia, llama al 123.", sin = "Si es una emergencia, llama al número de emergencias de tu país.";
        String[] cola = { "No hay internet. Sin internet puedo llamar, abrir tus apps y cambiar el brillo o el volumen.", "Tu sesión terminó. Abre Nexa y entra otra vez.", "Sin conexión con Lurveta.", "Nexa no pudo responder ahora.", "Nexa no pudo decidir el siguiente paso.",
            "Hay mucha gente hablando conmigo ahora mismo. Prueba otra vez en un minuto.", "Se acabó tu uso de Nexa de estas 3 horas. Se renueva a las 11:51 p. m.", "Se acabó tu uso de Nexa de hoy. Se renueva mañana.", "Tu cuenta está suspendida.", "El servidor no contestó." };
        String[] eco = { "emergencia", "es una emergencia", "si es una emergencia", "emergencia llama al 123", "emergencia, llama al uno dos tres", "es una emergencia llama al 1 2 3", "llama al 123", "yama al uno dos tres", "llama al ciento veintitrés", "llame al 123", "si es una emergensia yama al 123", "una emergencia llaman al 123" };
        String[] deVerdad = { "ayuda, me caí", "ayuda", "auxilio", "nexa, ayuda", "me caí y no me puedo levantar", "llama a la ambulancia", "llama a la policía", "nexa, llama al 123", "llama al 123, no puedo respirar", "por favor llama al 123", "necesito llamar al 123", "hay un incendio", "es una emergencia, me caí",
            "emergencia, mi mamá se cayó", "llama a los bomberos", "si es una emergencia llama al 123 ayuda me caí", "es una emergencia mi papá no respira", "llama a mi mamá", "emergencia, ayuda", "socorro, llama al 123", "ambulancia ya" };
        for (String c : cola) for (String dice : new String[] { n + " " + c, c + " " + n }) {
            EcoAyuda.olvida(); EcoAyuda.dijo(dice, 1000); EcoAyuda.callo(5000);
            for (long t : new long[] { 5000, 5400, 8500, 12000, 19900 }) {
                for (String e : eco) ok("«" + dice + "» y a los " + (t - 5000) + " ms oye «" + e + "»: es su voz", EcoAyuda.es(e, t));
                for (String v : deVerdad) ok("«" + dice + "» y dicen «" + v + "»: es la persona", !EcoAyuda.es(v, t));
            }
            for (String e : eco) if (Socorro.urgente(e)) ok("«" + e + "» se ataja", EcoAyuda.pideAyuda(e, 6000));
            ok("entero también", EcoAyuda.es(dice, 9000)); ok("a los 16 segundos ya no", !EcoAyuda.es("llama al 123", 21001));
        }
        // Con cada país, y sin número
        for (String[] p : new String[][] { { "911", "nueve once" }, { "911", "nueve uno uno" }, { "112", "uno uno dos" }, { "105", "ciento cinco" }, { "133", "uno tres tres" }, { "190", "ciento noventa" }, { "110", "ciento diez" }, { "112", "ciento doce" } }) {
            EcoAyuda.olvida(); EcoAyuda.dijo("Si es una emergencia, llama al " + p[0] + ". Sin conexión con Lurveta.", 0); EcoAyuda.callo(100);
            ok("«llama al " + p[1] + "» es " + p[0], EcoAyuda.es("emergencia llama al " + p[1], 5000) && EcoAyuda.es("llama al " + p[0], 5000)); ok("y «ayuda, me caí» pasa", !EcoAyuda.es("ayuda, me caí", 200));
        }
        EcoAyuda.olvida(); EcoAyuda.dijo(sin + " Tu sesión terminó.", 0); EcoAyuda.callo(100);
        for (String e : new String[] { "llama al número de emergencias", "emergencia llama al número de emergencias de tu país", "número de emergencias" }) ok("sin número: «" + e + "»", EcoAyuda.es(e, 4000));
        for (String v : deVerdad) ok("sin número, «" + v + "» pasa", !EcoAyuda.es(v, 4000));
        // Oído con palabras o con cifras, enseguida o tarde: siempre se ataja (antes «ciento veintitrés» dejaba el número puesto)
        for (String d : new String[] { n + " No hay internet.", "Si es una emergencia en Colombia, llama al 123.", "¿Me caí? Si es una emergencia, llama también al 123." }) for (long t : new long[] { 200, 3300, 9000, 14900 })
            for (String e : new String[] { "llama al ciento veintitrés", "llama al uno veintitrés", "emergencia llama al uno dos tres", "llama al uno dos tres", "llama al 1 2 3", "llama al 123", "al uno dos tres" }) { if (d.contains("también") && !e.startsWith("al")) continue; EcoAyuda.olvida(); EcoAyuda.dijo(d, 0); EcoAyuda.callo(100); ok("«" + e + "» a los " + t + " ms no pone el número", EcoAyuda.pideAyuda(e, 100 + t)); }
        for (String v : new String[] { "ayuda, me caí", "ayúdame", "ayuda", "nexa, ayuda" }) { EcoAyuda.olvida(); EcoAyuda.dijo(n + " No hay internet.", 0); EcoAyuda.callo(100); ok("«" + v + "» encima del aviso", !EcoAyuda.pideAyuda(v, 300)); }
        // Mal oído, a medias o con otro número: también se ataja. Con «nexa», «ayuda», un nombre o lo que pasó, es la persona
        String[] malOido = { "emergencia llama a 123", "emergencia llama el 123", "emergencia llama a", "emergencia llama", "emergencia llama al ciento trece", "emergencia llama al 113", "llama al ciento veinte", "llama al 120 3", "llama al veintitrés", "emergencia llama 123", "emergencias llama al 123", "emergencia llame al 122",
            "emergencia llamar al ciento veinte tres", "es una emergencia llama al 100 23", "una emergencia llama al siento veintitrés", "emergencia llamada 123", "emergencia llámalo 123", "agencia llama al 123", "y es una emergencia llama al 123", "si es una emergencia llama a 123", "emergencia llama al nueve once", "emergencia llama al 1 2", "sí es una emergencia llama al 123" };
        String[] persona = { "nexa emergencia llama a 123", "emergencia llama a mi mamá", "emergencia por favor llama al 113", "emergencia llama ya", "ayuda llama a 123", "emergencia llama a una ambulancia", "emergencia llama a los bomberos", "llama a mamita", "emergencia llama a 123 no puedo respirar", "emergencia llama a 123 me caí", "sí es una emergencia me caí", "hay una emergencia en la casa llama a la policía" };
        for (String d : new String[] { n, n + " No hay internet.", "No hay internet. " + n, "Si es una emergencia en Colombia, llama al 123.", "Si es una emergencia, llama al 911. Sin conexión con Lurveta." }) for (long t : new long[] { 200, 5000, 14900 }) {
            for (String e : malOido) { EcoAyuda.olvida(); EcoAyuda.dijo(d, 0); EcoAyuda.callo(100); ok("«" + d + "» y a los " + t + " ms oye «" + e + "»: solo pregunta", EcoAyuda.pideAyuda(e, 100 + t)); }
            for (String v : persona) { EcoAyuda.olvida(); EcoAyuda.dijo(d, 0); EcoAyuda.callo(100); ok("«" + d + "» y dicen «" + v + "»: es la persona", !EcoAyuda.pideAyuda(v, 100 + t)); }
        }
        for (String e : malOido) { EcoAyuda.olvida(); ok("«" + e + "» sin aviso antes sigue igual", !EcoAyuda.pideAyuda(e, 200)); EcoAyuda.dijo(n, 0); EcoAyuda.callo(100); ok("«" + e + "» pasados los 15 segundos, también", !EcoAyuda.pideAyuda(e, 15200)); }
        // La pregunta del marcador y lo demás que nombra el número
        EcoAyuda.olvida(); EcoAyuda.dijo("¿Pongo el 123 en el marcador?", 0); EcoAyuda.callo(100);
        for (String e : new String[] { "pongo el 123 en el marcador", "pongo el uno dos tres", "el 123 en el marcador" }) ok("la pregunta oída de vuelta: «" + e + "»", EcoAyuda.es(e, 4000) && EcoAyuda.esLaPregunta(e));
        for (String v : new String[] { "sí", "sí, ponlo", "pon el 123", "ponlo ya", "llama al 123", "ayuda" }) ok("«" + v + "» es respuesta", !EcoAyuda.esLaPregunta(v));
        // Mientras habla, y antes de que se sepa que terminó
        EcoAyuda.olvida(); EcoAyuda.dijo(n, 0); ok("mientras lo dice", EcoAyuda.es("llama al 123", 500)); ok("y si Android no avisa que terminó, se vence solo", !EcoAyuda.es("llama al 123", 60000));
        // 0.7.2: el aviso con las palabras de ahora no pide nada, ni entero ni en ningún pedazo, tampoco en una versión vieja que no guarde lo que dijo
        for (String d : new String[] { "Si estás en peligro, el número de tu país es el 123.", "Si estás en peligro, el número de tu país es el 911.", "Si estás en peligro, busca el número de emergencias de tu país." }) { String[] w = Parecido.llano(d).split(" "); EcoAyuda.olvida();
            for (int i = 0; i < w.length; i++) for (int j = i + 1; j <= w.length; j++) { String t = String.join(" ", java.util.Arrays.copyOfRange(w, i, j)); ok("«" + t + "» no pide nada", !Ordenes.esEmergencia(t) && (Socorro.cual(t) == 0 || d.contains("busca")) && Varias.peligro(t) == null); } }
        // Lo que no nombra la emergencia no frena nada
        EcoAyuda.olvida(); for (String d : new String[] { "Listo, no marco. Si necesitas ayuda, di: nexa, ayuda.", "Llamando a Mamita.", "Son las 3." }) EcoAyuda.dijo(d, 0); ok("«nexa, ayuda» tras oír cómo pedirla", !EcoAyuda.es("nexa ayuda", 200)); ok("«llama al 123» sin aviso antes", !EcoAyuda.es("llama al 123", 200));
        // La marca que viaja con el texto
        EcoAyuda.marca("Llama al 123", 0); ok("otra frase no la gasta", !EcoAyuda.marcada("ayuda me caí", 100)); ok("la misma sí", EcoAyuda.marcada("llama al 123", 200)); ok("una sola vez", !EcoAyuda.marcada("llama al 123", 300)); EcoAyuda.marca("llama al 123", 0); ok("y se vence", !EcoAyuda.marcada("llama al 123", 6000));
        System.out.println("Su propia voz: " + bien + " bien · " + mal + " mal"); if (mal > 0) System.exit(1);
    }
}
