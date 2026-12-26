package com.lurveta.os;

import java.text.Normalizer;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/**
 * Bancos, billeteras y gestores de claves: nada de ellos se muestra en las gafas ni se le pasa a Nexa (decisión del dueño,
 * 23 dic 2026). Los mismos nombres que modulos/nexus/vetadas.js. Java puro. Ante la duda, se bloquea.
 */
final class Vetadas {
    private Vetadas() {}
    private static final java.util.regex.Pattern TROZOS = java.util.regex.Pattern.compile("banc[ao]|bank|wallet|billetera|nequi|daviplata|davivienda|bbva|colpatria|paypal|mercadopago|rappipay|binance|coinbase|metamask|crypto|cripto|bitcoin|trading|broker|invest(?!iga)|inversion|finance|finanz|fintech|credito|authenticator|onepassword|1password|bitwarden|lastpass|dashlane|keepass|passwordmanager");
    private static final Set<String> TRAMOS = new HashSet<>(Arrays.asList("nu", "itau", "uala", "movii", "tpaga", "powwi", "spay", "spaylite", "paisa", "lulo"));
    static boolean paquete(String p) {
        if (p == null) return false;
        String n = Normalizer.normalize(p.toLowerCase(java.util.Locale.ROOT), Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        if (TROZOS.matcher(n).find()) return true;
        for (String t : n.split("[._-]+")) if (TRAMOS.contains(t)) return true;
        return false;
    }
}
