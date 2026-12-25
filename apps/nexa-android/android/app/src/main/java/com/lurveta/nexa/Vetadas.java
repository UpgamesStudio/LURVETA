package com.lurveta.nexa;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Apps donde Nexa no entra nunca: bancos, billeteras, inversiones, cripto y gestores de claves.
 *
 * Decisión del dueño (23 dic 2026). Es la primera cerradura y vive en el teléfono: Nexa no abre esas apps, no lee
 * ni captura su pantalla, no toca ni escribe en ellas y no lee sus notificaciones, lo pida quien lo pida (una orden
 * por voz, el plan del servidor, una rutina o un texto en pantalla). No hay interruptor para apagarla, y ante la
 * duda se bloquea. El servidor tiene la segunda cerradura con las mismas reglas (modulos/nexus/vetadas.js): si
 * cambias una, cambia la otra. Sin Android, para probarla sola (pruebas/VetadasPrueba.java).
 */
final class Vetadas {
    private Vetadas() {}

    static final String AVISO = "Con las apps de banco, de dinero o de claves no me meto. Es por tu seguridad: ahí solo tú.";

    // Trozos que delatan una app o una web de dinero o de claves, estén donde estén en el nombre del paquete o del dominio
    private static final Pattern TROZOS = Pattern.compile("banc[ao]|bank|wallet|billetera|nequi|daviplata|davivienda|bbva|colpatria|paypal|mercadopago|rappipay"
        + "|binance|coinbase|metamask|crypto|cripto|bitcoin|trading|broker|invest(?!iga)|inversion|finance|finanz|fintech|credito"
        + "|authenticator|onepassword|1password|bitwarden|lastpass|dashlane|keepass|passwordmanager");
    // Nombres cortos: solo si son un tramo entero (com.nu.production, nu.com.co), para no confundirlos con otras palabras
    private static final Set<String> TRAMOS = new HashSet<>(Arrays.asList("nu", "itau", "uala", "movii", "tpaga", "powwi", "spay", "spaylite", "paisa", "lulo"));
    // El nombre que se ve bajo el icono o que dice la persona
    private static final Pattern NOMBRES = Pattern.compile(".*\\b(?:bancos?|banca|bancolombia|[a-z]*bank[a-z]*|wallet|billetera|nequi|daviplata|davivienda|bbva|colpatria|paypal"
        + "|mercado ?pago|rappi ?pay|google pay|gpay|samsung pay|binance|coinbase|metamask|crypto|criptomonedas?|bitcoin|trading|broker"
        + "|authenticator|1password|bitwarden|lastpass|dashlane|keepass[a-z0-9]*)\\b.*");
    private static final Set<String> NOMBRES_ENTEROS = new HashSet<>(Arrays.asList("nu", "itau", "uala", "movii", "tpaga", "powwi", "lulo"));
    private static final Pattern NAVEGADOR = Pattern.compile("chrome|firefox|mozilla|browser|opera|brave|emmx|duckduckgo|quicksearchbox");
    private static final Pattern DIRECCION = Pattern.compile("^(?:https?://)?((?:[a-z0-9-]+\\.)+[a-z]{2,})(?:[/:?#]\\S*)?$");

    private static String normal(String s) { return s == null ? "" : Parecido.llano(s).trim(); }

    /** Solo para las pruebas (lo pone PruebaOrden, que no existe en la versión que se reparte): un paquete MÁS que se veta. Nunca quita ninguno. */
    static volatile String deMentira;

    /** ¿Este paquete de Android (o dominio) es de una app vetada? */
    static boolean paquete(String paquete) {
        String p = paquete == null ? "" : paquete.toLowerCase(java.util.Locale.ROOT).trim();
        if (p.isEmpty()) return false;
        if (p.equals(deMentira)) return true;
        if (TROZOS.matcher(p).find()) return true;
        for (String t : p.split("[._-]+")) if (TRAMOS.contains(t)) return true;
        return false;
    }

    /** ¿Este nombre de app («Nequi», «Banco de Bogotá») es de una app vetada? */
    static boolean nombre(String nombre) {
        String n = normal(nombre).replaceAll("\\s+", " ");
        return !n.isEmpty() && (NOMBRES.matcher(n).matches() || NOMBRES_ENTEROS.contains(n));
    }

    /** ¿El paquete es un navegador? Ahí se mira además la dirección abierta. */
    static boolean navegador(String paquete) {
        return paquete != null && NAVEGADOR.matcher(paquete.toLowerCase(java.util.Locale.ROOT)).find();
    }

    /** ¿Este texto (la barra de direcciones de un navegador) es la web de un banco? */
    static boolean direccion(String texto) {
        if (texto == null) return false;
        Matcher m = DIRECCION.matcher(texto.trim().toLowerCase(java.util.Locale.ROOT));
        return m.matches() && paquete(m.group(1));
    }
}
