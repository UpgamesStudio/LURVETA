package com.lurveta.nexa;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/**
 * Presta a otra app un documento que hizo Nexa (láminas 19 y 20), solo para leerlo y solo el que la persona abrió o envió: no está
 * exportado y cada dirección se entrega con su permiso. Nunca sale de la carpeta de las creaciones.
 */
public class CreacionArchivo extends ContentProvider {
    static Uri uri(Context c, File f, String nombre) { return new Uri.Builder().scheme("content").authority(c.getPackageName() + ".creaciones").appendPath(f.getName()).appendPath(nombre).build(); }

    private File de(Uri u) throws FileNotFoundException {
        String n = u.getPathSegments().size() == 2 ? u.getPathSegments().get(0) : ""; if (!n.matches("[a-zA-Z0-9]{1,64}(?:-modelo)?\\.(?:docx|xlsx|pptx|pdf|html|stl|glb|png)")) throw new FileNotFoundException("No está");
        File f = new File(new File(getContext().getFilesDir(), "creaciones"), n); if (!f.isFile()) throw new FileNotFoundException("No está"); return f;
    }
    @Override public boolean onCreate() { return true; }
    @Override public ParcelFileDescriptor openFile(Uri u, String modo) throws FileNotFoundException { if (!"r".equals(modo)) throw new FileNotFoundException("Solo lectura"); return ParcelFileDescriptor.open(de(u), ParcelFileDescriptor.MODE_READ_ONLY); }
    @Override public String getType(Uri u) { String n = u.getPathSegments().isEmpty() ? "" : u.getPathSegments().get(0); return CreacionesNexa.mime(n); }
    @Override public Cursor query(Uri u, String[] cols, String s, String[] a, String o) {
        try {
            File f = de(u); String[] k = cols == null ? new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE } : cols; MatrixCursor m = new MatrixCursor(k, 1); Object[] v = new Object[k.length];
            for (int i = 0; i < k.length; i++) v[i] = OpenableColumns.DISPLAY_NAME.equals(k[i]) ? u.getLastPathSegment() : OpenableColumns.SIZE.equals(k[i]) ? (Object) f.length() : null; m.addRow(v); return m;
        } catch (FileNotFoundException e) { return null; }
    }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
