package com.lurveta.nexa;

import android.app.Activity;
import android.app.AlertDialog;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.os.Bundle;
import android.text.Selection;
import android.text.Spannable;
import android.util.Log;
import android.view.Gravity;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/**
 * 0.6.5 (punto 45): pantallas de mentira, solo en la versión de prueba, para probar «qué dice ahí», «léeme esto» y «cuál es
 * esa letra» en cualquier app: una tienda con mucho texto, precios, botones y barra de abajo («tienda»), un aviso encima
 * («aviso»), una letra suelta («letra»), un texto seleccionado («seleccion»), una foto con letras sin texto («foto») y una
 * página web («web»). Todo es inventado.
 */
public class TextoFalso extends Activity {
    private int px(float v) { return (int) (v * getResources().getDisplayMetrics().density); }

    private TextView t(String s, float tam) {
        TextView v = new TextView(this);
        v.setText(s); v.setTextSize(tam); v.setTextColor(Color.WHITE);
        v.setPadding(px(16), px(10), px(16), px(10));
        return v;
    }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        String modo = getIntent().getStringExtra("modo");
        if (modo == null) modo = "tienda";
        Log.i("ManosNexa", "prueba: TEXTOFALSO pantalla " + modo);
        if (modo.equals("perfil")) { perfil(); return; }
        LinearLayout raiz = new LinearLayout(this);
        raiz.setOrientation(LinearLayout.VERTICAL);
        raiz.setBackgroundColor(0xFF101418);
        raiz.setPadding(0, px(36), 0, px(8));
        switch (modo) {
            case "web": {
                WebView w = new WebView(this);
                // La prueba espera a que la página termine de cargar antes de pedir un párrafo (en el emulador la primera WebView tarda)
                w.setWebViewClient(new android.webkit.WebViewClient() {
                    // Si el emulador mata el proceso que dibuja la página, Android cierra la app entera (con la Nexa de prueba
                    // dentro) salvo que se atienda: se cierra solo esta pantalla de prueba y la prueba la vuelve a abrir
                    @Override public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail d) { Log.i("ManosNexa", "prueba: TEXTOFALSO la página se cayó; cierro solo esta pantalla"); finish(); return true; }
                    @Override public void onPageFinished(WebView v, String u) { v.postDelayed(() -> Log.i("ManosNexa", "prueba: TEXTOFALSO web lista (accesibilidad " + (v.getAccessibilityNodeProvider() != null ? "lista" : "sin armar") + ")"), 1500); } });
                w.loadDataWithBaseURL(null, "<html><body style='font-size:20px'><h1>Noticias del barrio</h1><p>El domingo hay feria de comida en el parque principal desde las nueve de la mañana.</p>"
                    + "<p>La biblioteca abre un curso gratis de computación para adultos mayores.</p><p>Cortes de agua el martes en la carrera quinta por arreglos.</p><p>Vacunación de mascotas el sábado en la cancha.</p></body></html>", "text/html", "utf-8", null);
                raiz.addView(w, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1));
                break;
            }
            case "largo": {
                raiz.addView(t("Instrucciones", 20));
                StringBuilder b2 = new StringBuilder();
                String[] f = { "Lee todo antes de empezar.", "Conecta el aparato a la corriente y espera a que la luz se ponga verde.", "Llena el tanque con agua limpia hasta la línea marcada.",
                    "Pon el filtro en su lugar y ciérralo hasta que suene.", "Oprime el botón grande una sola vez para encenderlo.", "Espera cinco minutos mientras se calienta; no lo muevas.",
                    "Si suena tres veces, revisa que el tanque tenga agua.", "Cuando termine, desconéctalo y déjalo enfriar antes de lavarlo.", "Lava el filtro con agua sola, sin jabón, una vez por semana.",
                    "Guarda el aparato en un lugar seco y lejos de los niños.", "Si se daña, no lo abras: llévalo al punto de servicio con la factura." };
                for (String x : f) b2.append(x).append(' ');
                raiz.addView(t(b2.toString().trim(), 13));
                break;
            }
            case "letra": {
                raiz.addView(t("Código de tu pedido", 18));
                TextView l = t("Q", 11);
                l.setGravity(Gravity.CENTER);
                raiz.addView(l);
                raiz.addView(t("Muéstralo en la caja para recogerlo.", 16));
                break;
            }
            case "seleccion": {
                raiz.addView(t("Receta de arepas", 22));
                TextView s = t("Mezcla dos tazas de harina con agua tibia y sal. Amasa hasta que no se pegue. Haz bolitas y aplánalas. Asa en el sartén cinco minutos por lado.", 17);
                s.setTextIsSelectable(true);
                raiz.addView(s);
                raiz.addView(t("Ingredientes: harina, agua, sal y mantequilla.", 17));
                raiz.addView(t("Tiempo: veinte minutos.", 17));
                raiz.addView(t("Porciones: seis arepas.", 17));
                raiz.addView(t("Consejo: sírvelas con queso.", 17));
                s.post(() -> { CharSequence c = s.getText(); if (c instanceof Spannable) { Selection.setSelection((Spannable) c, 0, 47); s.requestFocus(); Log.i("ManosNexa", "prueba: TEXTOFALSO texto seleccionado"); } });
                break;
            }
            case "fotoclave":       // la foto de un papel con un código: no hay texto en la pantalla, solo el dibujo
            case "foto": {
                Bitmap bm = Bitmap.createBitmap(800, 400, Bitmap.Config.ARGB_8888);
                Canvas c = new Canvas(bm);
                c.drawColor(Color.WHITE);
                Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
                p.setColor(Color.BLACK); p.setTextSize(120);
                if (modo.equals("fotoclave")) { p.setTextSize(48); c.drawText("Tu código de verificación", 60, 150, p); c.drawText("es 483920", 60, 240, p); } else c.drawText("PARE", 230, 250, p);
                ImageView iv = new ImageView(this);
                iv.setImageBitmap(bm);
                raiz.addView(iv, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, px(260)));
                break;
            }
            case "pinfalso": {      // una app con su propio teclado de números, encima del bloqueo
                if (android.os.Build.VERSION.SDK_INT >= 27) setShowWhenLocked(true);
                raiz.addView(t("Escribe tu clave", 20));
                for (int i = 0; i < 10; i++) { final int n = i; Button x = new Button(this); x.setText(String.valueOf(i)); x.setOnClickListener(v -> Log.i("ManosNexa", "prueba: PINFALSO recibió un número")); raiz.addView(x); }
                break;
            }
            default: {
                raiz.addView(t("Tienda La Esquina", 22));
                LinearLayout cuerpo = new LinearLayout(this);
                cuerpo.setOrientation(LinearLayout.VERTICAL);
                cuerpo.addView(t("Ofertas de la semana para toda la familia, con envío gratis desde dos productos.", 17));
                cuerpo.addView(t("Arroz Diana 500 g", 17));
                cuerpo.addView(t("$ 3.200", 17));
                cuerpo.addView(t("Aceite Premier 1 litro", 17));
                cuerpo.addView(t("$ 12.900", 17));
                cuerpo.addView(t("Panela de la casa 1 kilo", 17));
                cuerpo.addView(t("$ 4.500", 17));
                cuerpo.addView(t("Llegan mañana entre las 8 y las 12 si pides antes de las 6 de la tarde.", 17));
                cuerpo.addView(t("Los precios pueden cambiar sin aviso. Revisa tu pedido antes de pagar.", 17));
                Button a = new Button(this); a.setText("Agregar al carrito"); cuerpo.addView(a);
                Button pa = new Button(this); pa.setText("Pagar"); cuerpo.addView(pa);
                ScrollView sv = new ScrollView(this);
                sv.addView(cuerpo);
                raiz.addView(sv, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1));
                LinearLayout abajo = new LinearLayout(this);
                for (String n : new String[] { "Inicio", "Buscar", "Carrito", "Perfil" }) { TextView x = t(n, 13); x.setClickable(true); abajo.addView(x, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1)); }
                raiz.addView(abajo);
                if ("aviso".equals(modo)) raiz.post(() -> new AlertDialog.Builder(this).setTitle("¿Eliminar del carrito?").setMessage("Se quitará el aceite de tu pedido.").setPositiveButton("Eliminar", null).setNegativeButton("Cancelar", null).show());
            }
        }
        setContentView(raiz);
    }

    /** 0.7, lámina 16: la pantalla de perfil del dibujo, con «Editar», la foto, una clave y un botón sin nombre. Dice qué tocaron y dónde quedó cada cosa. */
    private android.widget.FrameLayout hoja; private float u; private boolean editando;
    private void perfil() {
        u = getResources().getDisplayMetrics().widthPixels / 390f; getWindow().setFlags(android.view.WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS, android.view.WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS); getWindow().setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN);
        hoja = new android.widget.FrameLayout(this); hoja.setBackgroundColor(0xFFEDEDEA); setContentView(hoja); pintar();
    }
    private void pintar() {
        hoja.removeAllViews(); pon(null, "", null, 0, 0, 390, 104, 0, 0xFFD9D9D5); setTitle(editando ? "Editar perfil" : "Tu perfil");
        pon("titulo", editando ? "Editar perfil" : "Tu perfil", null, 24, 46, 200, 40, 0, 0); pon("editar", editando ? "Guardar" : "Editar", null, 276, 50, 90, 34, 17, 0xFFFFFFFF);
        pon("foto", "", "Tu foto", 139, 140, 112, 112, 56, 0xFFD0D0CB); pon("nombre", "Daniel", null, 95, 262, 200, 28, 0, 0);
        pon("fila1", "Nombre", null, 24, 310, 342, 60, 18, 0xFFFFFFFF);
        if (editando) { android.widget.EditText e = new android.widget.EditText(this); e.setHint("Contraseña"); e.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD); e.setBackground(fondo(18, 0xFFFFFFFF)); e.setPadding(px(22), 0, px(22), 0); e.setTextColor(0xFF333333); e.setHintTextColor(0xFF777777); hoja.addView(e, en(24, 386, 342, 60)); pon("x", "", "", 24, 462, 342, 60, 18, 0xFFFFFFFF); }
        else { pon("fila2", "Correo", null, 24, 386, 342, 60, 18, 0xFFFFFFFF); pon("fila3", "Teléfono", null, 24, 462, 342, 60, 18, 0xFFFFFFFF); }
        hoja.post(() -> { for (int i = 0; i < hoja.getChildCount(); i++) { android.view.View v = hoja.getChildAt(i); int[] p = new int[2]; v.getLocationOnScreen(p); if (v.getTag() != null) Log.i("ManosNexa", "prueba: PERFIL " + v.getTag() + " en " + (p[0] + v.getWidth() / 2) + "," + (p[1] + v.getHeight() / 2)); } });
    }
    private android.graphics.drawable.GradientDrawable fondo(float r, int c) { android.graphics.drawable.GradientDrawable g = new android.graphics.drawable.GradientDrawable(); g.setColor(c); g.setCornerRadius(r * u); return g; }
    private android.widget.FrameLayout.LayoutParams en(float x, float y, float w, float h) { android.widget.FrameLayout.LayoutParams l = new android.widget.FrameLayout.LayoutParams((int) (w * u), (int) (h * u)); l.leftMargin = (int) (x * u); l.topMargin = (int) (y * u); return l; }
    private void pon(String id, String s, String d, float x, float y, float w, float h, float r, int c) {
        TextView v = new TextView(this); v.setText(s); v.setContentDescription(d == null || d.isEmpty() ? null : d); v.setTag(id); v.setTextColor(0xFF333333); v.setTextSize(16); v.setGravity(id != null && id.startsWith("fila") || "titulo".equals(id) ? Gravity.CENTER_VERTICAL : Gravity.CENTER); if (id != null && id.startsWith("fila")) v.setPadding(px(22), 0, 0, 0); if (c != 0) v.setBackground(fondo(r, c));
        if (id != null && !id.equals("titulo") && !id.equals("nombre")) v.setOnClickListener(q -> { Log.i("ManosNexa", "prueba: PERFIL tocaron " + id); if (id.equals("editar") && !editando) { editando = true; pintar(); } });
        hoja.addView(v, en(x, y, w, h));
    }

    @Override protected void onResume() { super.onResume(); ManosNexa.pruebaAjena = true; }
    @Override protected void onPause() { ManosNexa.pruebaAjena = false; super.onPause(); }
}
