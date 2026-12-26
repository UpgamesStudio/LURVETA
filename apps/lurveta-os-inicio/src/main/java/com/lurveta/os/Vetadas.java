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
    // Apps de dinero por su paquete exacto
    private static final Set<String> PAQUETES = new HashSet<>(Arrays.asList(
        "ai.powerup.stori", "air.prex", "air.prexargentina", "app.bpc.mobile", "app.confiar.com.co", "ar.com.bcopatagonia.android", "ar.com.bna.digital",
        "ar.com.personalpay", "ar.com.redlink.custom", "ar.macro", "banecuador.fin.ec", "bcr.movil", "bnb.com.bo.bnbmovil", "bo.tigo.mfsapp",
        "br.com.bb.android", "br.com.bradesco.next", "br.com.intermedium", "br.com.neon", "br.com.uol.ps.myaccount", "br.gov.caixa.superapp",
        "br.gov.caixa.tem", "cl.android", "cl.bci.app.personas", "cl.bci.pass", "cl.bci.sismo.mach", "cl.coopeuchdale", "cl.santander.smartphone", "co.bold",
        "co.com.ath.bbog.icbs", "co.com.ath.bocc.qa.icbs", "co.com.bmm", "co.com.bmm.corp", "co.com.jfk.app", "co.com.jfk.token",
        "co.com.porvenir.appmobile", "co.com.supergiros.movil", "co.com.tuya.app", "co.littio.app", "co.rapicredit", "com.addimobile", "com.airtm.android",
        "com.appdeuna.business", "com.applemoncash", "com.appmovil.app", "com.areamovil.cfa", "com.artech.infocorp_bhd.bhd", "com.astropaycard.android",
        "com.avalsolucionesdigitalessa.dale_app_embedded", "com.banesco.banescomovilpa.tcmbpa.android", "com.banregio.hey", "com.bcp.innovacxion.yapeapp",
        "com.bcs.retail", "com.bdvapp.empresas", "com.belo.android", "com.bgeneral", "com.bitso.alpha", "com.bradesco", "com.bybit.app",
        "com.citibanamex.banamexmobile", "com.cloudsourceit.banregio", "com.co.app.pj.latam", "com.co.app.unica.latam", "com.coink.app",
        "com.cotrafa.sirius.svp", "com.crezcamos.users", "com.dolarapp", "com.finandina.softotp", "com.global66.cards", "com.gnbsudmov",
        "com.grupoavalav.icbs", "com.ibm.fna.movil", "com.icbc.mobile.abroadarg", "com.inbursa.client", "com.ionicframework.myapp686494",
        "com.ionicframework.tabs842240", "com.jepmovil", "com.juvo.tigomoney", "com.krealo.tenpo", "com.kubo.efecty", "com.kueski.os", "com.mgi.moneygram",
        "com.moneybookers.skrillpayments", "com.mooveit.bcpb", "com.movilred.merchant", "com.movilred.subscriber", "com.oldmutual.mobileapp",
        "com.pacifico.movilmatico", "com.pagopopmobile", "com.payoneer.android", "com.pdp.bim", "com.picpay", "com.playdigital.modo",
        "com.popular.app.android", "com.proteccionapp", "com.qik.android.app", "com.remitly.androidapp", "com.santander.app", "com.solventa.app",
        "com.supervielle", "com.taptapsend", "com.tarjetanaranja.ncuenta", "com.todo1.mobile", "com.tpago.movil", "com.transferwise.android",
        "com.triico.app", "com.tyba.app", "com.uobapp.bdbcorporate", "com.visionamos.app", "com.visionamos.redcoopcentral.release", "com.wenia.exchange.app",
        "com.westernunion.android.mtapp", "com.westernunion.moneytransferr3app.co", "com.xoom.android.app", "com.yappy", "com.yellowpepper.pichincha",
        "com.zellepay.zelle", "cr.fi.bncr.bnmovil.bncr", "dif.tech.plata", "ec.com.peigo", "gt.com.bi.bienlinea", "gt.com.bi.zigi", "mx.com.miapp",
        "mx.hsbc.hsbcmexico", "mx.klar.app", "net.bac.sbe.android", "net.veritran.becl.prod", "org.contactar.app",
        "org.microemu.android.model.common.vtuserapplicationbnrtmb", "pe.com.tarjetasperuanasprepago.tppapp", "pe.izipay.apps.izipay", "pe.pichincha.bm",
        "py.com.familiar.app", "py.com.sudameris", "py.gov.bnf.app", "se.accumulate.me.core.androidclient.csb", "supergiros.app.com.co", "uy.brou",
        "uy.com.brou.token", "uy.com.oca.ocatarjetas"));
    // Apps que no son de dinero aunque su paquete se parezca
    private static final Set<String> LIBRES = new HashSet<>(Arrays.asList(
        "com.apphorizon.bloodbank", "com.bdenney.cryptogram", "com.cryptogram.word.brain.puzzle", "com.cryptogram.word.logic.puzzle",
        "com.hammertank.cryptogram.puzzle", "com.info.bloodbank", "com.jmsc.cryptogram", "com.razzlepuzzles.cryptograms", "com.sandhani.badhan.bloodbankbd",
        "in.playsimple.cryptogram", "in22labs.bloodbank", "nl.sanomamedia.android.nu", "qbase.blodbanken"));

    static boolean paquete(String p) {
        if (p == null) return false;
        String n = Normalizer.normalize(p.toLowerCase(java.util.Locale.ROOT), Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        n = n.trim();
        if (PAQUETES.contains(n)) return true;
        if (LIBRES.contains(n)) return false;
        if (TROZOS.matcher(n).find()) return true;
        for (String t : n.split("[._-]+")) if (TRAMOS.contains(t)) return true;
        return false;
    }
}
