package com.lurveta.muestra;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.widget.Button;

/** Hace de los ajustes de Nexa: desde aquí se prueba el inicio sin ponerlo. */
public class NexaActivity extends Activity {
    @Override protected void onCreate(Bundle b) { super.onCreate(b); Button x = new Button(this); x.setText("Probar Lurveta OS"); x.setOnClickListener(v -> startActivity(new Intent().setClassName(this, "com.lurveta.os.InicioActivity").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))); setContentView(x); }
}
