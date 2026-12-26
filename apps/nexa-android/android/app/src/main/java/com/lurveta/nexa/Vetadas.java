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
    // Apps de dinero por su paquete exacto, el de su ficha en Google Play
    private static final Set<String> PAQUETES = new HashSet<>(Arrays.asList(
        "ai.powerup.stori", "air.prex", "air.prexargentina", "app.confiar.com.co", "ar.com.bna.digital", "ar.com.personalpay", "bcr.movil",
        "bnb.com.bo.bnbmovil", "bo.tigo.mfsapp", "br.com.bb.android", "br.com.bradesco.next", "br.com.intermedium", "br.com.neon", "br.com.uol.ps.myaccount",
        "br.gov.caixa.superapp", "br.gov.caixa.tem", "cl.android", "cl.bci.app.personas", "cl.bci.sismo.mach", "cl.coopeuchdale", "cl.santander.smartphone",
        "co.bold", "co.com.ath.bbog.icbs", "co.com.ath.bocc.qa.icbs", "co.com.bmm", "co.com.jfk.app", "co.com.porvenir.appmobile", "co.com.tuya.app",
        "co.littio.app", "co.rapicredit", "com.addimobile", "com.airtm.android", "com.applemoncash", "com.appmovil.app", "com.areamovil.cfa",
        "com.artech.infocorp_bhd.bhd", "com.astropaycard.android", "com.avalsolucionesdigitalessa.dale_app_embedded",
        "com.banesco.banescomovilpa.tcmbpa.android", "com.banregio.hey", "com.bcp.innovacxion.yapeapp", "com.bcs.retail", "com.belo.android", "com.bgeneral",
        "com.bitso.alpha", "com.bradesco", "com.bybit.app", "com.citibanamex.banamexmobile", "com.cloudsourceit.banregio", "com.co.app.pj.latam",
        "com.co.app.unica.latam", "com.coink.app", "com.cotrafa.sirius.svp", "com.crezcamos.users", "com.dolarapp", "com.finandina.softotp",
        "com.global66.cards", "com.gnbsudmov", "com.grupoavalav.icbs", "com.ibm.fna.movil", "com.inbursa.client", "com.ionicframework.myapp686494",
        "com.ionicframework.tabs842240", "com.jepmovil", "com.krealo.tenpo", "com.kubo.efecty", "com.kueski.os", "com.mgi.moneygram",
        "com.moneybookers.skrillpayments", "com.mooveit.bcpb", "com.movilred.merchant", "com.movilred.subscriber", "com.oldmutual.mobileapp",
        "com.pacifico.movilmatico", "com.pagopopmobile", "com.payoneer.android", "com.pdp.bim", "com.picpay", "com.playdigital.modo",
        "com.popular.app.android", "com.proteccionapp", "com.remitly.androidapp", "com.santander.app", "com.solventa.app", "com.supervielle",
        "com.taptapsend", "com.tarjetanaranja.ncuenta", "com.tpago.movil", "com.transferwise.android", "com.triico.app", "com.tyba.app",
        "com.uobapp.bdbcorporate", "com.visionamos.app", "com.wenia.exchange.app", "com.westernunion.android.mtapp",
        "com.westernunion.moneytransferr3app.co", "com.xoom.android.app", "com.yappy", "com.yellowpepper.pichincha", "cr.fi.bncr.bnmovil.bncr",
        "dif.tech.plata", "gt.com.bi.bienlinea", "gt.com.bi.zigi", "mx.com.miapp", "mx.hsbc.hsbcmexico", "mx.klar.app", "net.bac.sbe.android",
        "net.veritran.becl.prod", "org.contactar.app", "org.microemu.android.model.common.vtuserapplicationbnrtmb", "pe.com.tarjetasperuanasprepago.tppapp",
        "pe.pichincha.bm", "py.com.familiar.app", "py.com.sudameris", "py.gov.bnf.app", "se.accumulate.me.core.androidclient.csb", "supergiros.app.com.co",
        "uy.brou", "uy.com.brou.token", "uy.com.oca.ocatarjetas"));
    // Apps que no son de dinero aunque su paquete se parezca
    private static final Set<String> LIBRES = new HashSet<>(Arrays.asList(
        "com.apphorizon.bloodbank", "com.bdenney.cryptogram", "com.cryptogram.word.brain.puzzle", "com.cryptogram.word.logic.puzzle",
        "com.hammertank.cryptogram.puzzle", "com.info.bloodbank", "com.jmsc.cryptogram", "com.razzlepuzzles.cryptograms", "com.sandhani.badhan.bloodbankbd",
        "in.playsimple.cryptogram", "in22labs.bloodbank", "nl.sanomamedia.android.nu", "qbase.blodbanken"));
    // El nombre que se ve bajo el icono o que dice la persona
    private static final Pattern NOMBRES = Pattern.compile(".*\\b(?:bancos?|banca|bancolombia|[a-z]*bank[a-z]*|wallet|billetera|nequi|daviplata|davivienda|bbva|colpatria|paypal"
        + "|mercado ?pago|rappi ?pay|google pay|gpay|samsung pay|binance|coinbase|metamask|crypto|criptomonedas?|bitcoin|trading|broker"
        + "|authenticator|1password|bitwarden|lastpass|dashlane|keepass[a-z0-9]*)\\b.*");
    private static final Set<String> NOMBRES_ENTEROS = new HashSet<>(Arrays.asList("nu", "itau", "uala", "movii", "tpaga", "powwi", "lulo",
        "caja social", "bancoomeva", "gnb sudameris", "serfinanza", "finandina", "moviired", "global66", "littio", "coink", "tyba", "addi", "rapicredit",
        "supergiros", "efecty", "wenia", "cotrafa", "coopcentral", "fincomercio", "skandia", "solventa", "yape", "plin", "wise", "western union",
        "moneygram", "remitly", "payoneer", "skrill", "tenpo", "machbank", "bancoestado", "banorte", "banamex", "citibanamex", "hsbc", "bancoppel",
        "inbursa", "spin by oxxo", "klar", "stori", "naranja x", "lemon cash", "bna", "personal pay", "picpay", "pagbank", "caixa tem", "bradesco",
        "tigo money", "yappy", "bac credomatic"));
    private static final Pattern NAVEGADOR = Pattern.compile("chrome|firefox|mozilla|browser|opera|brave|emmx|duckduckgo|quicksearchbox");
    private static final Pattern DIRECCION = Pattern.compile("^(?:https?://)?((?:[a-z0-9-]+\\.)+[a-z]{2,})(?:[/:?#]\\S*)?$");

    private static String normal(String s) { return s == null ? "" : Parecido.llano(s).trim(); }

    /** Solo para las pruebas (lo pone PruebaOrden, que no existe en la versión que se reparte): un paquete MÁS que se veta. Nunca quita ninguno. */
    static volatile String deMentira;

    /** ¿Este paquete de Android (o dominio) es de una app vetada? */
    static boolean paquete(String paquete) {
        String p = paquete == null ? "" : paquete.toLowerCase(java.util.Locale.ROOT).trim();
        if (p.isEmpty()) return false;
        if (p.equals(deMentira) || PAQUETES.contains(p)) return true;
        if (LIBRES.contains(p)) return false;
        if (TROZOS.matcher(p).find()) return true;
        for (String t : p.split("[._-]+")) if (TRAMOS.contains(t)) return true;
        return false;
    }

    /** ¿Este nombre de app («Nequi», «Banco de Bogotá») es de una app vetada? */
    static boolean nombre(String nombre) {
        String n = normal(nombre).replaceAll("\\s+", " ");
        if (nombre != null && nombre.trim().equalsIgnoreCase("dale!")) return true;      // con su signo; «dale» a secas es otra cosa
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
