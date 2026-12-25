package com.lurveta.os;

import android.app.Activity;
import android.os.Bundle;
import android.widget.LinearLayout;
import android.widget.SeekBar;
import android.widget.TextView;

import java.util.Locale;

/** Las medidas de cada quien. Con la vista abierta en las gafas, cada cambio se ve al momento. */
public class AjustarActivity extends Activity {
    @Override protected void onCreate(Bundle b) { super.onCreate(b); armar(); }
    private void armar() {
        LinearLayout l = Piel.columna(this); l.addView(Piel.titulo(this, "Ajustar la vista")); TextView s = Piel.texto(this, "Con las gafas abiertas, mueve cada barra hasta que veas una sola imagen, derecha y cómoda. Si algo marea, vuelve a las medidas normales.", 15, Piel.TENUE); s.setPadding(0, Piel.dp(this, 6), 0, Piel.dp(this, 14)); l.addView(s);
        for (Object[] m : Ajustes.MEDIDAS) barra(l, m);
        l.addView(Piel.boton(this, "Volver a las medidas normales", "", false, v -> { Ajustes.medidasNormales(this); Visor.recargar(); armar(); }));
    }
    private void barra(LinearLayout l, Object[] m) {
        final String k = (String) m[0], nombre = (String) m[1], uni = (String) m[5]; final double min = (double) m[2], max = (double) m[3], paso = max - min > 500 ? 50 : max - min > 40 ? 1 : .5; final int n = (int) Math.round((max - min) / paso);
        TextView t = Piel.texto(this, "", 16, Piel.LETRA); t.setPadding(0, Piel.dp(this, 14), 0, Piel.dp(this, 4)); l.addView(t); SeekBar s = new SeekBar(this); s.setMax(n); s.setMinimumHeight(Piel.dp(this, 48)); s.setPadding(Piel.dp(this, 16), Piel.dp(this, 14), Piel.dp(this, 16), Piel.dp(this, 14)); s.setProgressTintList(android.content.res.ColorStateList.valueOf(Piel.ACENTO)); s.setThumbTintList(android.content.res.ColorStateList.valueOf(Piel.LETRA));
        final java.util.function.DoubleConsumer pon = v -> { String x = (v == Math.rint(v) ? String.format(Locale.ROOT, "%.0f", v) : String.format(new Locale("es", "CO"), "%.1f", v)) + ("°".equals(uni) ? "°" : " " + uni); t.setText(nombre + ": " + x); s.setContentDescription(nombre); s.setStateDescription(x); };
        double v0 = Ajustes.medida(this, k); s.setProgress((int) Math.round((v0 - min) / paso)); pon.accept(v0);
        s.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() { @Override public void onProgressChanged(SeekBar b, int i, boolean mio) { if (!mio) return; double v = min + i * paso; Ajustes.medida(AjustarActivity.this, k, v); pon.accept(v); Visor.recargar(); } @Override public void onStartTrackingTouch(SeekBar b) { } @Override public void onStopTrackingTouch(SeekBar b) { } }); l.addView(s);
    }
}
