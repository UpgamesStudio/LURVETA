package com.lurveta.os;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;

import java.io.FileNotFoundException;
import java.io.OutputStream;

/** La foto de «¿qué tengo al frente?». Existe solo desde que la persona lo pide y por 30 segundos, en memoria; se entrega una vez. */
public class OjoProvider extends ContentProvider {
    private static byte[] foto; private static long hasta;
    static synchronized void pon(byte[] j) { foto = j; hasta = android.os.SystemClock.elapsedRealtime() + 30_000; }
    private static synchronized byte[] saca() { byte[] j = android.os.SystemClock.elapsedRealtime() < hasta ? foto : null; foto = null; return j; }
    @Override public boolean onCreate() { return true; }
    @Override public ParcelFileDescriptor openFile(Uri u, String modo) throws FileNotFoundException {
        if (!"/foto".equals(u.getPath()) || !"r".equals(modo)) throw new FileNotFoundException("No existe"); byte[] j = saca(); if (j == null) throw new FileNotFoundException("Nadie la ha pedido");
        return openPipeHelper(u, "image/jpeg", null, j, (w, x, t, o, d) -> { try (OutputStream s = new ParcelFileDescriptor.AutoCloseOutputStream(w)) { s.write(d); } catch (java.io.IOException ignorada) { /* quien la pidió cerró antes */ } });
    }
    @Override public String getType(Uri u) { return "image/jpeg"; }
    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) { return null; }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
