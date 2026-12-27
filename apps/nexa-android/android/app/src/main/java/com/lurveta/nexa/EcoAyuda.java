package com.lurveta.nexa;

import java.util.ArrayDeque;

/**
 * 0.7.1: que Nexa nunca tome su propia voz por un pedido de emergencia. Cuando dice una frase que nombra la emergencia o su número («Si es una
 * emergencia, llama al 123»), lo que se oiga después y se parezca a esa frase no llama, no escribe y no pone el número: a lo más, Nexa pregunta.
 * Se compara el texto, no solo el tiempo: «ayuda, me caí», «no puedo respirar» o «nexa, llama al 123» pasan siempre, en el mismo segundo.
 * Java puro, sin Android: pruebas/EcoAyudaPrueba.java. Los relojes son los del que llama (uptimeMillis).
 */
final class EcoAyuda {
    private EcoAyuda() {}
    /** Cuánto dura, desde que Nexa termina de decirla. El reconocedor puede entregar tarde lo que oyó. */
    static final long VENTANA = 15000;
    private static final class Frase { String[] w; long hasta; boolean suena; }
    private static final ArrayDeque<Frase> dichas = new ArrayDeque<>();
    private static String duda = ""; private static long dudaHasta;

    /** Nexa empieza a decir eso (o TalkBack lo va a leer). Si no nombra la emergencia, no se guarda nada. */
    static synchronized void dijo(String frase, long ahora) {
        limpia(ahora); if (frase == null || !Socorro.nombra(frase)) return;
        String[] w = palabras(frase); if (w.length == 0) return;
        Frase f = new Frase(); f.w = w; f.suena = true; f.hasta = ahora + 1500 + frase.length() * 85L + VENTANA; dichas.addLast(f); while (dichas.size() > 6) dichas.removeFirst();
    }
    /** Terminó de hablar o la callaron: la cuenta va desde aquí. */
    static synchronized void callo(long ahora) { for (Frase f : dichas) if (f.suena) { f.suena = false; f.hasta = ahora + VENTANA; } }
    static synchronized void olvida() { dichas.clear(); duda = ""; }
    private static void limpia(long ahora) { for (java.util.Iterator<Frase> i = dichas.iterator(); i.hasNext(); ) { long h = i.next().hasta; if (h < ahora) i.remove(); } }

    /** ¿Lo oído se parece a lo que Nexa acaba de decir? Quien grita ayuda o cuenta lo que le pasa nunca cuenta como eco. */
    static synchronized boolean es(String oido, long ahora) {
        limpia(ahora); if (dichas.isEmpty() || oido == null || Socorro.grita(oido) && !contiene(oido)) return false;
        String[] a = palabras(oido); if (a.length == 0) return false;
        if (avisoMalOido(oido)) return true;
        int m = 99; for (Frase f : dichas) m = Math.min(m, a.length > 2 && salteada(a, f.w) ? 0 : cambios(a, f.w));
        // Tal cual, es su voz. Con palabras de más, solo si son poquitas y no cuentan nada grave («…y mi papá no respira»)
        return m == 0 || m <= Math.min(2, a.length / 5) && Varias.peligro(oido) == null;
    }
    /** Lo mismo, y además pedía la emergencia: es lo único que hay que atajar. */
    static boolean pideAyuda(String oido, long ahora) { return oido != null && es(oido, ahora) && (avisoMalOido(oido) || Socorro.urgente(oido) || CON_NUMERO.matcher(" " + String.join(" ", palabras(oido)) + " ").find()); }
    // «llama al ciento veintitrés»: no nombra la línea con las palabras de siempre, pero deja el número puesto
    private static final java.util.regex.Pattern CON_NUMERO = java.util.regex.Pattern.compile(" (?:\\d{3}|[1-9] [0-9] [0-9]) ");
    // Su aviso con el número mal oído, a medias o sin número («emergencia, llama al ciento trece», «…llama a»): solo palabras del aviso y un número cualquiera.
    // Con «nexa», «ayuda», «por favor», un nombre o lo que pasó ya no calza: es la persona
    private static final String NUMERO = "(?:\\d+|[cs]ien(?:to)?|cero|un[oa]?|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieci[a-z]+|veint[a-z]+|treinta|noventa|nove[cs]ientos|y)";
    private static final java.util.regex.Pattern AVISO = java.util.regex.Pattern.compile("(?:(?:y )?(?:si )?(?:es )?(?:una )?(?:emergencias?|urgencias?|agencia) )?(?:ll|y)am(?:a|e|ar|ada|alo|an)(?: (?:a|al|el|los|las|la))?(?: numero)?(?: " + NUMERO + ")*");
    private static boolean avisoMalOido(String oido) { String l = Parecido.llano(oido); if (!AVISO.matcher(l).matches()) return false; for (Frase f : dichas) if ((" " + String.join(" ", f.w) + " ").contains(" yama al ")) return true; return false; }
    // Un trozo de cinco palabras o más, tal cual lo dijo: aunque nombre la ayuda, es su voz. Lo más corto («nexa, ayuda») siempre es de la persona
    private static boolean contiene(String oido) { String[] a = palabras(oido); if (a.length < 5) return false; for (Frase f : dichas) if (cambios(a, f.w) == 0) return true; return false; }

    /** Lo oído por el micrófono de la app viaja como texto hasta la orden: aquí queda marcado para que allá solo se pregunte. */
    static synchronized void marca(String oido, long ahora) { duda = Parecido.llano(oido); dudaHasta = ahora + 5000; }
    static synchronized boolean marcada(String texto, long ahora) { boolean si = !duda.isEmpty() && ahora <= dudaHasta && duda.equals(Parecido.llano(texto)); if (si) duda = ""; return si; }

    /** ¿Es la pregunta de Nexa («¿Pongo el 123 en el marcador?») y no una respuesta? Nadie contesta con «pongo» ni con «en el marcador». */
    static boolean esLaPregunta(String oido) { return (" " + Parecido.llano(oido) + " ").matches(".* (?:pongo|marcador) .*") && !Socorro.grita(oido); }

    // Palabras que hay que cambiar, quitar o poner para que lo oído quede dentro de la frase, en cualquier parte de ella
    static int cambios(String[] a, String[] f) {
        int[] v = new int[f.length + 1];
        for (int i = 1; i <= a.length; i++) {
            int[] n = new int[f.length + 1]; n[0] = i;
            for (int j = 1; j <= f.length; j++) n[j] = Math.min(v[j - 1] + (suena(a[i - 1], f[j - 1]) ? 0 : 1), Math.min(v[j], n[j - 1]) + 1);
            v = n;
        }
        int m = Integer.MAX_VALUE; for (int x : v) m = Math.min(m, x); return m;
    }
    // «emergencia, llama al 123» de «Si es una emergencia en Colombia, llama al 123»: las mismas palabras, en orden, con dos o tres que no se oyeron
    private static boolean salteada(String[] a, String[] f) {
        for (int i = 0; i + a.length <= f.length; i++) { int k = 0, j = i; for (; j < Math.min(f.length, i + a.length + 3) && k < a.length; j++) if (suena(a[k], f[j])) k++; if (k == a.length) return true; }
        return false;
    }
    private static boolean suena(String a, String b) {
        if (a.equals(b)) return true;
        if (Character.isDigit(a.charAt(0)) || Character.isDigit(b.charAt(0)) || Math.min(a.length(), b.length()) < 4) return false;
        return letras(a, b) <= (Math.max(a.length(), b.length()) >= 9 ? 2 : 1);
    }
    private static int letras(String a, String b) {
        int[] v = new int[b.length() + 1]; for (int j = 0; j < v.length; j++) v[j] = j;
        for (int i = 1; i <= a.length(); i++) { int[] n = new int[v.length]; n[0] = i; for (int j = 1; j < n.length; j++) n[j] = Math.min(v[j - 1] + (a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1), Math.min(v[j], n[j - 1]) + 1); v = n; }
        return v[v.length - 1];
    }

    private static final String[][] NUMEROS = { { "(?:ciento|uno|un|cien) veinti ?tres|(?:ciento|uno|un|cien) veinte y tres|cien y veintitres", "123" }, { "ciento treinta y tres", "133" }, { "ciento noventa", "190" }, { "ciento doce", "112" }, { "ciento diez", "110" }, { "ciento cinco", "105" }, { "novecientos once", "911" },
        { "once", "1 1" }, { "doce", "1 2" }, { "diez", "1 0" }, { "trece", "1 3" }, { "veintitres", "2 3" }, { "cero", "0" }, { "uno|una(?= dos tres)", "1" }, { "dos", "2" }, { "tres", "3" }, { "cuatro", "4" }, { "cinco", "5" }, { "nueve", "9" } };
    /** Las palabras como suenan: «yama al uno dos tres» y «llama al 123» son lo mismo. */
    static String[] palabras(String t) {
        String l = " " + Parecido.llano(t) + " ";
        for (String[] n : NUMEROS) l = l.replaceAll("(?<= )(?:" + n[0] + ")(?= )", n[1]);
        for (String x = ""; !x.equals(l); ) { x = l; l = l.replaceAll("(?<= )(\\d+) (?=\\d+ )", "$1"); }
        l = l.replace("ll", "y").replace("h", "").replace("v", "b").replace("z", "s").replaceAll("c(?=[ei])", "s").replaceAll("qu?(?=[eia])", "k").replace("c", "k").replaceAll("\\s+", " ").trim();
        return l.isEmpty() ? new String[0] : l.split(" ");
    }
}
