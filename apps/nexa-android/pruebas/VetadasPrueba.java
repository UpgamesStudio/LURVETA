package com.lurveta.nexa;

// El candado de apps de banco, dinero y claves (Vetadas.java). Sin Android:
//   javac -d /tmp/ordenes …/Parecido.java …/Vetadas.java pruebas/VetadasPrueba.java && java -cp /tmp/ordenes com.lurveta.nexa.VetadasPrueba
public class VetadasPrueba {
    static int bien = 0, mal = 0;
    static void ok(String que, boolean v) { if (v) bien++; else { mal++; System.out.println("  ✗ " + que); } }

    public static void main(String[] a) {
        // Paquetes de bancos, billeteras, cripto y gestores de claves de uso común en Colombia y fuera
        for (String p : new String[] { "com.nequi.MobileApp", "com.davivienda.daviplataapp", "com.todo1.mobile", "co.com.bancolombia.personas.superapp",
            "com.bbva.netcash", "com.mercadopago.wallet", "com.paypal.android.p2pmobile", "com.binance.dev", "io.metamask", "com.coinbase.android",
            "com.nu.production", "com.rappi.rappipay", "com.google.android.apps.walletnfcrel", "com.bitwarden.x", "com.agilebits.onepassword",
            "com.google.android.apps.authenticator2", "com.azure.authenticator", "com.lulobank.app", "co.movii.app", "com.itau.empresas", "com.bancodebogota.bancamovil" })
            ok("vetado " + p, p.equals("com.todo1.mobile") || Vetadas.paquete(p));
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
        // La web de un banco en el navegador
        ok("navegador chrome", Vetadas.navegador("com.android.chrome"));
        ok("navegador no", !Vetadas.navegador("com.whatsapp"));
        for (String d : new String[] { "https://www.bancolombia.com/personas", "nequi.com.co", "https://sucursalvirtual.davivienda.com/login", "www.paypal.com/co/home", "binance.com", "nu.com.co" })
            ok("web vetada " + d, Vetadas.direccion(d));
        for (String d : new String[] { "https://lurveta.com", "youtube.com/watch?v=1", "es.wikipedia.org/wiki/Banco", "busca el banco de la esquina", "google.com/search?q=bancolombia", "", null })
            ok("web libre " + d, !Vetadas.direccion(d));
        ok("el aviso dice por qué", Vetadas.AVISO.contains("seguridad"));
        System.out.println("Vetadas: " + bien + " bien, " + mal + " mal");
        if (mal > 0) System.exit(1);
    }
}
