package com.lurveta.nexa;

import android.app.Activity;
import android.content.ContentValues;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;

// Una cámara de mentira para las pruebas (solo en la versión de prueba): un botón «Tomar foto» abajo, como los de verdad,
// y otro para cambiar de cámara. Al disparar guarda una imagen diminuta en la galería del teléfono, que es lo que Nexa
// comprueba antes de decir «listo». Con «muda» no guarda nada: el botón responde pero la foto no queda.
public class CamaraFalsa extends Activity {
    private boolean muda, frente;
    private ImageView giro;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        muda = getIntent().getBooleanExtra("muda", false);
        FrameLayout raiz = new FrameLayout(this);
        raiz.setBackgroundColor(Color.BLACK);
        LinearLayout abajo = new LinearLayout(this);
        abajo.setGravity(Gravity.CENTER);
        ImageView galeria = boton("Galería", 0xFF444444);
        ImageView disparo = boton("Tomar foto", Color.WHITE);
        giro = boton("Cambiar a cámara frontal", 0xFF888888);
        disparo.setOnClickListener(v -> tomar());
        giro.setOnClickListener(v -> { frente = !frente; giro.setContentDescription(frente ? "Cambiar a cámara trasera" : "Cambiar a cámara frontal"); Log.i("ManosNexa", "prueba: CAMARA FALSA ahora usa la de " + (frente ? "adelante" : "atrás")); });
        int d = (int) (72 * getResources().getDisplayMetrics().density);
        for (View v : new View[] { galeria, disparo, giro }) { LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(d, d); p.setMargins(d / 3, 0, d / 3, 0); abajo.addView(v, p); }
        FrameLayout.LayoutParams p = new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, d * 2, Gravity.BOTTOM);
        raiz.addView(abajo, p);
        setContentView(raiz);
        Log.i("ManosNexa", "prueba: CAMARA FALSA abierta" + (muda ? " (no guarda)" : ""));
    }

    private ImageView boton(String nombre, int color) {
        ImageView v = new ImageView(this);
        v.setContentDescription(nombre);
        v.setBackgroundColor(color);
        v.setClickable(true);
        return v;
    }

    private void tomar() {
        if (muda) { Log.i("ManosNexa", "prueba: CAMARA FALSA disparó y no guardó nada"); return; }
        try {
            ContentValues c = new ContentValues();
            c.put(MediaStore.Images.Media.DISPLAY_NAME, "nexa-prueba-" + System.currentTimeMillis() + ".jpg");
            c.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
            Uri u = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, c);
            Bitmap bm = Bitmap.createBitmap(8, 8, Bitmap.Config.ARGB_8888);
            try (java.io.OutputStream o = getContentResolver().openOutputStream(u)) { bm.compress(Bitmap.CompressFormat.JPEG, 80, o); }
            Log.i("ManosNexa", "prueba: CAMARA FALSA tomó la foto con la de " + (frente ? "adelante" : "atrás"));
        } catch (Exception e) { Log.i("ManosNexa", "prueba: CAMARA FALSA no pudo guardar: " + e.getClass().getSimpleName()); }
    }

    // Igual que la mensajería de mentira: mientras está delante, Nexa puede leer esta pantalla aunque sea de su propio paquete
    @Override protected void onResume() { super.onResume(); ManosNexa.pruebaWa = true; }
    @Override protected void onPause() { ManosNexa.pruebaWa = false; super.onPause(); }
}
