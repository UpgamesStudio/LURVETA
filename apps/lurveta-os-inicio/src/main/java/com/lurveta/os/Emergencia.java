package com.lurveta.os;

import java.util.Locale;
import java.util.function.Predicate;

/**
 * Qué número de emergencia mostrar. Un número equivocado es peor que ninguno: si no se sabe en qué país está el celular, no se adivina
 * por el idioma; se abre el teclado de emergencia de Android, que sirve bloqueado y sin SIM. Sin Android, para probarlo en el computador.
 */
final class Emergencia {
    private Emergencia() {}
    private static final String[][] NUMEROS = { { "123", "CO" }, { "911", "MX AR EC PE VE PY UY CR PA HN SV DO PR US CA GT" }, { "133", "CL" }, { "190", "BR" }, { "110", "BO" }, { "118", "NI" }, { "106", "CU" } };

    /**
     * red: el país de la antena; sim: el de la SIM; lista: hay una SIM lista para llamar; sirve: si Android trata ese número como emergencia
     * aquí. "" = el teclado de emergencia de Android.
     */
    static String numero(String red, String sim, boolean lista, Predicate<String> sirve) {
        String p = red == null || red.trim().isEmpty() ? sim : red; if (p == null || p.trim().isEmpty()) return ""; p = p.trim().toUpperCase(Locale.ROOT);
        for (String[] x : NUMEROS) if ((" " + x[1] + " ").contains(" " + p + " ")) return lista || sirve.test(x[0]) ? x[0] : "";     // sin SIM, un número que Android no conoce no saldría
        return sirve.test("112") ? "112" : "";
    }
}
