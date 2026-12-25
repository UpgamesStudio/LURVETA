package com.lurveta.os;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import android.os.Binder;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;

import java.io.FileNotFoundException;
import java.io.OutputStream;

/** Le presta a Nexa los ojos de las gafas: content://com.lurveta.os.ojos/foto entrega un JPEG de lo que se ve ahora. Nunca toca el disco. */
public class FotoProvider extends ContentProvider {
    @Override public boolean onCreate() { return true; }
    private void entrar() { if (!PuenteService.permitido(getContext(), Binder.getCallingUid())) throw new SecurityException("Solo Nexa"); }
    /** «estado» → { camara: hay imagen ahora, vista: las gafas están abiertas, tapas }. */
    @Override public Bundle call(String m, String a, Bundle e) { entrar(); Bundle b = new Bundle(); VisorVista v = Visor.vista; b.putInt("version", 1); b.putBoolean("vista", v != null); b.putBoolean("camara", v != null && v.camaraViva()); b.putBoolean("tapas", Ajustes.conTapas(getContext())); b.putDouble("zoom", Visor.zoom()); return b; }
    @Override public ParcelFileDescriptor openFile(Uri u, String modo) throws FileNotFoundException {
        entrar(); if (!"/foto".equals(u.getPath()) || !"r".equals(modo)) throw new FileNotFoundException("No existe");
        byte[] j = Visor.foto(3000); if (j == null) throw new FileNotFoundException("La cámara de las gafas no da imagen");
        return openPipeHelper(u, "image/jpeg", null, j, (w, x, t, o, d) -> { try (OutputStream s = new ParcelFileDescriptor.AutoCloseOutputStream(w)) { s.write(d); } catch (java.io.IOException ignorada) { /* quien la pidió cerró antes */ } });
    }
    @Override public String getType(Uri u) { return "image/jpeg"; }
    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) { return null; }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
