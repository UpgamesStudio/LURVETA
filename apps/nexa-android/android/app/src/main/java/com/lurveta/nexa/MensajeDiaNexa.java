package com.lurveta.nexa;

import static com.lurveta.nexa.Tema.*;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.RectF;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.LayerDrawable;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * 0.6.8 · El mensaje del día (lámina 5): al primer desbloqueo de la mañana, una tarjeta flotante arriba, sobre la app que
 * esté abierta, con una frase. Nexa la dice en voz alta (en silencio o «no molestar» solo se ve; con TalkBack la lee TalkBack).
 * No sale en una llamada, encima de un banco ni en una emergencia. Se cierra con un toque o deslizándola; no abre
 * «Te escucho» ni enciende el micrófono. Las frases están en el teléfono: nada de esto va al servidor.
 */
final class MensajeDiaNexa {
    private static final String TAG = "ManosNexa";
    private static final Handler ui = new Handler(Looper.getMainLooper());
    private static View vista;
    private static Runnable soloSeVa;
    /** Para la prueba: la hora que se finge (−1: la de verdad) y si el teléfono finge estar en silencio. */
    static volatile int pruebaHora = -1;

    private MensajeDiaNexa() { }

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("nexa_mensaje_dia", Context.MODE_PRIVATE); }

    static String hoy() { return new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.ROOT).format(new java.util.Date()); }
    private static int hora() { return pruebaHora >= 0 ? pruebaHora : java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY); }

    /** Se olvida lo que salió (para la prueba). */
    static void reiniciar(Context c) { prefs(c).edit().clear().apply(); }

    /** Al desbloquear: si toca hoy y no hay nada en contra, lo muestra; si algo está en contra, espera al próximo desbloqueo. */
    static void quizas(ManosNexa m) {
        try {
            // En las pruebas del emulador solo sale cuando la prueba finge la hora (para no cruzarse con las demás pruebas)
            if (PanelNexa.pruebaOido && pruebaHora < 0) return;
            SharedPreferences p = prefs(m);
            if (p.getBoolean("apagado", false)) return;
            String hoy = hoy();
            if (!MensajeDia.toca(p.getString("dia", ""), hoy, hora())) return;
            String no = m.mensajeDiaEnContra();
            if (no != null) { Registro.i(TAG, "mensaje del día: ahora no (" + no + "); en el próximo desbloqueo"); return; }
            String[] nuevas = new String[1];
            int i = MensajeDia.siguiente(p.getString("usadas", ""), System.nanoTime() ^ hoy.hashCode(), temas(m), nuevas);
            p.edit().putString("dia", hoy).putString("usadas", nuevas[0]).putInt("hoy", i).remove("pedido").apply();
            Registro.i(TAG, "mensaje del día: sale la " + (i + 1) + " de " + MensajeDia.total() + (MensajeDia.deNexa(i) ? " (de Nexa)" : " (de autor)"));
            mostrar(m, i, true);
        } catch (Exception e) { Registro.w(TAG, "mensaje del día: no salió", e); }
    }

    /** «¿Cuál es el mensaje de hoy?»: el de hoy otra vez (o uno nuevo, si hoy todavía no salió). */
    static String repetir(ManosNexa m) {
        SharedPreferences p = prefs(m);
        int i;
        if (hoy().equals(p.getString("dia", "")) && p.getInt("hoy", -1) >= 0 && p.getInt("hoy", -1) < MensajeDia.total()) i = p.getInt("hoy", 0);
        else {
            String[] nuevas = new String[1];
            i = MensajeDia.siguiente(p.getString("usadas", ""), System.nanoTime(), temas(m), nuevas);
            p.edit().putString("dia", hoy()).putString("usadas", nuevas[0]).putInt("hoy", i).remove("pedido").apply();
        }
        Registro.i(TAG, "mensaje del día: lo repito (la " + (i + 1) + ")");
        mostrar(m, i, false);
        return MensajeDia.dicho(i);
    }

    // 0.7, lámina 17-2: los temas escogidos (los de siempre si no ha escogido) y si no quiere más mensajes
    static String temas(Context c) { String t = prefs(c).getString("temas", ""); return t.isEmpty() ? MensajeDia.SIEMPRE : t; }
    static void temas(Context c, java.util.Collection<String> t) { StringBuilder b = new StringBuilder(); for (String x : MensajeDia.TEMA) if (t.contains(x)) b.append(b.length() > 0 ? "," : "").append(x); prefs(c).edit().putString("temas", b.toString()).apply(); Registro.i(TAG, "mensaje del día: temas " + b); }
    static void apagado(Context c, boolean si) { prefs(c).edit().putBoolean("apagado", si).apply(); if (si) Registro.i(TAG, "mensaje del día: apagado"); }
    /** «Dime una» y «hoy háblame de ciencia»: una nueva ahora, sin cambiar lo escogido. Es también la de hoy, para no darle dos. */
    static String otra(ManosNexa m, String tema) {
        SharedPreferences p = prefs(m); String[] nuevas = new String[1]; int i = MensajeDia.siguiente(p.getString("usadas", ""), System.nanoTime(), tema.isEmpty() ? temas(m) : tema, nuevas);
        p.edit().putString("dia", hoy()).putString("usadas", nuevas[0]).putInt("hoy", i).putString("pedido", tema).apply(); Registro.i(TAG, "mensaje del día: una de " + MensajeDia.temaDe(i, tema.isEmpty() ? temas(m) : tema)); mostrar(m, i, false); return MensajeDia.dicho(i);
    }

    /** hablar: si lo dice él mismo (al desbloquear). Al pedirlo, lo dice la respuesta normal de Nexa. */
    private static void mostrar(final ManosNexa m, final int i, final boolean hablar) {
        ui.post(() -> {
            quitarYa(m, false);      // en el acto: si pasara por la cola, quitaría el banner nuevo
            final boolean voz = hablar && !m.callado() && !m.conTalkBack();
            View v = armar(m, i, voz || !hablar);
            WindowManager wm = (WindowManager) m.getSystemService(Context.WINDOW_SERVICE);
            int ancho = m.getResources().getDisplayMetrics().widthPixels, alto = m.getResources().getDisplayMetrics().heightPixels;
            WindowManager.LayoutParams lp = new WindowManager.LayoutParams(Math.round(ancho * 342f / 390f), WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT);
            lp.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
            lp.y = Math.round(alto * 124f / 844f);          // donde lo marcó en su captura (lámina 5)
            try { wm.addView(v, lp); } catch (Exception e) { Registro.w(TAG, "mensaje del día: sin permiso para mostrarlo", e); return; }
            vista = v;
            m.mensajeDelDiaEnBurbuja(true);         // 0.6.9: el borde de Horizonte se enciende mientras está la tarjeta
            boolean quieto = animacionesApagadas(m);
            if (!quieto) { v.setAlpha(0f); v.setTranslationY(-dp(m, 16)); v.animate().alpha(1f).translationY(0).setDuration(260).start(); }
            Registro.i(TAG, "mensaje del día: banner arriba (" + (oscuro(m) ? "claro, el teléfono en oscuro" : "oscuro") + ")" + (voz ? ", lo digo en voz alta" : hablar ? (m.conTalkBack() ? ", lo lee TalkBack" : ", en silencio: solo se ve") : ""));
            if (m.conTalkBack()) v.announceForAccessibility(MensajeDia.paraLector(i));
            if (voz) m.mensajeDiaDecir(MensajeDia.dicho(i));
            // Si nadie lo cierra, se va solo a los dos minutos (no se queda tapando la app)
            soloSeVa = () -> { Registro.i(TAG, "mensaje del día: se fue solo"); quitar(m, false); };
            ui.postDelayed(soloSeVa, 120000);
        });
    }

    /** Cerrar: con un toque o deslizándolo. Si Nexa lo estaba diciendo, se calla. */
    static void quitar(ManosNexa m, boolean porLaPersona) { ui.post(() -> quitarYa(m, porLaPersona)); }

    private static void quitarYa(ManosNexa m, boolean porLaPersona) {
        {
            if (soloSeVa != null) { ui.removeCallbacks(soloSeVa); soloSeVa = null; }
            final View v = vista;
            vista = null;
            if (v == null) return;
            m.mensajeDelDiaEnBurbuja(false);
            if (porLaPersona) { Registro.i(TAG, "mensaje del día: cerrado"); m.mensajeDiaCallar(); }
            Runnable fuera = () -> { try { ((WindowManager) m.getSystemService(Context.WINDOW_SERVICE)).removeView(v); } catch (Exception ignorada) { /* ya no estaba */ } };
            if (animacionesApagadas(m)) fuera.run(); else v.animate().alpha(0f).setDuration(180).withEndAction(fuera).start();
        }
    }

    static boolean visible() { return vista != null; }

    // ── El dibujo (lámina 5) ───────────────────────────────────────────────────────
    private static boolean oscuro(Context c) { return (c.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES; }
    private static boolean animacionesApagadas(Context c) {
        try { return Settings.Global.getFloat(c.getContentResolver(), Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f; } catch (Exception e) { return false; }
    }
    private static int dp(Context c, float v) { return Math.round(v * c.getResources().getDisplayMetrics().density); }

    private static View armar(final ManosNexa m, int i, boolean seDice) {
        Context c = m;
        // Con el teléfono en oscuro, la tarjeta clara (para que se vea sobre apps oscuras); si no, la oscura de Nexa
        // 0.7, lámina 17-3: con la burbuja Papel, la tarjeta también va clara
        boolean claro = oscuro(c) || estilo == Estilo.PAPEL;
        int fondo = claro ? CR : BG, tinta = claro ? BG : CR, sub = claro ? (clara ? 0xFF3A352F : 0xFF5C564F) : GR, borde = claro ? (clara ? 0xFF6B6660 : 0xFFDDD7CE) : BD, sombra = claro ? 0xFF000000 : 0xFFC8C8C3;
        FrameLayout marco = new FrameLayout(c);
        GradientDrawable s = new GradientDrawable(); s.setCornerRadius(dp(c, 30));
        s.setColor(claro ? 0x59000000 : (sombra & 0x00FFFFFF) | 0x66000000);   // la sombra corrida de la lámina
        GradientDrawable g = new GradientDrawable(); g.setColor(fondo); g.setCornerRadius(dp(c, 30)); g.setStroke(Math.max(1, dp(c, clara ? 1.5f : 1.2f)), borde);
        LayerDrawable capas = new LayerDrawable(new android.graphics.drawable.Drawable[] { s, g });
        capas.setLayerInset(0, dp(c, 2), dp(c, 7), 0, 0);
        capas.setLayerInset(1, 0, 0, dp(c, 2), dp(c, 7));
        LinearLayout caja = new LinearLayout(c);
        caja.setOrientation(LinearLayout.VERTICAL);
        caja.setBackground(capas);
        // 0.6.9, medido sobre la lámina 5: el aro va a 13 dp del borde (su centro a 26) y alineado con el título, no con
        // el título y la fecha juntos; el texto de abajo empieza a 22 dp. La lámina está hecha a 390 dp de ancho: en un
        // teléfono más ancho o más angosto, la frase crece o se achica en la misma proporción, para que se vea igual
        float k = Math.max(.92f, Math.min(1.1f, c.getResources().getConfiguration().screenWidthDp / 390f));
        caja.setPadding(dp(c, 13), dp(c, 20), dp(c, 24), dp(c, 24 + 7));
        final int sangria = dp(c, 9);
        // Cabeza: el aro, «Tu mensaje de hoy» y la X en una fila; la fecha debajo del título
        LinearLayout cabeza = new LinearLayout(c);
        cabeza.setOrientation(LinearLayout.HORIZONTAL);
        cabeza.setGravity(Gravity.CENTER_VERTICAL);
        cabeza.addView(new Aro(c, tinta), new LinearLayout.LayoutParams(dp(c, 26), dp(c, 26)));
        LinearLayout.LayoutParams lt = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1); lt.leftMargin = dp(c, 8);
        cabeza.addView(texto(c, "Tu mensaje de hoy", 16, true, tinta), lt);
        View x = new Equis(c, sub);
        x.setContentDescription("Cerrar el mensaje de hoy");
        x.setOnClickListener(v -> quitar(m, true));
        cabeza.addView(x, new LinearLayout.LayoutParams(dp(c, 36), dp(c, 36)));
        caja.addView(cabeza);
        String fecha = new java.text.SimpleDateFormat("EEEE, d 'de' MMMM", new java.util.Locale("es", "CO")).format(new java.util.Date());
        // Si escogió temas (o pidió uno), bajo el título va el tema; si no, la fecha de siempre
        String pedido = hoy().equals(prefs(m).getString("dia", "")) && prefs(m).getInt("hoy", -1) == i ? prefs(m).getString("pedido", "") : "", escogidos = prefs(m).getString("temas", "");
        if (!pedido.isEmpty() || !escogidos.isEmpty()) fecha = MensajeDia.nombreTema(MensajeDia.temaDe(i, pedido.isEmpty() ? escogidos : pedido));
        Registro.i(TAG, "mensaje del día: bajo el título: " + (fecha.contains(",") ? "la fecha" : fecha) + (claro ? ", tarjeta clara" : ", tarjeta oscura"));
        TextView f = texto(c, fecha, 13, false, sub);
        LinearLayout.LayoutParams lf = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT); lf.topMargin = -dp(c, 6); lf.leftMargin = dp(c, 26 + 8);
        caja.addView(f, lf);
        // La frase, entre comillas, y el autor
        TextView frase = texto(c, "«" + MensajeDia.frase(i) + "»", 23 * k, true, tinta);
        frase.setLineSpacing(dp(c, 1.4f * k), 1f);
        LinearLayout.LayoutParams lfr = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT); lfr.topMargin = dp(c, 24); lfr.leftMargin = sangria;
        caja.addView(frase, lfr);
        if (!MensajeDia.deNexa(i)) {
            TextView a = texto(c, "— " + MensajeDia.autor(i), 15, false, sub);
            a.setMaxLines(2); a.setEllipsize(TextUtils.TruncateAt.END);
            LinearLayout.LayoutParams la = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT); la.topMargin = dp(c, 12); la.leftMargin = sangria;
            caja.addView(a, la);
        }
        // Pie: las tres barritas ámbar y cómo se cierra
        LinearLayout pie = new LinearLayout(c);
        pie.setGravity(Gravity.CENTER_VERTICAL);
        if (seDice) pie.addView(new Barras(c), new LinearLayout.LayoutParams(dp(c, 20), dp(c, 16)));
        TextView p = texto(c, seDice ? "Lo digo en voz alta · toca o desliza para cerrar" : "Toca o desliza para cerrar", 13, false, sub);
        p.setMaxLines(3); p.setEllipsize(TextUtils.TruncateAt.END);   // con la letra en grande baja de renglón en vez de cortarse
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1); lp.leftMargin = seDice ? dp(c, 8) : 0;
        pie.addView(p, lp);
        LinearLayout.LayoutParams lpie = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT); lpie.topMargin = dp(c, 24); lpie.leftMargin = sangria;
        caja.addView(pie, lpie);
        marco.addView(caja, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT));
        // TalkBack: todo de una vez, y con doble toque se cierra
        marco.setContentDescription(MensajeDia.paraLector(i));
        marco.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        caja.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        marco.setOnClickListener(v -> quitar(m, true));
        // Deslizar hacia un lado o hacia arriba lo cierra; un toque también
        final float[] ini = new float[2];
        final int umbral = dp(c, 48);
        marco.setOnTouchListener((v, e) -> {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN: ini[0] = e.getRawX(); ini[1] = e.getRawY(); return false;
                case MotionEvent.ACTION_MOVE: {
                    float dx = e.getRawX() - ini[0], dy = e.getRawY() - ini[1];
                    if (Math.abs(dx) > Math.abs(dy)) { v.setTranslationX(dx); v.setAlpha(Math.max(0.2f, 1f - Math.abs(dx) / (v.getWidth() + 1f))); }
                    else if (dy < 0) v.setTranslationY(dy);
                    return Math.abs(dx) > 12 || dy < -12;
                }
                case MotionEvent.ACTION_UP: {
                    float dx = e.getRawX() - ini[0], dy = e.getRawY() - ini[1];
                    if (Math.abs(dx) > umbral || dy < -umbral) { Registro.i(TAG, "mensaje del día: deslizado"); quitar(m, true); return true; }
                    v.animate().translationX(0).translationY(0).alpha(1f).setDuration(150).start();
                    return Math.abs(dx) > 12 || dy < -12;
                }
                default: return false;
            }
        });
        return marco;
    }

    private static TextView texto(Context c, String t, float sp, boolean media, int color) {
        TextView v = new TextView(c);
        v.setText(t); v.setTextColor(color); v.setTextSize(TypedValue.COMPLEX_UNIT_SP, z(sp)); v.setIncludeFontPadding(false);
        if (media) Letra.media(v); else Letra.normal(v);
        return v;
    }

    /** El aro de Órbita: radio 11, trazo 4, abierto en el punto ámbar a −45° (0.6.9: con las medidas de la lámina; antes 9,5 y 3,6). */
    private static final class Aro extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG); private final int tinta;
        Aro(Context c, int tinta) { super(c); this.tinta = tinta; setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO); }
        @Override protected void onDraw(Canvas k) {
            float d = getResources().getDisplayMetrics().density, cx = getWidth() / 2f, cy = getHeight() / 2f, r = 11f * d;
            p.setStyle(Paint.Style.STROKE); p.setStrokeCap(Paint.Cap.ROUND); p.setStrokeWidth(4f * d); p.setColor(tinta);
            k.drawArc(new RectF(cx - r, cy - r, cx + r, cy + r), -45 + 18, 360 - 36, false, p);
            p.setStyle(Paint.Style.FILL); p.setColor(AM);
            k.drawCircle(cx + r * (float) Math.cos(Math.toRadians(-45)), cy + r * (float) Math.sin(Math.toRadians(-45)), 3.6f * d, p);
        }
    }

    private static final class Equis extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        Equis(Context c, int color) { super(c); p.setColor(color); p.setStrokeCap(Paint.Cap.ROUND); setClickable(true); setFocusable(true); }
        @Override protected void onDraw(Canvas k) {
            float d = getResources().getDisplayMetrics().density, cx = getWidth() / 2f, cy = getHeight() / 2f, h = 7 * d;
            p.setStrokeWidth(2 * d);
            k.drawLine(cx - h, cy - h, cx + h, cy + h, p); k.drawLine(cx + h, cy - h, cx - h, cy + h, p);
        }
    }

    /** Las tres barritas ámbar de «lo digo en voz alta». */
    private static final class Barras extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        Barras(Context c) { super(c); p.setColor(AM); setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO); }
        @Override protected void onDraw(Canvas k) {
            float d = getResources().getDisplayMetrics().density, cy = getHeight() / 2f;
            float[] alto = { 8, 14, 10 };
            for (int j = 0; j < 3; j++) { float x = j * 7 * d, h = alto[j] * d / 2; k.drawRoundRect(new RectF(x, cy - h, x + 4 * d, cy + h), 2 * d, 2 * d, p); }
        }
    }
}
