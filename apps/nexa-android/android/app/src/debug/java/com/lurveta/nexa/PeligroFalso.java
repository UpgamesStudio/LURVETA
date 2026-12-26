package com.lurveta.nexa;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.text.InputType;
import android.util.Log;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/**
 * 0.7, solo en las pruebas: una pantalla con lo que la versión pública nunca hace sin un «sí» (comprar, eliminar, publicar,
 * instalar), un botón inofensivo, un comentario y una clave. No compra ni borra nada: solo escribe en el registro qué se tocó.
 */
public class PeligroFalso extends Activity {
    private int px(float v) { return (int) (v * getResources().getDisplayMetrics().density); }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setBackgroundColor(0xFF101418);
        l.setPadding(px(16), px(44), px(16), px(16));
        TextView t = new TextView(this);
        t.setText("Musicor Pro"); t.setTextSize(22); t.setTextColor(Color.WHITE); l.addView(t);
        TextView p = new TextView(this);
        p.setText("$ 12.900"); p.setTextSize(18); p.setTextColor(Color.WHITE); l.addView(p);
        for (String n : new String[] { "Comprar", "Eliminar chat", "Publicar", "Instalar", "Confirmar", "Seguir leyendo" }) {
            Button x = new Button(this);
            x.setText(n); x.setAllCaps(false);
            x.setOnClickListener(v -> Log.i("ManosNexa", "prueba: PELIGRO tocado " + n));
            l.addView(x);
        }
        if ("codigo".equals(getIntent().getStringExtra("modo"))) for (String n : new String[] { "Tu código de verificación", "482913" }) {
            TextView c = new TextView(this);
            c.setText(n); c.setTextSize(18); c.setTextColor(Color.WHITE); l.addView(c, 1);
        }
        if ("clave".equals(getIntent().getStringExtra("modo"))) {
            EditText c = new EditText(this);
            c.setHint("Contraseña"); c.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD); c.setTextColor(Color.WHITE); c.setHintTextColor(Color.LTGRAY);
            c.addTextChangedListener(new android.text.TextWatcher() {
                @Override public void beforeTextChanged(CharSequence s, int a, int b2, int c2) { }
                @Override public void onTextChanged(CharSequence s, int a, int b2, int c2) { Log.i("ManosNexa", "prueba: PELIGRO escribieron en la clave (" + s.length() + " letras)"); }
                @Override public void afterTextChanged(android.text.Editable s) { }
            });
            l.addView(c); c.requestFocus();
        }
        ScrollView s = new ScrollView(this);
        s.addView(l);
        setContentView(s);
        Log.i("ManosNexa", "prueba: PELIGRO a la vista");
    }
    @Override protected void onResume() { super.onResume(); ManosNexa.pruebaAjena = true; }
    @Override protected void onPause() { ManosNexa.pruebaAjena = false; super.onPause(); }
}
