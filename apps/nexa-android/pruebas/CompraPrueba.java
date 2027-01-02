package com.lurveta.nexa;

/** Comprar un plan dentro de Nexa: qué direcciones se abren, qué enlace de vuelta se acepta, cuándo se tapa la pantalla y cómo se piden los planes. */
public class CompraPrueba {
    static int bien, mal;
    static void es(String que, Object v, Object espero) { if (String.valueOf(v).equals(String.valueOf(espero))) bien++; else { mal++; System.out.println("  ✗ " + que + ": " + v + " (esperaba " + espero + ")"); } }
    public static void main(String[] a) {
        for (String u : new String[] { "https://www.mercadopago.com.co/checkout/v1/redirect?pref_id=1", "https://sandbox.mercadopago.com.co/x", "https://mercadopago.com/x", "https://www.paypal.com/checkoutnow?token=1", "https://www.sandbox.paypal.com/checkoutnow?token=1" }) es(u, Compra.ventana(u), true);
        for (String u : new String[] { null, "", "http://www.paypal.com/x", "https://paypal.com.estafa.co/x", "https://notpaypal.com/x", "https://www.paypal.com@estafa.co/x", "https://paypal.com:8443/x", "javascript:alert(1)", "intent://x#Intent;end", "https://lurveta.com/x", "file:///sdcard/x", "https://mercadopago.com.co.x.com/", "https://" }) es(String.valueOf(u), Compra.ventana(u), false);
        String id = "65f0a1b2c3d4e5f6a7b8c9d0";
        es("vuelta", Compra.vuelta("lurvetanexa://compra/" + id), id); es("vuelta sin pagar", Compra.vuelta("lurvetanexa://compra/" + id + "?no=1"), id); es("dijo no", Compra.dijoQueNo("lurvetanexa://compra/" + id + "?no=1"), true); es("no dijo no", Compra.dijoQueNo("lurvetanexa://compra/" + id), false);
        for (String u : new String[] { null, "", "lurvetanexa://compra/", "lurvetanexa://compra/123", "lurvetanexa://otra/" + id, "lurvetanexa://compra/" + id + "?pagado=1", "https://compra/" + id, "lurvetanexa://compra/" + id + "');alert(1)//" }) es("vuelta " + u, Compra.vuelta(u), "");
        long t = 1_000_000_000L;
        es("tapa el navegador del pago", Compra.tapa("com.android.chrome", t, "com.android.chrome", t + 5000), true); es("tapa cualquier navegador", Compra.tapa("org.mozilla.firefox", t, "com.android.chrome", t + 5000), true);
        es("sin ventana no tapa", Compra.tapa("com.android.chrome", 0, "", t), false); es("no tapa WhatsApp", Compra.tapa("com.whatsapp", t, "com.android.chrome", t + 5000), false); es("a la hora ya no", Compra.tapa("com.android.chrome", t, "com.android.chrome", t + Compra.VIVE_MS + 1), false);
        es("sin paquete", Compra.tapa("", t, "", t + 1), false);
        long suma = 0; int n = 0; while (Compra.espera(n) > 0) suma += Compra.espera(n++); es("pregunta más de tres días", suma > 48 * 3600_000L, true); es("y se cansa", Compra.espera(99), -1); es("espera negativa", Compra.espera(-1), -1);
        es("aviso", Compra.aviso("aprobada", "Premium 30 días")[0], "Ya tienes Premium"); es("aviso avanzado", Compra.aviso("aprobada", "Avanzado 1 año")[0], "Ya tienes Avanzado"); es("aviso no", Compra.aviso("rechazada", "x")[0], "El pago no pasó"); es("sin novedad", Compra.aviso("pendiente", "x")[0], ""); es("sin respuesta", Compra.aviso("", "")[0], "");
        String[][] dichos = {
            { "mio", "cuál es mi plan", "qué plan tengo", "nexa, ¿qué plan tengo?", "cuándo se me vence el plan", "hasta cuándo tengo premium", "cuántos días me quedan de premium", "cuánto me queda del plan", "muéstrame mi plan", "ya soy premium", "tengo premium", "oye nexa cuando vence mi plan", "qué día se me acaba el premium", "renovar mi plan", "quiero renovar el plan", "cómo va mi plan", "cuántos días faltan para que se acabe mi plan" },
            { "planes", "qué planes hay", "qué planes tienes", "cuáles son los planes", "muéstrame los planes", "enséñame los planes", "cuánto cuestan los planes", "cuánto cobras", "cuánto cuesta nexa", "planes", "ver planes", "cómo me suscribo", "a cómo están los planes", "compara los planes", "nexa, ¿cuánto vales?", "quiero ver los planes de nexa", "cómo son los planes" },
            { "premium", "qué trae premium", "qué incluye el premium", "quiero premium", "ver premium", "quiero ser premium", "cuánto cuesta premium", "cuánto vale el plan premium", "comprar premium", "actívame el premium", "hazme premium", "para qué sirve premium", "qué es premium", "parce, cuánto sale el premium", "dame premium por favor", "pásame a premium", "me interesa el premium", "renueva el premium", "qué beneficios tiene premium", "premium" },
            { "avanzado", "qué trae el avanzado", "quiero el plan avanzado", "cuánto cuesta avanzado", "ver avanzado", "qué incluye el plan avanzado", "súbeme a avanzado", "quiero pasar a avanzado", "qué tiene avanzado", "comprar el avanzado" },
            { "", "qué planes tienes para hoy", "qué planes hay para el fin de semana", "tengo un plan con Laura", "escríbele a Nati que el plan es a las 8", "cuál es el plan de hoy", "qué plan tan bueno", "abre spotify premium", "pon la canción premium", "busca planes de datos de claro", "cancela mis planes de mañana", "cuánto cuesta el iphone", "cuánto vale el dólar", "cuánto me queda de batería", "cuánto queda de datos", "quiero comprar un celular", "modo avanzado de la cámara", "recuérdame renovar la cédula", "mi plan es ir al gym", "qué trae el combo", "ayuda" },
        };
        for (String[] g : dichos) for (int i = 1; i < g.length; i++) es("pide(" + g[i] + ")", Compra.pide(g[i]), g[0]);
        es("la orden", Ordenes.entender("quiero premium"), "[{\"tipo\":\"planes\",\"cual\":\"premium\"}]");
        System.out.println("CompraPrueba: " + bien + " bien, " + mal + " mal"); if (mal > 0) System.exit(1);
    }
}
