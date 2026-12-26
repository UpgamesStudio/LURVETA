package com.lurveta.nexa;

// El candado de apps de banco, dinero y claves (Vetadas.java). Sin Android:
//   javac -d /tmp/ordenes …/Parecido.java …/Vetadas.java pruebas/VetadasPrueba.java && java -cp /tmp/ordenes com.lurveta.nexa.VetadasPrueba
public class VetadasPrueba {
    static int bien = 0, mal = 0;
    static void ok(String que, boolean v) { if (v) bien++; else { mal++; System.out.println("  ✗ " + que); } }

    /** Lo que hay entre comillas en la lista de ese nombre. */
    static java.util.Set<String> lista(String archivo, String nombre) {
        java.util.Set<String> out = new java.util.TreeSet<>();
        try {
            String t = new String(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get(archivo)), java.nio.charset.StandardCharsets.UTF_8);
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("\\b" + nombre + " = (.*?);", java.util.regex.Pattern.DOTALL).matcher(t);
            if (m.find()) { m = java.util.regex.Pattern.compile("[\"']([^\"']+)[\"']").matcher(m.group(1)); while (m.find()) out.add(m.group(1)); }
        } catch (Exception e) { System.out.println("  no se pudo leer " + archivo + ": " + e); }
        return out;
    }

    public static void main(String[] a) {
        // Paquetes de bancos, billeteras, cripto y gestores de claves de uso común en Colombia y fuera
        for (String p : new String[] { "com.nequi.MobileApp", "com.davivienda.daviplataapp", "com.todo1.mobile", "co.com.bancolombia.personas.superapp",
            "com.bbva.netcash", "com.mercadopago.wallet", "com.paypal.android.p2pmobile", "com.binance.dev", "io.metamask", "com.coinbase.android",
            "com.nu.production", "com.rappi.rappipay", "com.google.android.apps.walletnfcrel", "com.bitwarden.x", "com.agilebits.onepassword",
            "com.google.android.apps.authenticator2", "com.azure.authenticator", "com.lulobank.app", "co.movii.app", "com.itau.empresas", "com.bancodebogota.bancamovil" })
            ok("vetado " + p, Vetadas.paquete(p));
        // Apps de dinero por su paquete exacto, también con mayúsculas
        for (String p : new String[] { "com.bcs.retail", "com.avalsolucionesdigitalessa.dale_app_embedded", "com.movilred.subscriber", "com.co.app.unica.latam", "co.com.tuya.app",
            "com.ProteccionApp", "co.com.porvenir.appmobile", "com.bcp.innovacxion.yapeapp", "com.transferwise.android", "com.westernunion.android.mtapp", "com.payoneer.android",
            "org.microemu.android.model.common.VTUserApplicationBNRTMB", "br.com.bb.android", "net.bac.sbe.android" })
            ok("vetado exacto " + p, Vetadas.paquete(p) && Vetadas.paquete(p.toUpperCase(java.util.Locale.ROOT)));
        for (String p : new String[] { "com.bcs.retail.otra", "com.tuya.smart", "com.tuya.smartlife", "co.gov.metromedellin.appCivicanew", "com.razzlepuzzles.cryptograms",
            "in.playsimple.cryptogram", "com.apphorizon.bloodbank", "nl.sanomamedia.android.nu", "com.santander.turismo", "com.airbnb.android" })
            ok("libre exacto " + p, !Vetadas.paquete(p));
        // Apps de todos los días: no se vetan
        for (String p : new String[] { "com.whatsapp", "com.whatsapp.w4b", "com.zhiliaoapp.musically", "com.google.android.youtube", "com.spotify.music",
            "com.android.settings", "com.lurveta.nexa", "com.android.chrome", "com.instagram.android", "com.android.vending", "com.winlator",
            "com.google.android.apps.maps", "com.anthropic.claude", "com.oppo.launcher", "com.android.camera", "com.investigacion.app", "com.numero.app" })
            ok("libre " + p, !Vetadas.paquete(p));
        // Nombres bajo el icono o dichos por la persona
        for (String n : new String[] { "Nequi", "Daviplata", "Bancolombia", "Banco de Bogotá", "Mercado Pago", "PayPal", "Binance", "Nu", "Google Pay", "Wallet",
            "Billetera", "RappiPay", "Authenticator", "Bitwarden", "Nubank", "Lulo", "BBVA Colombia", "mi banco" })
            ok("nombre vetado " + n, Vetadas.nombre(n));
        for (String n : new String[] { "WhatsApp", "TikTok", "YouTube", "Nexa", "Cámara", "Ajustes", "Winlator", "Banda sonora", "Numeros", "Claude", "Spotify", "Play Store", "Bancada", "Nunca" })
            ok("nombre libre " + n, !Vetadas.nombre(n));
        for (String n : new String[] { "Caja Social", "dale!", "Dale!", "Yape", "Wise", "Blood Bank Wallet", "Banco de sangre y ahorro", "Bancoomeva", "Banco Caja Social", "Efecty", "SuperGiros", "Global66", "Western Union", "HSBC", "Tigo Money", "Naranja X" })
            ok("nombre vetado " + n, Vetadas.nombre(n));
        for (String n : new String[] { "dale", "Dale", "tuya", "es tuya", "abre mis notas, dale", "dale play", "sí, dale", "confiar", "protección", "porvenir", "contactar", "next", "inter", "lemon",
            "modo", "Blood Bank", "bold", "spin", "plata", "la caja social del barrio", "Tuya Smart", "Cívica", "caja" })
            ok("nombre libre " + n, !Vetadas.nombre(n));
        // La web de un banco en el navegador
        ok("navegador chrome", Vetadas.navegador("com.android.chrome"));
        ok("navegador no", !Vetadas.navegador("com.whatsapp"));
        for (String d : new String[] { "https://www.bancolombia.com/personas", "nequi.com.co", "https://sucursalvirtual.davivienda.com/login", "www.paypal.com/co/home", "binance.com", "nu.com.co" })
            ok("web vetada " + d, Vetadas.direccion(d));
        for (String d : new String[] { "https://lurveta.com", "youtube.com/watch?v=1", "es.wikipedia.org/wiki/Banco", "busca el banco de la esquina", "google.com/search?q=bancolombia", "", null })
            ok("web libre " + d, !Vetadas.direccion(d));
        // Las webs de la lista: ese dominio y sus subdominios
        for (String d : new String[] { "westernunion.com", "https://www.westernunion.com/co/es/home.html", "yape.com.pe", "wise.com/co", "HTTPS://WISE.COM", "www.bancocajasocial.com", "dale.com.co",
            "bancoomeva.com.co", "www.tuya.com.co/tarjetas", "co.addi.com", "mapapap.efecty.com.co/personas", "supergiros.com.co", "www.global66.com/co", "banco.itau.co", "www.avvillas.com.co:443/x",
            "bold.co", "pichincha.com?x=1" })
            ok("web de la lista " + d, Vetadas.direccion(d));
        for (String d : new String[] { "yapear.com", "yapear.com.pe", "tuyaescuela.com", "tuya.com", "smart.tuya.com", "dale.com", "otherwise.com", "likewise.com", "mibold.co", "bold.com", "proteccioncivil.gov.co",
            "yape.com.pe.ejemplo.com", "wise.com.ejemplo.co", "westernunion.ejemplo.com", "dale.com.co.ejemplo.net", "ejemplo.com/wise.com", "com.co", "com", "gov.co", "wikipedia.org", "exito.com",
            "mercadolibre.com.co", "tigo.com.co", "interrapidisimo.com", "wise words", "yape" })
            ok("web libre " + d, !Vetadas.direccion(d));
        for (String d : lista("apps/nexa-android/android/app/src/main/java/com/lurveta/nexa/Vetadas.java", "DOMINIOS")) {
            ok("web y subdominio " + d, Vetadas.direccion(d) && Vetadas.direccion("https://www." + d + "/inicio"));
            ok("pegado a otra palabra " + d, !Vetadas.sitio("x" + d) && !Vetadas.sitio(d + ".ejemplo.com") && !Vetadas.sitio(d.substring(d.indexOf('.') + 1)));
        }
        // Las tres copias (la app, el inicio de Lurveta OS y el servidor) llevan las mismas listas. Se corre desde la raíz del repositorio
        String[] copias = { "apps/nexa-android/android/app/src/main/java/com/lurveta/nexa/Vetadas.java", "apps/lurveta-os-inicio/src/main/java/com/lurveta/os/Vetadas.java", "modulos/nexus/vetadas.js" };
        for (String l : new String[] { "PAQUETES", "LIBRES", "TRAMOS", "NOMBRES_ENTEROS", "DOMINIOS" }) {
            java.util.Set<String> una = lista(copias[0], l);
            ok("la lista " + l + " no está vacía", una.size() > 5);
            for (int i = 1; i < copias.length; i++) if (i != 1 || !l.matches("NOMBRES_ENTEROS|DOMINIOS")) ok("la misma lista " + l + " en " + copias[i], una.equals(lista(copias[i], l)));
        }
        for (String p : lista(copias[0], "PAQUETES")) ok("vetado " + p, Vetadas.paquete(p));
        for (String p : lista(copias[0], "LIBRES")) ok("libre " + p, !Vetadas.paquete(p));
        ok("el aviso dice por qué", Vetadas.AVISO.contains("seguridad"));
        System.out.println("Vetadas: " + bien + " bien, " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
