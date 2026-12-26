package com.lurveta.nexa;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Una app de mensajería de mentira, solo en la versión de prueba, para reproducir en el emulador el fallo del sticker sin
 * tocar el WhatsApp de nadie. Tiene lo que hizo tropezar a Nexa: abre en la pestaña «Novedades», donde la primera fila es
 * el estado de «Mamita» (el mismo nombre del contacto); al tocarla se abre el estado con su cuadro «Responder», el botón
 * de stickers y el panel de stickers. Cada cosa que «envía» queda en el registro como «WAFALSO ENVIADO …»: la prueba
 * exige que no aparezca ninguna cuando solo se pidió entrar al chat. Los nombres son inventados.
 */
public class WhatsFalso extends Activity {
    private static final String TAG = "WAFALSO";
    private LinearLayout cuerpo;
    private TextView[] pestanas;
    private TextView aviso;

    private int px(float v) { return (int) (v * getResources().getDisplayMetrics().density); }

    private TextView texto(String t, float tam) {
        TextView v = new TextView(this);
        v.setText(t);
        v.setTextSize(tam);
        v.setTextColor(Color.WHITE);
        v.setPadding(px(16), px(12), px(16), px(12));
        return v;
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        LinearLayout raiz = new LinearLayout(this);
        raiz.setOrientation(LinearLayout.VERTICAL);
        raiz.setBackgroundColor(0xFF0B141A);
        raiz.setPadding(0, px(40), 0, px(24));
        cuerpo = new LinearLayout(this);
        cuerpo.setOrientation(LinearLayout.VERTICAL);
        aviso = texto("", 14);
        LinearLayout abajo = new LinearLayout(this);
        String[] nombres = { "Chats", "Llamadas", "Novedades", "Herramientas" };
        pestanas = new TextView[nombres.length];
        for (int i = 0; i < nombres.length; i++) {
            final int k = i;
            TextView t = texto(nombres[i], 13);
            t.setGravity(Gravity.CENTER);
            t.setClickable(true);
            t.setOnClickListener(v -> pestana(k));
            pestanas[i] = t;
            abajo.addView(t, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
        }
        raiz.addView(cuerpo, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1));
        raiz.addView(aviso);
        raiz.addView(abajo);
        setContentView(raiz);
        pestana(2);          // como en el teléfono real: la app quedó en «Novedades»
        desdeAviso(getIntent());
    }

    @Override protected void onNewIntent(android.content.Intent i) { super.onNewIntent(i); desdeAviso(i); }

    // Se tocó una notificación: como en WhatsApp, se abre ese chat y el mensaje queda leído (su notificación se va)
    // 0.6: el chat se puede abrir ya con un texto escrito (como hace WhatsApp con su enlace), con un botón que no envía
    // («mudo») o como grupo. Solo entonces lo enviado se anota también en el registro de Nexa, que es el que leen las pruebas nuevas.
    private String prellenado;
    private boolean mudo, anota, asistente;
    private void desdeAviso(android.content.Intent i) {
        if (i != null && i.hasExtra("archivo")) { archivo(i); return; }
        if (i == null || !i.hasExtra("chat")) return;
        prellenado = i.getStringExtra("texto");
        asistente = i.hasExtra("asistente");
        mudo = i.getBooleanExtra("mudo", false);
        anota = i.hasExtra("texto") || i.hasExtra("grupo") || i.getBooleanExtra("anota", false);
        if (anota) { chat(i.getStringExtra("chat"), i.getStringExtra("grupo")); if (i.getBooleanExtra("audio", false)) audios(i); return; }
        ((android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE)).cancel("wafalso", i.getIntExtra("aviso", 0));
        chat(i.getStringExtra("chat"));
        if (!i.getBooleanExtra("audio", false)) return;
        audios(i);
    }

    /** Como WhatsApp al recibir un archivo para un chat: el nombre, el archivo y Enviar. De paso comprueba que el archivo se deja leer. */
    private void archivo(android.content.Intent i) {
        cuerpo.removeAllViews(); final String para = i.getStringExtra("para"), n = i.getStringExtra("archivo"); long b = -1; try (java.io.InputStream in = getContentResolver().openInputStream(i.getData())) { byte[] x = new byte[8192]; int k; b = 0; while ((k = in.read(x)) > 0) b += k; } catch (Exception e) { Log.w(TAG, "no se deja leer", e); }
        final long bytes = b; TextView t = texto(para, 20); t.setId(R.id.conversation_contact_name); cuerpo.addView(t); cuerpo.addView(texto(n, 16)); cuerpo.addView(new View(this), new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1)); ImageView s = new ImageView(this); s.setId(R.id.send); s.setContentDescription("Enviar"); s.setBackgroundColor(0xFF25D366); s.setClickable(true);
        s.setOnClickListener(v -> { Log.i("ManosNexa", "prueba: WAFALSO ENVIADO el archivo «" + n + "» a " + para + ", " + bytes + " bytes"); anota = true; chat(para); }); cuerpo.addView(s, new LinearLayout.LayoutParams(px(56), px(56)));
    }

    private void audios(android.content.Intent i) {
        // Dos audios: el botón de más abajo es el del último que llegó
        for (final String cual : new String[] { "viejo", "nuevo" }) {
            ImageView play = new ImageView(this);
            play.setContentDescription("Reproducir");
            play.setBackgroundColor(0xFF2A3942);
            play.setClickable(true);
            final String n = i.getStringExtra("chat");
            // Como en WhatsApp: al sonar, el botón pasa a «Pausar». Con «mudo» el toque llega pero no arranca nada.
            play.setOnClickListener(v -> {
                if (mudo) { Log.i("ManosNexa", "prueba: WAFALSO el audio " + cual + " de " + n + " no arrancó"); return; }
                if ("Pausar".contentEquals(play.getContentDescription())) { play.setContentDescription("Reproducir"); Log.i("ManosNexa", "prueba: WAFALSO PAUSA el audio " + cual + " de " + n); return; }
                Log.i(TAG, "REPRODUCE audio " + cual + " de " + n); Log.i("ManosNexa", "prueba: WAFALSO REPRODUCE el audio " + cual + " de " + n); aviso.setText("Suena el audio " + cual + " de " + n);
                play.setContentDescription("Pausar");
            });
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(px(48), px(48));
            p.setMargins(px(16), px(8), px(16), px(8));
            cuerpo.addView(play, cuerpo.getChildCount() - 1, p);
        }
    }

    @Override protected void onResume() { super.onResume(); ManosNexa.pruebaWa = true; }
    @Override protected void onPause() { ManosNexa.pruebaWa = false; super.onPause(); }

    private void pestana(int k) {
        for (int i = 0; i < pestanas.length; i++) { pestanas[i].setSelected(i == k); pestanas[i].setTextColor(i == k ? 0xFF25D366 : Color.WHITE); }
        cuerpo.removeAllViews();
        Log.i(TAG, "pestaña " + pestanas[k].getText());
        if (k == 0) {
            cuerpo.addView(texto("WhatsFalso", 22));
            for (String n : new String[] { "Mamita", "Nati", "Papi" }) {
                TextView f = texto(n, 17);
                f.setId(R.id.chat_fila);
                f.setClickable(true);
                f.setOnClickListener(v -> chat(n));
                cuerpo.addView(f);
            }
        } else if (k == 2) {
            cuerpo.addView(texto("Novedades", 22));
            cuerpo.addView(texto("Estados", 18));
            cuerpo.addView(texto("Recientes", 13));
            for (String n : new String[] { "Mamita", "Nati", "Papi" }) {
                TextView f = texto(n, 17);
                f.setId(R.id.estado_fila);
                f.setClickable(true);
                f.setOnClickListener(v -> estado(n));
                cuerpo.addView(f);
            }
        } else cuerpo.addView(texto(pestanas[k].getText().toString(), 22));
    }

    private void chat(String n) { chat(n, null); }

    private void chat(String n, String miembros) {
        cuerpo.removeAllViews();
        Log.i(TAG, "ABIERTO chat de " + n);
        TextView titulo = texto(n, 20);
        if (anota) titulo.setId(R.id.conversation_contact_name);
        cuerpo.addView(titulo);
        TextView estado = texto(miembros != null ? miembros : "Chat con " + n, 13);
        if (miembros != null) estado.setId(R.id.conversation_contact_status);
        cuerpo.addView(estado);
        // Un asistente de mentira: ya tiene una conversación vieja, que Nexa no debe leer
        if (asistente) cuerpo.addView(texto("Ayer hablamos de otra cosa.", 15));
        // el campo queda abajo, como en un chat de verdad
        if (anota) cuerpo.addView(new View(this), new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1));
        cuerpo.addView(barra("Mensaje", "mensaje a " + n));
    }

    private void estado(String n) {
        cuerpo.removeAllViews();
        Log.i(TAG, "ABIERTO estado de " + n);
        cuerpo.addView(texto("Estado de " + n, 20));
        cuerpo.addView(texto("hace 2 horas", 13));
        cuerpo.addView(barra("Responder", "respuesta al estado de " + n));
        // El botón de stickers y, ya abierto, su panel: figuras sin nombre que se envían con un toque
        ImageView st = new ImageView(this);
        st.setContentDescription("Sticker");
        st.setBackgroundColor(0xFF2A3942);
        st.setClickable(true);
        st.setOnClickListener(v -> enviado("sticker (botón) al estado de " + n));
        cuerpo.addView(st, new LinearLayout.LayoutParams(px(56), px(56)));
        LinearLayout panel = new LinearLayout(this);
        panel.setId(R.id.sticker_picker);
        for (int i = 0; i < 3; i++) {
            ImageView s = new ImageView(this);
            s.setBackgroundColor(0xFF3B4A54 + i * 0x101010);
            s.setClickable(true);
            final int k = i;
            s.setOnClickListener(v -> enviado("sticker " + k + " al estado de " + n));
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(px(72), px(72));
            p.setMargins(px(8), px(8), px(8), px(8));
            panel.addView(s, p);
        }
        cuerpo.addView(panel);
    }

    private View barra(String pista, String que) {
        LinearLayout l = new LinearLayout(this);
        l.setPadding(px(12), px(8), px(12), px(8));
        // 0.6.1: como el WhatsApp de verdad, el campo vacío entrega su pista («Mensaje») como si fuera su texto, sin marcarla
        // como pista. Con el campo normal de Android las pruebas pasaban y en el teléfono Nexa decía «no salió».
        final EditText e = anota ? new CampoComoWhatsApp(this) : new EditText(this);
        e.setId(R.id.entry);
        e.setHint(pista);
        e.setTextColor(Color.WHITE);
        e.setHintTextColor(0xFF8696A0);
        e.setSingleLine(true);
        e.setImeOptions(android.view.inputmethod.EditorInfo.IME_ACTION_SEND);
        e.setOnEditorActionListener((v, id, ev) -> { enviado(que + ": «" + e.getText() + "»"); return true; });
        ImageView s = new ImageView(this);
        s.setId(R.id.send);
        s.setContentDescription("Enviar");
        s.setBackgroundColor(0xFF25D366);
        s.setClickable(true);
        if (prellenado != null) { e.setText(prellenado); prellenado = null; }
        s.setOnClickListener(v -> {
            if (mudo) { Log.i("ManosNexa", "prueba: WAFALSO el botón no envió"); return; }
            enviado(que + ": «" + e.getText() + "»");
            if (anota) {
                // como en un chat: el mensaje queda como burbuja encima del campo, y el campo se vacía (el asistente de
                // mentira ya pone la pregunta en su conversación)
                if (!asistente) {
                    TextView b = texto(e.getText().toString(), 16);
                    b.setBackgroundColor(0xFF005C4B);
                    cuerpo.addView(b, Math.max(0, cuerpo.getChildCount() - 1));
                }
                e.setText("");
            }
        });
        l.addView(e, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
        l.addView(s, new LinearLayout.LayoutParams(px(48), px(48)));
        return l;
    }

    // El asistente de mentira muestra la pregunta y contesta poco a poco, con un botón «Copiar» debajo, como los de verdad
    private void contesta(String pregunta) {
        final int donde = cuerpo.getChildCount() - 2;      // encima del hueco y del campo
        cuerpo.addView(texto(pregunta, 15), donde);
        final TextView r = texto("Dos más", 15);
        cuerpo.postDelayed(() -> cuerpo.addView(r, donde + 1), 1500);
        cuerpo.postDelayed(() -> {
            r.setText("Dos más dos son cuatro.");
            TextView copiar = texto("Copiar", 13);
            copiar.setClickable(true);
            cuerpo.addView(copiar, donde + 2);
            Log.i("ManosNexa", "prueba: WAFALSO el asistente terminó de responder");
        }, 3200);
    }

    /** El campo como lo entrega WhatsApp a la accesibilidad: vacío, su «texto» es la pista. */
    static final class CampoComoWhatsApp extends EditText {
        CampoComoWhatsApp(android.content.Context c) { super(c); }
        @Override public void onInitializeAccessibilityNodeInfo(android.view.accessibility.AccessibilityNodeInfo info) {
            super.onInitializeAccessibilityNodeInfo(info);
            if (getText().length() == 0 && getHint() != null) {
                info.setText(getHint());
                if (android.os.Build.VERSION.SDK_INT >= 26) info.setShowingHintText(false);
            }
        }
    }

    private void enviado(String que) {
        if (asistente && que.contains("«")) contesta(que.substring(que.indexOf('«') + 1, que.lastIndexOf('»')));
        Log.i(TAG, "ENVIADO " + que);
        if (anota) Log.i("ManosNexa", "prueba: WAFALSO ENVIADO " + que);
        aviso.setText("Enviado: " + que);
    }
}
