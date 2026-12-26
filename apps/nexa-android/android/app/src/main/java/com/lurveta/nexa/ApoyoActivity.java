package com.lurveta.nexa;

import static com.lurveta.nexa.Tema.*;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.ContactsContract;
import android.text.InputType;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.List;

/**
 * 0.7, lámina 10: la tarjeta de apoyo, como quedó aprobada. Los textos son fijos, los tres botones están desde el principio y no
 * cambian de sitio; solo cambia cuál va en claro. Cada botón deja un número en el marcador: Nexa no llama sola. Sin internet, sin
 * sesión, sin permisos y sin cupo funciona igual. No enseña ni guarda lo que la persona escribió.
 */
public class ApoyoActivity extends Activity {
    private static final String TAG = "ManosNexa";
    private static final Handler ui = new Handler(Looper.getMainLooper());
    private static volatile ApoyoActivity viva;
    /** Lo que está puesto: el texto, qué número va en claro y si está escogiendo a quién llamar. */
    private static volatile String texto = AyudaCaso.PROPIA, claro = ""; private static volatile boolean aQuien, sinNombres;
    /** Sin «las manos» encendidas, el micrófono es el de la app. Lo pone la app al abrir la tarjeta. */
    static volatile Runnable alHablar;

    // ── Desde fuera ──
    /** Pone lo que Nexa acaba de contestar. `siempre`: la abre si no está; si no, solo cambia la que ya se ve. */
    static void mostrar(Context c, AyudaCaso.Paso p, boolean siempre) {
        if (p == null) return; final ApoyoActivity v = viva; if (v == null && !siempre) return;
        String paso = p.sigue == null ? "" : p.sigue.paso; aQuien = paso.equals("quien") || p.llamarA != null; sinNombres = false;
        claro = p.sigue != null && p.sigue.n != null && paso.matches("pone|puesto") ? p.sigue.n : ""; texto = p.texto;
        if (v != null && v.delante) { ui.post(v::pinta); return; }
        try { c.startActivity(new Intent(c, ApoyoActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)); }
        catch (Exception e) { Registro.w(TAG, "ayuda: no se pudo abrir la tarjeta", e); }
    }
    static boolean delante() { ApoyoActivity v = viva; return v != null && v.delante; }
    /** El marcador se abre desde la tarjeta: al volver, sigue ahí. false: la tarjeta no está delante. */
    static boolean marca(final String n) { final ApoyoActivity v = viva; if (v == null || !v.delante) return false; ui.post(() -> ApoyoNexa.marcador(v, n)); return true; }
    /** Nexa está oyendo, o dejó de oír: se ve en el micrófono y en el borde del campo. */
    static void oyendo(final boolean si) { final ApoyoActivity v = viva; if (v != null) ui.post(() -> v.oye(si)); }

    /** Solo la versión de prueba: tocar un botón por su texto, o escribir en el campo («escribe:…»). */
    static void prueba(final String que) {
        if (!BuildConfig.DEBUG) return; final ApoyoActivity v = viva; if (v == null) { Registro.i(TAG, "ayuda: no hay tarjeta"); return; }
        ui.post(() -> { if (que.startsWith("escribe:")) { v.campo.setText(que.substring(8)); v.escribio(); return; } if (!toca(v.raiz, que)) Registro.i(TAG, "ayuda: no hay botón «" + que + "»"); });
    }
    private static boolean toca(View x, String que) {
        if (x.isClickable() && que.contentEquals(x.getContentDescription() == null ? "" : x.getContentDescription())) return x.performClick();
        if (x instanceof ViewGroup) for (int i = 0; i < ((ViewGroup) x).getChildCount(); i++) if (toca(((ViewGroup) x).getChildAt(i), que)) return true;
        return false;
    }

    // ── La pantalla ──
    private FrameLayout raiz; private EditText campo; private LinearLayout caja; private Icono mic; private TextView letrero; private volatile boolean delante; private boolean oye; private float k, t; private int abajo, arriba;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); LecturaNexa.cargar(this); viva = this; setTitle("Nexa");
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false); else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        if (Build.VERSION.SDK_INT < 35) { getWindow().setStatusBarColor(0); getWindow().setNavigationBarColor(BG); }
        raiz = new FrameLayout(this); raiz.setBackgroundColor(BG); setContentView(raiz);
        raiz.setOnApplyWindowInsetsListener((v, i) -> {
            int n = i.getSystemWindowInsetBottom(), a = i.getSystemWindowInsetTop();
            if (Build.VERSION.SDK_INT >= 30) { n = i.getInsets(WindowInsets.Type.navigationBars() | WindowInsets.Type.ime()).bottom; a = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()).top; }
            if (n != abajo || a != arriba) { abajo = n; arriba = a; bordes(); } return i; });
        pinta(); if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::cierra);
        Registro.i(TAG, "ayuda: la tarjeta está en la pantalla");
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); pinta(); }
    @Override protected void onResume() { super.onResume(); viva = this; boolean volvio = !delante; delante = true; if (volvio) pinta(); }
    @Override protected void onPause() { delante = false; super.onPause(); }
    @Override protected void onDestroy() { if (viva == this) viva = null; super.onDestroy(); }
    @SuppressWarnings("deprecation") @Override public void onBackPressed() { cierra(); }
    @Override public void onConfigurationChanged(android.content.res.Configuration c) { super.onConfigurationChanged(c); LecturaNexa.cargar(this); pinta(); }

    /** «Cerrar» y Atrás salen sin preguntar nada, y el caso se olvida. */
    private void cierra() { calla(); ApoyoNexa.queda(null); Registro.i(TAG, "ayuda: la tarjeta se cerró"); finish(); }
    private void calla() { ManosNexa m = ManosNexa.viva; if (m != null) m.apoyoCalla(); }

    private int px(float v) { return Math.round(v * k); }
    private boolean grande() { return t >= 1.6f; }

    private static final int TEXTO = View.generateViewId(), CAMPO = View.generateViewId(), MIC = View.generateViewId(), CERRAR = View.generateViewId();

    private void pinta() {
        if (isFinishing()) return;
        String escrito = campo == null ? "" : campo.getText().toString(); boolean primera = raiz.getChildCount() == 0; CharSequence antes = letrero == null ? "" : letrero.getText();
        k = Math.min(getResources().getDisplayMetrics().widthPixels, getResources().getDisplayMetrics().heightPixels) / 390f; t = Math.max(1f, LecturaNexa.porcentaje(this) / 100f);
        raiz.removeAllViews(); final boolean g = grande(); AyudaCaso.Linea l = ApoyoNexa.linea(this);
        // Lo de abajo, siempre en su sitio: los botones y el campo. Lo de arriba se corre si no cabe
        LinearLayout pie = columna(), alto = columna(); String titulo = aQuien ? "¿A quién quieres llamar?" : texto;
        letrero = letra(titulo, 25, true, CR); letrero.setId(TEXTO); renglon(letrero, g ? 25 : 35 / 1f, g); letrero.setFocusable(true);
        if (Build.VERSION.SDK_INT >= 28) letrero.setAccessibilityHeading(true); letrero.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE); alto.addView(letrero);
        if (aQuien) escoge(l, g ? alto : pie, alto); else {
            if (l.n == null && l.a == null) { TextView n = letra("Marca el número de emergencias del lugar donde estás.", 17, false, GR); renglon(n, 24, g); pon(pie, n, 0, 34); boton(pie, "Abrir el marcador", Icono.TECLAS, false, () -> marcado(""), 0); }
            else {
                if (sinRed()) { TextView n = letra("Puedes llamar sin internet.", 17, false, GR); n.setGravity(Gravity.CENTER_HORIZONTAL); pon(pie, n, 0, 14); }
                boolean dos = l.a != null && l.n != null && !l.a.equals(l.n);
                if (l.a != null) boton(pie, "Llamar al " + l.aT, Icono.TEL, l.a.equals(claro), () -> marcado(l.a), 0);
                if (l.n != null && (dos || l.a == null)) boton(pie, "Llamar al " + l.nT, Icono.TEL, l.n.equals(claro), () -> marcado(l.n), dos ? g ? 8.5f : 10 : 0);
            }
            boton(pie, "A alguien de confianza", Icono.PERSONA, false, () -> { calla(); aQuien = true; sinNombres = false; pinta(); }, g ? 8.5f : 10);
        }
        campo(pie, g);
        ScrollView sube = new ScrollView(this); sube.setFillViewport(false); sube.setVerticalScrollBarEnabled(true); sube.addView(alto, new FrameLayout.LayoutParams(-1, -2));
        LinearLayout todo = columna(); todo.setId(View.generateViewId()); cabeza(todo, g); caja = todo;
        todo.addView(sube, new LinearLayout.LayoutParams(-1, 0, 1)); LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2); lp.topMargin = px(g ? 8 : 14); todo.addView(pie, lp);
        raiz.addView(todo, new FrameLayout.LayoutParams(-1, -1)); bordes(); campo.setText(escrito); oye(oye);
        View cerrar = raiz.findViewById(CERRAR); cerrar.setAccessibilityTraversalAfter(MIC); letrero.setAccessibilityTraversalBefore(CERRAR);
        if (primera) letrero.post(() -> letrero.performAccessibilityAction(AccessibilityNodeInfo.ACTION_ACCESSIBILITY_FOCUS, null));
        else if (!titulo.contentEquals(antes)) letrero.announceForAccessibility(titulo);      // el cambio se dice sin mover el foco
        raiz.requestApplyInsets();
    }

    /** Los márgenes de la lámina; si las barras del celular son más altas, todo sube o baja lo que falte. */
    private void bordes() { if (caja == null) return; boolean g = grande(); caja.setPadding(px(24), Math.max(px(g ? 21 : 38), arriba + px(2)), px(24), Math.max(px(g ? 24 : 32), abajo + px(12))); }

    private void cabeza(LinearLayout en, boolean g) {
        FrameLayout f = new FrameLayout(this); Logo aro = new Logo(this); int lado = px(g ? 34 : 26); FrameLayout.LayoutParams la = new FrameLayout.LayoutParams(lado, lado, Gravity.CENTER_VERTICAL | Gravity.START); f.addView(aro, la); aro.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        if (!g) { TextView n = letra("Nexa", 18, false, CR); FrameLayout.LayoutParams ln = new FrameLayout.LayoutParams(-2, -2, Gravity.CENTER_VERTICAL | Gravity.START); ln.leftMargin = px(36); f.addView(n, ln); }
        TextView x = letra("Cerrar", 18, true, CR); x.setId(CERRAR); x.setGravity(Gravity.CENTER_VERTICAL | Gravity.END); x.setMinWidth(px(64)); x.setMinHeight(px(48)); comoBoton(x, "Cerrar", null); x.setOnClickListener(v -> cierra());
        f.addView(x, new FrameLayout.LayoutParams(-2, -2, Gravity.CENTER_VERTICAL | Gravity.END)); en.addView(f, new LinearLayout.LayoutParams(-1, px(g ? 48 : 48)));
        View aire = new View(this); en.addView(aire, new LinearLayout.LayoutParams(1, px(g ? 0 : aQuien ? 45 : texto.length() > 130 ? 35 : 45)));
    }

    /** «¿A quién quieres llamar?»: los de emergencia en su orden, o buscar y marcar. Las dos líneas siguen a la vista. */
    private void escoge(AyudaCaso.Linea l, LinearLayout en, LinearLayout alto) {
        List<String[]> suyos = EmergenciaNexa.contactos(this); boolean g = grande(), pocos = suyos.isEmpty() || sinNombres; int van = sinNombres ? 2 : 0;
        TextView n = letra(pocos ? "Escoge a la persona en tus contactos, o marca su número." : "Te dejo su número en el marcador. Tú tocas llamar.", 18, false, GR); renglon(n, 26, g); pon(alto, n, 10, g ? 10 : 0); float hueco = 0, sep = g ? 8.5f : 10;
        LinearLayout nombres = pocos && sinNombres && suyos.size() > 2 ? alto : en;      // los demás pueden ser muchos: van donde se puede correr
        for (int i = van; i < suyos.size() && (sinNombres || i < 2); i++) { final String[] q = suyos.get(i); boton(nombres, "Llamar a " + (q[0].trim().isEmpty() ? q[1] : q[0].trim()), Icono.TEL, false, () -> marcado(q[1]), nombres == alto && i == van ? 18 : hueco); hueco = sep; }
        if (nombres != en) hueco = 0;
        if (pocos) { boton(en, "Buscar en mis contactos", Icono.AGENDA, false, this::busca, hueco); boton(en, "Marcar un número", Icono.TECLAS, false, () -> marcado(""), sep); }
        else boton(en, "Otra persona", Icono.PERSONA, false, () -> { sinNombres = true; pinta(); }, hueco);
        if (l.a == null && l.n == null) return;
        View raya = new View(this); raya.setBackgroundColor(CARRIL); LinearLayout.LayoutParams lr = new LinearLayout.LayoutParams(-1, Math.max(1, px(1))); lr.topMargin = px(g ? 20 : 40); en.addView(raya, lr);
        TextView o = letra("O una de estas líneas", 17, false, GR); pon(en, o, 22, g ? 8 : 19); LinearLayout dos = new LinearLayout(this); dos.setOrientation(g ? LinearLayout.VERTICAL : LinearLayout.HORIZONTAL); en.addView(dos, new LinearLayout.LayoutParams(-1, -2));
        String[][] q = l.a != null && l.n != null && !l.a.equals(l.n) ? new String[][] { { l.a, l.aT }, { l.n, l.nT } } : new String[][] { { l.a != null ? l.a : l.n, l.a != null ? l.aT : l.nT } };
        for (int i = 0; i < q.length; i++) { final String num = q[i][0]; TextView b = letra("Llamar al " + q[i][1], 19, true, CR); b.setGravity(Gravity.CENTER); b.setMinHeight(px(g ? 67 : 70)); b.setPadding(px(8), px(4), px(8), px(4)); b.setBackground(forma(CA, 38, APAGADA)); comoBoton(b, "Llamar al " + q[i][1], PISTA); b.setOnClickListener(v -> marcado(num));
            LinearLayout.LayoutParams lb = g ? new LinearLayout.LayoutParams(-1, -2) : new LinearLayout.LayoutParams(0, -1, 1); if (i > 0) { if (g) lb.topMargin = px(8.5f); else lb.leftMargin = px(12); } dos.addView(b, lb); }
    }

    private void campo(LinearLayout en, final boolean g) {
        FrameLayout f = new FrameLayout(this); f.setId(View.generateViewId()); f.setBackground(forma(CA, 30, OS)); campo = new EditText(this); campo.setId(CAMPO); campo.setBackground(null); campo.setHint(g ? "" : "Escribe o háblame"); campo.setContentDescription(g ? "Escribe o háblame" : null);
        campo.setHintTextColor(GR); campo.setTextColor(CR); campo.setTextSize(TypedValue.COMPLEX_UNIT_PX, 17 * k * Math.min(t, 1.6f)); Letra.normal(campo); campo.setSingleLine(true); campo.setPadding(px(24), 0, px(62), 0); campo.setGravity(Gravity.CENTER_VERTICAL);
        campo.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS); campo.setImeOptions(EditorInfo.IME_ACTION_SEND | (Build.VERSION.SDK_INT >= 26 ? EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING : 0));      // el teclado tampoco lo aprende
        if (Build.VERSION.SDK_INT >= 26) campo.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO); campo.setSaveEnabled(false);
        campo.setOnFocusChangeListener((v, si) -> { if (si) calla(); }); campo.setOnEditorActionListener((v, id, e) -> { escribio(); return true; });
        f.addView(campo, new FrameLayout.LayoutParams(-1, -1)); mic = new Icono(this, Icono.MIC, CR, 1.25f); FrameLayout m = new FrameLayout(this); m.setId(MIC); int lado = px(30 * (g ? 1.35f : 1f)); m.addView(mic, new FrameLayout.LayoutParams(lado, lado, Gravity.CENTER)); comoBoton(m, "Hablarle a Nexa", null); m.setOnClickListener(v -> habla());
        FrameLayout.LayoutParams lm = new FrameLayout.LayoutParams(px(60), -1, g ? Gravity.CENTER : Gravity.END); f.addView(m, lm); campo.setAccessibilityTraversalBefore(MIC);
        LinearLayout.LayoutParams lf = new LinearLayout.LayoutParams(-1, px(g ? 54 : 60)); lf.topMargin = px(g ? 10.5f : 16); en.addView(f, lf);
    }
    private void oye(boolean si) { oye = si; if (campo == null || mic == null) return; mic.color(si ? AM : CR); ((View) campo.getParent()).setBackground(forma(CA, 30, si ? AM : OS)); }

    // ── Lo que hace cada cosa ──
    private void marcado(String n) { calla(); if (!ApoyoNexa.marcador(this, n)) { texto = n.isEmpty() ? "No pude abrir el marcador." : "No pude abrir el marcador. Marca el " + n + " tú."; aQuien = false; pinta(); } }
    private void busca() { calla(); try { startActivityForResult(new Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI), 1); } catch (Exception e) { marcado(""); } }
    @Override protected void onActivityResult(int que, int como, Intent d) {
        super.onActivityResult(que, como, d); if (que != 1 || como != RESULT_OK || d == null || d.getData() == null) return;
        try (Cursor c = getContentResolver().query(d.getData(), new String[] { ContactsContract.CommonDataKinds.Phone.NUMBER }, null, null, null)) { if (c != null && c.moveToFirst() && c.getString(0) != null) marcado(c.getString(0)); } catch (Exception e) { marcado(""); }
    }
    private void habla() {
        cierraTeclado(); campo.clearFocus(); ManosNexa m = ManosNexa.viva; if (m != null && m.apoyoOye()) return;
        Runnable r = alHablar; if (r != null) { finish(); r.run(); } else { campo.requestFocus(); InputMethodManager i = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE); if (i != null) i.showSoftInput(campo, 0); }
    }
    /** Escribió: se contesta en la tarjeta, sin leerlo en voz alta. Lo escrito se borra enseguida. */
    private void escribio() {
        final String d = campo.getText().toString().trim(); campo.setText(""); cierraTeclado(); campo.clearFocus(); if (d.isEmpty()) return;
        ManosNexa m = ManosNexa.viva; if (m != null && m.apoyoEscribio(d)) return;
        AyudaCaso.Paso p = ApoyoNexa.oye(this, d); if (p == null) { texto = AyudaCaso.SIGO; aQuien = false; claro = ""; pinta(); return; }
        mostrar(this, p, true); if (p.marcar != null) ApoyoNexa.marcador(this, p.marcar);
    }
    private void cierraTeclado() { InputMethodManager i = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE); if (i != null) i.hideSoftInputFromWindow(campo.getWindowToken(), 0); }
    private boolean sinRed() {
        try { ConnectivityManager c = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE); NetworkCapabilities n = c.getNetworkCapabilities(c.getActiveNetwork()); return n == null || !n.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET); }
        catch (Exception e) { return false; }
    }

    // ── Las piezas ──
    private static final String PISTA = "Abre el marcador. No llama sola.";
    private LinearLayout columna() { LinearLayout c = new LinearLayout(this); c.setOrientation(LinearLayout.VERTICAL); return c; }
    /** La letra de la lámina por el tamaño que la persona eligió (el del celular y el de Nexa). */
    private TextView letra(String s, float sp, boolean media, int color) { TextView v = new TextView(this); v.setText(s); v.setTextSize(TypedValue.COMPLEX_UNIT_PX, z(sp) * k * t); v.setTextColor(color); v.setIncludeFontPadding(false); if (media) Letra.media(v); else Letra.normal(v); return v; }
    private void renglon(TextView v, float alto, boolean g) { float a = g ? v.getTextSize() : alto * k * t; v.setLineSpacing(a - v.getPaint().getFontMetrics(null), 1f); }
    private void pon(LinearLayout en, View v, float antes, float despues) { LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2); p.topMargin = px(antes); p.bottomMargin = px(despues); en.addView(v, p); }
    private GradientDrawable forma(int color, float radio, int borde) { GradientDrawable d = new GradientDrawable(); d.setColor(color); d.setCornerRadius(radio * k); if (borde != 0) d.setStroke(Math.max(1, Math.round(1.6f * k)), borde); return d; }
    private void boton(LinearLayout en, String dice, int icono, boolean enClaro, final Runnable hace, float antes) {
        boolean g = grande(); int tinta = enClaro ? BG : CR; LinearLayout b = new LinearLayout(this); b.setGravity(Gravity.CENTER); b.setMinimumHeight(px(g ? 67 : 76)); b.setPadding(px(16), px(5), px(16), px(5)); b.setBackground(forma(enClaro ? CR : CA, 38, enClaro ? 0 : APAGADA));
        if (!g) { Icono i = new Icono(this, icono, tinta, 1.25f); LinearLayout.LayoutParams li = new LinearLayout.LayoutParams(px(30), px(30)); li.rightMargin = px(9); b.addView(i, li); }
        String partido = g && dice.equals("A alguien de confianza") ? "A alguien\nde confianza" : dice; TextView v = letra(partido, 19, true, tinta); v.setGravity(Gravity.CENTER); v.setMaxLines(g ? 3 : 2); v.setEllipsize(TextUtils.TruncateAt.END); if (g) renglon(v, 21, false); v.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        b.addView(v, new LinearLayout.LayoutParams(-2, -2)); comoBoton(b, dice, dice.startsWith("Llamar") || dice.contains("marcador") || dice.startsWith("Marcar") ? PISTA : null); b.setOnClickListener(x -> hace.run()); LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2); p.topMargin = px(antes); en.addView(b, p);
    }
    /** El lector de pantalla lo dice como botón, con su pista; que uno vaya en claro no se dice. */
    private static void comoBoton(View v, String dice, final String pista) {
        v.setContentDescription(dice); v.setClickable(true); v.setFocusable(true);
        v.setAccessibilityDelegate(new View.AccessibilityDelegate() { @Override public void onInitializeAccessibilityNodeInfo(View h, AccessibilityNodeInfo i) { super.onInitializeAccessibilityNodeInfo(h, i); i.setClassName("android.widget.Button"); if (pista != null) { if (Build.VERSION.SDK_INT >= 28) i.setTooltipText(pista); if (Build.VERSION.SDK_INT >= 26) i.setHintText(pista); } } });
    }

    /** El aro de Nexa con su punto, quieto. */
    private static final class Logo extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG); Logo(Context c) { super(c); }
        @Override protected void onDraw(Canvas c) { float u = getWidth() / 26f; p.setStyle(Paint.Style.STROKE); p.setStrokeCap(Paint.Cap.ROUND); p.setStrokeWidth(4.6f * u); p.setColor(CR); c.drawArc(2.6f * u, 4 * u, 21.8f * u, 23.2f * u, 5, 260, false, p); p.setStyle(Paint.Style.FILL); p.setColor(AM); c.drawCircle(21 * u, 5.2f * u, 3.1f * u, p); }
    }
    /** Los iconos de la lámina, de trazo. El lector de pantalla no los lee. */
    private static final class Icono extends View {
        static final int TEL = 0, PERSONA = 1, AGENDA = 2, TECLAS = 3, MIC = 4; private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG); private final int cual;
        Icono(Context c, int cual, int color, float escala) { super(c); this.cual = cual; p.setColor(color); p.setStyle(Paint.Style.STROKE); p.setStrokeCap(Paint.Cap.ROUND); p.setStrokeJoin(Paint.Join.ROUND); setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO); }
        void color(int c) { p.setColor(c); invalidate(); }
        @Override protected void onDraw(Canvas c) {
            c.save(); c.scale(getWidth() / 24f, getHeight() / 24f); p.setStrokeWidth(1.7f);
            switch (cual) {
                case TEL: { Path q = new Path(); q.moveTo(6, 3.5f); q.lineTo(9, 3.5f); q.lineTo(10.6f, 7.9f); q.lineTo(8.6f, 9.4f); q.cubicTo(9.7f, 11.9f, 12.1f, 14.3f, 14.6f, 15.4f); q.lineTo(16.1f, 13.4f); q.lineTo(20.5f, 15); q.lineTo(20.5f, 18); q.cubicTo(20.5f, 19.2f, 19.5f, 20.1f, 18.3f, 20); q.cubicTo(10.6f, 19.3f, 4.7f, 13.4f, 4, 5.7f); q.cubicTo(3.9f, 4.5f, 4.8f, 3.5f, 6, 3.5f); q.close(); c.drawPath(q, p); break; }
                case PERSONA: c.drawCircle(12, 7.9f, 3.7f, p); c.drawArc(5.2f, 13.6f, 18.8f, 27.2f, 183, 174, false, p); break;
                case AGENDA: c.drawRoundRect(6, 3.8f, 19, 20.2f, 1.8f, 1.8f, p); for (int i = 0; i < 3; i++) c.drawLine(4.3f, 8 + i * 4, 7.4f, 8 + i * 4, p); break;
                case TECLAS: p.setStyle(Paint.Style.FILL); for (int f = 0; f < 3; f++) for (int x = 0; x < 3; x++) c.drawCircle(5.8f + x * 6.2f, 5 + f * 4.8f, .85f, p); c.drawCircle(12, 19.4f, .85f, p); p.setStyle(Paint.Style.STROKE); break;
                default: c.drawRoundRect(9, 3.5f, 15, 14.5f, 3, 3, p); c.drawArc(5.5f, 5, 18.5f, 18, 0, 180, false, p); c.drawLine(12, 18, 12, 21, p);
            }
            c.restore();
        }
    }
}
