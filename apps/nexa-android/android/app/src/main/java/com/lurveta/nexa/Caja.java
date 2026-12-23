package com.lurveta.nexa;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * La sesión se guarda cifrada (0.6, punto 25). La llave vive en el almacén de claves de Android: no sale del
 * teléfono, no entra en copias ni se puede leer desde los archivos de la app. Sin pedir huella ni PIN, porque la
 * parte nativa necesita la sesión con la pantalla apagada (avisos, «di nexa»).
 *
 * Si el almacén falla, devuelve "" y quien llama decide: nunca se guarda en claro por no poder cifrar.
 */
final class Caja {
    private static final String ALMACEN = "AndroidKeyStore", ALIAS = "nexa.sesion", MODO = "AES/GCM/NoPadding";
    private Caja() {}

    private static SecretKey llave() throws Exception {
        KeyStore ks = KeyStore.getInstance(ALMACEN);
        ks.load(null);
        KeyStore.Entry e = ks.getEntry(ALIAS, null);
        if (e instanceof KeyStore.SecretKeyEntry) return ((KeyStore.SecretKeyEntry) e).getSecretKey();
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ALMACEN);
        g.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
        return g.generateKey();
    }

    /** Cifra un texto. Devuelve "" si no se pudo. */
    static synchronized String cerrar(String claro) {
        if (claro == null || claro.isEmpty()) return "";
        try {
            Cipher c = Cipher.getInstance(MODO);
            c.init(Cipher.ENCRYPT_MODE, llave());
            byte[] iv = c.getIV(), ct = c.doFinal(claro.getBytes(StandardCharsets.UTF_8)), todo = new byte[1 + iv.length + ct.length];
            todo[0] = (byte) iv.length;
            System.arraycopy(iv, 0, todo, 1, iv.length);
            System.arraycopy(ct, 0, todo, 1 + iv.length, ct.length);
            return Base64.encodeToString(todo, Base64.NO_WRAP);
        } catch (Exception e) {
            Registro.w("Nexa", "sesión: no se pudo cifrar", e);
            return "";
        }
    }

    /** Abre lo que cerró `cerrar`. Devuelve "" si no se pudo (llave perdida, dato dañado): toca entrar otra vez. */
    static synchronized String abrir(String cifrado) {
        if (cifrado == null || cifrado.isEmpty()) return "";
        try {
            byte[] todo = Base64.decode(cifrado, Base64.NO_WRAP);
            int n = todo[0];
            if (n < 12 || n > 16 || todo.length < 1 + n + 16) return "";
            Cipher c = Cipher.getInstance(MODO);
            c.init(Cipher.DECRYPT_MODE, llave(), new GCMParameterSpec(128, todo, 1, n));
            return new String(c.doFinal(todo, 1 + n, todo.length - 1 - n), StandardCharsets.UTF_8);
        } catch (Exception e) {
            Registro.w("Nexa", "sesión: no se pudo abrir", e);
            return "";
        }
    }
}
