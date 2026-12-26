package com.lurveta.nexa;

import java.io.ByteArrayOutputStream;
import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.MessageDigest;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.SecureRandom;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECFieldFp;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPublicKeySpec;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * 0.7, lámina 15-4: las mismas rutinas en varios celulares de la misma persona, sin que Lurveta pueda leerlas.
 *
 * La llave nace en un celular y nunca llega al servidor en claro. Para pasarla, los dos celulares acuerdan un secreto (ECDH, P-256) y
 * cada uno saca un número de seis cifras de lo que vio. El que ya las tiene lo muestra; en el nuevo la persona lo dice. Si alguien
 * se metió en medio, los números no son iguales. El primero se compromete con lo suyo antes de ver lo del otro: nadie puede buscar
 * unas llaves que den el mismo número. La llave solo sale cuando la persona toca «Pasarlas», después de oír que coinciden.
 *
 * Aquí: las cuentas, juntar lo de los dos y lo que se entiende. Java puro: pruebas/PasePrueba.java. Lo demás, en PaseNexa.
 */
final class Pase {
    private Pase() {}
    static final int MAX_CELULARES = 3, MAX_BLOQUE = 64 * 1024;
    private static final SecureRandom AZAR = new SecureRandom();

    // ── Llaves ──────────────────────────────────────────────────────────────────
    static byte[] azar(int n) { byte[] b = new byte[n]; AZAR.nextBytes(b); return b; }
    static KeyPair par() throws Exception { KeyPairGenerator g = KeyPairGenerator.getInstance("EC"); g.initialize(new ECGenParameterSpec("secp256r1"), AZAR); return g.generateKeyPair(); }
    /** La llave pública como la usa todo el mundo: 04, X y Y (65 bytes). */
    static byte[] publica(KeyPair k) { ECPoint w = ((ECPublicKey) k.getPublic()).getW(); byte[] b = new byte[65]; b[0] = 4; pon(w.getAffineX(), b, 1); pon(w.getAffineY(), b, 33); return b; }
    private static void pon(BigInteger n, byte[] b, int en) { byte[] x = n.toByteArray(); int de = Math.max(0, x.length - 32), l = x.length - de; System.arraycopy(x, de, b, en + 32 - l, l); }
    /** La del otro celular. Falla si no es un punto de la curva: con uno falso se podría adivinar lo de aquí. */
    static PublicKey deOtro(byte[] b) throws Exception {
        if (b == null || b.length != 65 || b[0] != 4) throw new IllegalArgumentException("llave rara");
        ECParameterSpec p = ((ECPublicKey) par().getPublic()).getParams(); BigInteger x = new BigInteger(1, Arrays.copyOfRange(b, 1, 33)), y = new BigInteger(1, Arrays.copyOfRange(b, 33, 65)), m = ((ECFieldFp) p.getCurve().getField()).getP();
        if (x.compareTo(m) >= 0 || y.compareTo(m) >= 0 || !y.multiply(y).mod(m).equals(x.pow(3).add(p.getCurve().getA().multiply(x)).add(p.getCurve().getB()).mod(m))) throw new IllegalArgumentException("llave fuera de la curva");
        return KeyFactory.getInstance("EC").generatePublic(new ECPublicKeySpec(new ECPoint(x, y), p));
    }
    private static byte[] resumen(String para, byte[]... xs) throws Exception { MessageDigest d = MessageDigest.getInstance("SHA-256"); d.update(para.getBytes(StandardCharsets.UTF_8)); for (byte[] x : xs) { d.update((byte) (x.length >> 8)); d.update((byte) x.length); d.update(x); } return d.digest(); }
    /** Lo que el primero manda antes de mostrar lo suyo. */
    static byte[] compromiso(byte[] pubA, byte[] azarA) throws Exception { return resumen("nexa-pase-compromiso-1", pubA, azarA); }
    static boolean iguales(byte[] a, byte[] b) { return a != null && b != null && MessageDigest.isEqual(a, b); }
    /** Seis cifras, las mismas en los dos solo si los dos vieron lo mismo. */
    static String numero(byte[] pubA, byte[] azarA, byte[] pubB, byte[] azarB) throws Exception { byte[] r = resumen("nexa-pase-numero-1", pubA, azarA, pubB, azarB); return String.format(java.util.Locale.ROOT, "%06d", new BigInteger(1, Arrays.copyOf(r, 16)).mod(BigInteger.valueOf(1000000)).intValue()); }
    /** El secreto de los dos, para mandar la llave una sola vez. */
    static byte[] secreto(PrivateKey mia, byte[] pubOtra, byte[] pubA, byte[] azarA, byte[] pubB, byte[] azarB) throws Exception {
        KeyAgreement k = KeyAgreement.getInstance("ECDH"); k.init(mia); k.doPhase(deOtro(pubOtra), true); byte[] z = k.generateSecret(); Mac m = Mac.getInstance("HmacSHA256");
        m.init(new SecretKeySpec(resumen("nexa-pase-sal-1", pubA, azarA, pubB, azarB), "HmacSHA256")); byte[] prk = m.doFinal(z); Arrays.fill(z, (byte) 0); m.init(new SecretKeySpec(prk, "HmacSHA256")); m.update("nexa-pase-llave-1".getBytes(StandardCharsets.UTF_8)); m.update((byte) 1); return m.doFinal();
    }
    static byte[] cerrar(byte[] llave, byte[] claro, String para) throws Exception { byte[] iv = azar(12); Cipher c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(llave, "AES"), new GCMParameterSpec(128, iv)); c.updateAAD(para.getBytes(StandardCharsets.UTF_8)); byte[] x = c.doFinal(claro); ByteArrayOutputStream b = new ByteArrayOutputStream(); b.write(iv); b.write(x); return b.toByteArray(); }
    static byte[] abrir(byte[] llave, byte[] todo, String para) throws Exception { if (todo == null || todo.length < 29) throw new IllegalArgumentException("corto"); Cipher c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(llave, "AES"), new GCMParameterSpec(128, todo, 0, 12)); c.updateAAD(para.getBytes(StandardCharsets.UTF_8)); return c.doFinal(todo, 12, todo.length - 12); }
    /** El número como lo dicen o lo escriben: «481 293», «cuatro ocho uno, dos nueve tres», «cuarenta y ocho doce noventa y tres». "" si no son seis cifras. */
    static String cifras(String dicho) {
        String l = Parecido.llano(dicho), s = l.replaceAll("[^0-9]", ""); if (!s.isEmpty() && l.replaceAll("\\b(?:es|el|numero|dice|son|y|ahi|alla|aqui|codigo|que)\\b|[0-9 ]", "").isEmpty()) return s.length() == 6 ? s : "";
        String[] u = { "cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince", "dieciseis", "diecisiete", "dieciocho", "diecinueve", "veinte" }, d = { "", "", "veinte", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa" };
        StringBuilder b = new StringBuilder(); String[] w = l.split(" "); for (int i = 0; i < w.length; i++) {
            String t = w[i]; if (t.matches("(?:es|el|numero|dice|son|ahi|alla|aqui|codigo|que|y)")) continue; if (t.matches("\\d+")) { b.append(t); continue; } if (t.equals("un")) t = "uno"; int n = Arrays.asList(u).indexOf(t), z = Arrays.asList(d).indexOf(t);
            if (t.startsWith("veinti") && Arrays.asList(u).indexOf(t.substring(6)) > 0) { b.append(20 + Arrays.asList(u).indexOf(t.substring(6))); continue; }
            if (z >= 3) { int v = z * 10; if (i + 2 < w.length && w[i + 1].equals("y") && Arrays.asList(u).indexOf(w[i + 2]) > 0 && Arrays.asList(u).indexOf(w[i + 2]) < 10) { v += Arrays.asList(u).indexOf(w[i + 2]); i += 2; } b.append(v); } else if (n >= 0) b.append(n); else return "";
        }
        return b.length() == 6 ? b.toString() : "";
    }

    // ── Lo que pasa y lo que se queda ───────────────────────────────────────────
    /** Una rutina en el bloque. `t`: cuándo cambió por última vez; `borrada`: para que no vuelva a aparecer desde el otro. */
    static final class R { String id = "", cuando = "", pasos = "[]", dicho = ""; boolean activa = true, pide, borrada; long t; }
    /** Pasa la rutina, no lo privado: si trae un teléfono, una dirección o una clave, se queda en su celular. */
    static boolean pasa(String cuando, String pasos, String dicho) {
        String x = " " + (cuando + " " + pasos + " " + dicho) + " "; if (x.matches("(?s).*\"(?:telefono|numero|pin|clave|lat|lon|direccion|punto)\"\\s*:\\s*\"?[^\",}]+.*")) return false;
        Matcher m = Pattern.compile("(?:\\+?\\d[\\s().-]?){7,}").matcher(x.replaceAll("hora:\\d{2}:\\d{2}", "")); return !m.find();
    }
    /** Lo de los dos en una sola lista: de cada una vale el último cambio, y no quedan dos para el mismo momento. */
    static List<R> junta(List<R> a, List<R> b) {
        Map<String, R> por = new LinkedHashMap<>(); for (List<R> l : Arrays.asList(a, b)) for (R r : l) { R y = por.get(r.id); if (y == null || r.t > y.t || r.t == y.t && r.borrada && !y.borrada) por.put(r.id, r); }
        Map<String, R> momento = new LinkedHashMap<>(); for (R r : por.values()) { if (r.borrada) continue; R y = momento.get(r.cuando); if (y == null) { momento.put(r.cuando, r); continue; } R gana = r.t > y.t ? r : y, pierde = gana == r ? y : r; pierde.borrada = true; pierde.t = gana.t; pierde.pasos = "[]"; pierde.dicho = ""; momento.put(r.cuando, gana); }
        return new ArrayList<>(por.values());
    }
    /** «casa» si la rutina arranca al llegar o al salir de un sitio. */
    static String sitio(R r) { return r.cuando.matches("(?:llega|sale):.+") ? r.cuando.substring(r.cuando.indexOf(':') + 1) : ""; }
    /** A quiénes nombra: para preguntar aquí quién es cada uno. */
    static Set<String> gente(R r) { Set<String> s = new LinkedHashSet<>(); for (Map<String, String> p : Rutinas.leer(r.pasos)) if (p.getOrDefault("tipo", "").matches("whatsapp|llamar|sms|mensajes|responder")) { String q = p.getOrDefault("contacto", p.getOrDefault("de", "")).trim(); if (!q.isEmpty()) s.add(q); } return s; }

    // ── Lo que se entiende ──────────────────────────────────────────────────────
    private static final String RUT = "(?:(?:todas )?(?:mis|las|estas) (?:rutinas|automaticas|cosas que haces sola|que haces sola)|lo que haces sol[ao])", CEL = "(?:(?:mi |el |al |a mi |a el |los |mis )*(?:otros?|nuevos?|segundo|demas) (?:celular|telefono|cel|movil|aparato|equipo|tablet)(?:es|s)?(?: nuevo)?|(?:mi |el |al |a mi )*(?:celular|telefono|cel|movil|tablet|equipo) (?:nuevo|del trabajo|de la oficina|de la casa|viejo))";
    private static String paso(String que, String... x) { String[] y = new String[x.length + 2]; y[0] = "que"; y[1] = que; System.arraycopy(x, 0, y, 2, x.length); return "[" + Ordenes.paso("pase", y) + "]"; }
    static String entender(String original) {
        String l = Parecido.llano(original).replaceAll("^(?:(?:nexa|oye|hey|ey|por favor|porfa|bueno|listo|ay|quiero|necesito|puedes|me puedes|podrias|quiero que|necesito que) )+", "").replaceAll(" (?:por favor|porfa|nexa|gracias)$", "");
        if (l.matches("(?:que )?(?:" + RUT + " )?(?:suenen|suene|arranquen|haz|haga(?:s|las)?|hazlas|corran|funcionen|prendelas|activalas|ponlas a sonar)(?: " + RUT + ")? (?:mejor |solo |ahora )?(?:aqui|aca|en este (?:celular|telefono|cel))") && l.matches(".*\\b(?:rutinas|sola|suenen|suene|hazlas|prendelas|activalas|arranquen)\\b.*")) return paso("aqui");
        if (l.matches("(?:que )?(?:" + RUT + " )?(?:suenen|suene|arranquen|corran|funcionen)(?: " + RUT + ")? (?:mejor |solo |ahora )?en " + CEL)) return paso("alla");
        if (l.matches("(?:pas[ae]|pasar|pasame|pases|manda|mandar|mandes|envia|enviar|copia|copiar|copies|lleva|llevar|sincroniza|sincronizar|comparte|compartir|pon|poner|ten|tener|usa|usar) " + RUT + " (?:a|al|en|con|para|tambien en|tambien al) " + CEL + "|(?:pasa|pasar|manda|copia|sincroniza) (?:a |al )?" + CEL + " " + RUT + "|(?:que )?" + RUT + " (?:esten|queden|sirvan|funcionen) (?:tambien )?en " + CEL + "|(?:sincroniza|sincronizar) " + RUT)) return paso("pasar");
        if (l.matches("(?:trae|traer|traeme|traigas|baja|bajar|bajame|recupera|recuperar|copia|copiar|recibe|recibir|jala|carga|cargar|pon|poner|busca) (?:aqui |aca )?" + RUT + "(?: (?:aqui|aca|a este (?:celular|telefono|cel)|en este (?:celular|telefono|cel)|de(?:l|sde)? (?:el )?" + CEL + "|que tengo en " + CEL + "))+|(?:trae|traer|traeme|recupera|recuperar) " + RUT + "|(?:trae|traer|traeme|baja|bajar|bajame|carga|cargar|copia|pon|recibe) (?:aqui|aca) " + RUT)) return paso("traer");
        Matcher m = Pattern.compile("(?:este (?:celular|telefono|cel) (?:es|se llama)|(?:ponle|llama|llamale|nombra) (?:a )?(?:este|a este) (?:celular|telefono|cel)|(?:ponle|dile) (?:nombre )?a este (?:celular|telefono|cel)) (?<n>(?:el |mi |de |del )?[a-z0-9ñ ]{3,30})").matcher(l);
        if (m.matches() && !m.group("n").matches("(?:muy |bien |mas |una? |un )?(?:lento|malo|bueno|viejo|nuevo|rapido|caro|barato|feo|bonito|chevere|mierda|basura|mio|robado|prestado|de .* que).*")) return paso("nombre", "nombre", nombre(m.group("n")));
        if (l.matches("(?:muestra(?:me)?|ver|a ver|en|cuales son|dime|que)(?: en)?(?: que| mis| los| cuales)* (?:celulares|telefonos|equipos|aparatos)(?: (?:tienen|estan|tengo|tienes|hay))?(?: (?:con|mis|las|estan|en))* ?" + "(?:rutinas|cosas que haces sola)?") && l.matches(".*\\brutinas\\b.*")) return paso("ver");
        if (l.matches("(?:deja de|no|ya no|para de)(?: me)? (?:pasar|pases|sincronizar|sincronices|compartir|compartas|copiar|copies) " + RUT + "(?: (?:a|al|en|con|entre) .{3,40})?|(?:borra|quita|elimina|saca) " + RUT + " (?:de lurveta|del servidor|de la nube|de internet|de(?:l)? " + CEL + ")")) return paso("soltar");
        return null;
    }
    static String nombre(String n) { String s = n.trim().replaceAll("^(?:el|mi) ", ""); if (s.matches("(?:de|del) .*")) s = "celular " + s; s = s.length() > 28 ? s.substring(0, 28).trim() : s; return s.substring(0, 1).toUpperCase() + s.substring(1); }
}
