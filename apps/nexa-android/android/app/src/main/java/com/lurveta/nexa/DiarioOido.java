package com.lurveta.nexa;

import android.content.Context;

/**
 * 0.6.1: un registro corto de la escucha, solo en el teléfono, para saber por qué «nexa» no la despierta en un celular
 * de verdad. Guarda la hora, qué oído, el reconocedor, el error y el nivel: nunca lo que se dijo. Lo mismo que se repite
 * se cuenta en la línea anterior («×12») en vez de llenar el registro. Se copia con «copia el registro de la escucha».
 */
final class DiarioOido {
    private DiarioOido() {}
    static final int TOPE = 80;
    private static final String CLAVE = "oido_diario";

    /** Junta una línea nueva al registro (texto puro, sin la hora): si es igual a la última, solo suma una vez más. */
    static String juntar(String todo, String hora, String linea) {
        String[] l = todo == null || todo.isEmpty() ? new String[0] : todo.split("\n");
        StringBuilder b = new StringBuilder();
        if (l.length > 0) {
            String ultima = l[l.length - 1];
            String cuerpo = cuerpo(ultima);
            if (cuerpo.equals(linea)) {
                int n = veces(ultima) + 1;
                l[l.length - 1] = ultima.replaceFirst(" ×\\d+$", "") + " ×" + n;
                return String.join("\n", l);
            }
        }
        int desde = Math.max(0, l.length - (TOPE - 1));
        for (int i = desde; i < l.length; i++) b.append(l[i]).append('\n');
        b.append(hora).append(' ').append(linea);
        return b.toString();
    }

    private static String cuerpo(String l) {
        String s = l.replaceFirst(" ×\\d+$", "");
        int k = s.indexOf(' ');
        return k < 0 ? s : s.substring(k + 1);
    }
    private static int veces(String l) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile(" ×(\\d+)$").matcher(l);
        return m.find() ? Integer.parseInt(m.group(1)) : 1;
    }

    static synchronized void anotar(Context c, String linea) {
        if (c == null || linea == null) return;
        try {
            android.content.SharedPreferences p = c.getSharedPreferences("nexa_oido", Context.MODE_PRIVATE);
            String hora = new java.text.SimpleDateFormat("dd/MM HH:mm:ss", java.util.Locale.US).format(new java.util.Date());
            p.edit().putString(CLAVE, juntar(p.getString(CLAVE, ""), hora, linea)).apply();
        } catch (Exception ignorada) { /* el registro es una ayuda: nunca tumba la escucha */ }
    }

    static String leer(Context c) {
        try { return c.getSharedPreferences("nexa_oido", Context.MODE_PRIVATE).getString(CLAVE, ""); } catch (Exception e) { return ""; }
    }

    static void borrar(Context c) {
        try { c.getSharedPreferences("nexa_oido", Context.MODE_PRIVATE).edit().remove(CLAVE).apply(); } catch (Exception ignorada) { /* nada que borrar */ }
    }

    /** El nivel de una escucha en pocas letras: «plano», «sin nivel» o «-2..9». */
    static String nivel(int niveles, float min, float max) {
        if (niveles < 5) return "sin nivel";
        if (max - min < 0.01f) return "plano " + Math.round(min);
        return Math.round(min) + ".." + Math.round(max);
    }
}
