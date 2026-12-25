package com.lurveta.nexa;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 0.6.4: una WhatsApp de mentira más parecida a la de verdad, solo en la versión de prueba, para probar audios y lectura sin
 * notificación: lista de chats con lupa (que también busca en los archivados), chats largos con letreros de día («AYER»,
 * «HOY») que hay que subir para llegar a lo viejo, audios con su botón «Reproducir» (o «Descargar» si no está bajado),
 * mensajes borrados, un grupo con el nombre de quien escribe, y la misma «Mamita» en WhatsApp y en WhatsApp Business con
 * cosas distintas. Los ids son los de WhatsApp (message_text, control_btn, duration, conversation_row_date_divider…).
 * Todo es inventado. Lo que pasa queda en el registro como «prueba: WAREAL …», que es lo que leen las pruebas.
 */
public class WhatsReal extends Activity {
    private static final String TAG = "ManosNexa";

    /** Un mensaje: «>» de la otra persona, «<» suyo; «a:id:0:05» audio, «d:id:0:08» audio sin descargar, «#AYER» letrero. */
    private static final Map<String, String[]> CHATS = new LinkedHashMap<>();
    private static final List<String> ARCHIVADOS = new ArrayList<>();
    static {
        CHATS.put("com.whatsapp|Mamita", new String[] {
            "#AYER", ">Mañana hay almuerzo en la casa", ">a:a1:0:12", "<Listo, allá estaré", ">¿Llevas el postre?", "<Sí, llevo torta",
            ">Qué rico", ">Dile a tu hermana", "<Ya le dije", ">Bueno mijo", "#HOY", "<a:mio:0:09", ">Buenos días", ">¿Cómo amaneciste?",
            "<Bien, ¿y tú?", ">Bien gracias a Dios", ">Ya casi salgo", ">Voy en el bus", ">a:a2:0:04", "<Ya voy", ">Nexa apaga el celular",
            ">a:a3:0:05", ">a:a4:0:06" });
        CHATS.put("com.whatsapp|Familia", new String[] { "#HOY", ">Lauris:Yo llevo el pan", ">Tío Beto:a:f1:0:07", "<Yo llevo la gaseosa", ">Lauris:a:f2:0:03" });
        CHATS.put("com.whatsapp|Nati", new String[] { "#HOY", ">¿Vienes hoy?", ">d:n1:0:08", ">Se eliminó este mensaje" });
        CHATS.put("com.whatsapp|Don Julio", new String[] { "#HOY", ">El carro ya está listo" });
        CHATS.put("com.whatsapp|Tienda La Esquina", new String[] { "#AYER", ">Llegó el pedido" });
        CHATS.put("com.whatsapp|Profe Clara", new String[] { "#AYER", ">Mañana no hay clase" });
        CHATS.put("com.whatsapp|Primo Andrés", new String[] { "#AYER", ">¿Jugamos el sábado?" });
        CHATS.put("com.whatsapp|Gimnasio Fuerte", new String[] { "#AYER", ">Tu mensualidad vence pronto" });
        CHATS.put("com.whatsapp|Doña Rosa", new String[] { "#AYER", ">Gracias vecino" });
        CHATS.put("com.whatsapp|Taller Moto", new String[] { "#AYER", ">Ya tenemos el repuesto" });
        CHATS.put("com.whatsapp|Grupo Fútbol", new String[] { "#AYER", ">Pacho:Partido a las 8" });
        CHATS.put("com.whatsapp|Papi", new String[] { "#AYER", ">a:p1:0:10", ">Llámame cuando puedas" });
        ARCHIVADOS.add("com.whatsapp|Papi");
        CHATS.put("com.whatsapp.w4b|Mamita", new String[] { "#HOY", ">Hola, soy tu mamá en Business", ">a:b1:0:03" });
        CHATS.put("com.whatsapp.w4b|Cliente Rosa", new String[] { "#HOY", ">¿Tienen la talla M?", ">a:r1:0:04" });
    }
    static final java.util.Set<String> descargados = new java.util.HashSet<>();
    static volatile boolean sigueSolo = true;          // como WhatsApp: al terminar un audio, sigue solo con el siguiente

    private String app = "com.whatsapp";
    private LinearLayout raiz;
    private final List<Object[]> audios = new ArrayList<>();      // { id, botón, segundos } del chat abierto, en orden

    private int px(float v) { return (int) (v * getResources().getDisplayMetrics().density); }

    private TextView texto(String t, float tam, int color) {
        TextView v = new TextView(this);
        v.setText(t); v.setTextSize(tam); v.setTextColor(color);
        v.setPadding(px(14), px(10), px(14), px(10));
        return v;
    }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        raiz = new LinearLayout(this);
        raiz.setOrientation(LinearLayout.VERTICAL);
        raiz.setBackgroundColor(0xFF0B141A);
        raiz.setPadding(0, px(32), 0, px(16));
        setContentView(raiz);
        abrir(getIntent());
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); abrir(i); }
    @Override protected void onResume() { super.onResume(); ManosNexa.pruebaWa = true; ManosNexa.pruebaWaPaquete = app; }
    @Override protected void onPause() { ManosNexa.pruebaWa = false; ManosNexa.pruebaWaPaquete = null; super.onPause(); }

    private boolean enChat;
    @Override public void onBackPressed() { if (enChat) lista(); else super.onBackPressed(); }

    private void abrir(Intent i) {
        if (i == null) return;
        if (i.hasExtra("app")) app = i.getStringExtra("app");
        ManosNexa.pruebaWaPaquete = app;
        String c = i.getStringExtra("contacto");
        if (c != null && CHATS.containsKey(app + "|" + c)) { Log.i(TAG, "prueba: WAREAL abre el chat de " + c + " por su número (" + corta() + ")"); chat(c); }
        else lista();
    }

    private String corta() { return app.endsWith("w4b") ? "business" : "whatsapp"; }

    private void lista() {
        enChat = false;
        raiz.removeAllViews();
        Log.i(TAG, "prueba: WAREAL lista de chats (" + corta() + ")");
        LinearLayout barra = new LinearLayout(this);
        barra.addView(texto(app.endsWith("w4b") ? "WhatsApp Business" : "WhatsApp", 22, Color.WHITE), new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
        ImageView lupa = new ImageView(this);
        lupa.setId(R.id.menuitem_search);
        lupa.setContentDescription("Buscar");
        lupa.setBackgroundColor(0xFF2A3942);
        lupa.setClickable(true);
        lupa.setOnClickListener(v -> buscar());
        barra.addView(lupa, new LinearLayout.LayoutParams(px(44), px(44)));
        raiz.addView(barra);
        LinearLayout filas = new LinearLayout(this);
        filas.setOrientation(LinearLayout.VERTICAL);
        TextView arch = texto("Archivados", 15, 0xFF8696A0);
        arch.setId(R.id.archived_row);
        filas.addView(arch);
        for (String k : CHATS.keySet()) if (k.startsWith(app + "|") && !ARCHIVADOS.contains(k)) filas.addView(fila(k.substring(app.length() + 1)));
        ScrollView sv = new ScrollView(this);
        sv.addView(filas);
        raiz.addView(sv, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1));
        LinearLayout abajo = new LinearLayout(this);
        for (String n : new String[] { "Chats", "Novedades", "Comunidades", "Llamadas" }) { TextView t = texto(n, 13, n.equals("Chats") ? 0xFF25D366 : Color.WHITE); t.setSelected(n.equals("Chats")); abajo.addView(t, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1)); }
        raiz.addView(abajo);
    }

    private View fila(String nombre) {
        LinearLayout f = new LinearLayout(this);
        f.setOrientation(LinearLayout.VERTICAL);
        f.setClickable(true);
        f.setPadding(0, px(6), 0, px(6));
        TextView t = texto(nombre, 18, Color.WHITE);
        t.setId(R.id.conversations_row_contact_name);
        f.addView(t);
        String[] h = CHATS.get(app + "|" + nombre);
        String ult = h[h.length - 1];
        TextView p = texto(ult.contains("a:") || ult.contains("d:") ? "🎤 Mensaje de voz" : ult.replaceAll("^[<>]", "").replaceAll("^[^:]+:", ""), 14, 0xFF8696A0);
        p.setId(R.id.single_msg_tv);
        f.addView(p);
        f.setOnClickListener(v -> chat(nombre));
        return f;
    }

    private void buscar() {
        raiz.removeAllViews();
        Log.i(TAG, "prueba: WAREAL busca (" + corta() + ")");
        EditText e = new EditText(this);
        e.setId(R.id.search_input);
        e.setHint("Buscar…");
        e.setTextColor(Color.WHITE);
        e.setHintTextColor(0xFF8696A0);
        raiz.addView(e);
        LinearLayout res = new LinearLayout(this);
        res.setOrientation(LinearLayout.VERTICAL);
        raiz.addView(res, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1));
        e.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) {}
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) {}
            @Override public void afterTextChanged(Editable s) {
                res.removeAllViews();
                String q = Parecido.llano(s.toString());
                if (q.isEmpty()) return;
                // Como WhatsApp: también encuentra los chats archivados
                for (String k : CHATS.keySet()) if (k.startsWith(app + "|") && Parecido.llano(k.substring(app.length() + 1)).contains(q)) res.addView(fila(k.substring(app.length() + 1)));
            }
        });
    }

    private void chat(String nombre) {
        enChat = true;
        raiz.removeAllViews();
        audios.clear();
        Log.i(TAG, "prueba: WAREAL ABIERTO chat de " + nombre + " (" + corta() + ")");
        String[] h = CHATS.get(app + "|" + nombre);
        boolean grupo = false;
        for (String m : h) grupo |= m.matches("^>[^:<>]{2,}:(?!\\d).*");
        TextView titulo = texto(nombre, 20, Color.WHITE);
        titulo.setId(R.id.conversation_contact_name);
        raiz.addView(titulo);
        if (grupo) { TextView st = texto("Lauris, Tío Beto, Tú", 13, 0xFF8696A0); st.setId(R.id.conversation_contact_status); raiz.addView(st); }
        LinearLayout lista = new LinearLayout(this);
        lista.setOrientation(LinearLayout.VERTICAL);
        for (int k = 0; k < h.length; k++) { posicion = k; lista.addView(burbuja(nombre, h[k])); }
        final ScrollView sv = new ScrollView(this);
        sv.addView(lista);
        raiz.addView(sv, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1));
        sv.post(() -> sv.fullScroll(View.FOCUS_DOWN));
        LinearLayout abajo = new LinearLayout(this);
        EditText e = new EditText(this);
        e.setId(R.id.entry); e.setHint("Mensaje"); e.setTextColor(Color.WHITE); e.setHintTextColor(0xFF8696A0);
        abajo.addView(e, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
        ImageView env = new ImageView(this);
        env.setId(R.id.send); env.setContentDescription("Enviar"); env.setBackgroundColor(0xFF25D366); env.setClickable(true);
        env.setOnClickListener(v -> Log.i(TAG, "prueba: WAREAL ENVIADO «" + e.getText() + "» a " + nombre));
        abajo.addView(env, new LinearLayout.LayoutParams(px(48), px(48)));
        raiz.addView(abajo);
    }

    private int posicion;

    private View burbuja(String chat, String m) {
        if (m.startsWith("#")) {
            TextView d = texto(m.substring(1), 13, 0xFFD1D7DB);
            d.setId(R.id.conversation_row_date_divider);
            d.setGravity(Gravity.CENTER);
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            p.gravity = Gravity.CENTER_HORIZONTAL; p.setMargins(0, px(14), 0, px(14));
            d.setLayoutParams(p);
            return d;
        }
        boolean mia = m.startsWith("<");
        String cuerpo = m.substring(1), autor = null;
        java.util.regex.Matcher au = java.util.regex.Pattern.compile("^([^:]{2,}):(?!\\d)(.*)$").matcher(cuerpo);
        if (!mia && au.matches()) { autor = au.group(1); cuerpo = au.group(2); }
        LinearLayout fila = new LinearLayout(this);
        fila.setOrientation(LinearLayout.VERTICAL);
        fila.setBackgroundColor(mia ? 0xFF005C4B : 0xFF202C33);
        fila.setPadding(px(8), px(10), px(8), px(10));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams((int) (getResources().getDisplayMetrics().widthPixels * 0.62f), LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.gravity = mia ? Gravity.END : Gravity.START;
        lp.setMargins(px(10), px(12), px(10), px(12));
        fila.setLayoutParams(lp);
        if (autor != null) { TextView a = texto("~ " + autor, 13, 0xFF53BDEB); a.setId(R.id.name_in_group_tv); fila.addView(a); }
        java.util.regex.Matcher x = java.util.regex.Pattern.compile("^([ad]):(\\w+):(\\d+:\\d{2})$").matcher(cuerpo);
        if (x.matches()) {
            final String id = x.group(2), dur = x.group(3);
            final int seg = Integer.parseInt(dur.split(":")[0]) * 60 + Integer.parseInt(dur.split(":")[1]);
            boolean bajado = x.group(1).equals("a") || descargados.contains(id);
            LinearLayout r = new LinearLayout(this);
            final ImageView btn = new ImageView(this);
            btn.setId(R.id.control_btn);
            btn.setContentDescription(bajado ? "Reproducir" : "Descargar");
            btn.setBackgroundColor(0xFF2A3942);
            btn.setClickable(true);
            final Object[] este = { id, btn, seg, posicion };
            if (!mia) audios.add(este);
            btn.setOnClickListener(v -> tocarAudio(chat, este));
            r.addView(btn, new LinearLayout.LayoutParams(px(44), px(44)));
            SeekBar sb = new SeekBar(this);
            sb.setId(R.id.audio_seekbar);
            r.addView(sb, new LinearLayout.LayoutParams(0, px(44), 1));
            TextView d = texto(dur, 12, 0xFF8696A0);
            d.setId(R.id.duration);
            r.addView(d);
            fila.addView(r);
        } else {
            TextView t = texto(cuerpo, 17, Color.WHITE);
            t.setId(R.id.message_text);
            fila.addView(t);
        }
        TextView hora = texto(mia ? "10:" + (10 + (Math.abs(m.hashCode()) % 49)) : "9:" + (10 + (Math.abs(m.hashCode()) % 49)), 11, 0xFF8696A0);
        hora.setId(R.id.date);
        fila.addView(hora);
        if (mia) { ImageView st = new ImageView(this); st.setId(R.id.status); st.setContentDescription("Leído"); fila.addView(st, new LinearLayout.LayoutParams(px(16), px(16))); }
        return fila;
    }

    private void tocarAudio(String chat, Object[] a) {
        final String id = (String) a[0];
        final ImageView btn = (ImageView) a[1];
        final int seg = (Integer) a[2];
        String d = String.valueOf(btn.getContentDescription());
        if (d.equals("Descargar")) {
            Log.i(TAG, "prueba: WAREAL DESCARGA el audio " + id + " de " + chat);
            btn.setContentDescription("Descargando");
            btn.postDelayed(() -> { descargados.add(id); btn.setContentDescription("Reproducir"); Log.i(TAG, "prueba: WAREAL DESCARGADO el audio " + id); }, 2500);
            return;
        }
        if (d.equals("Pausar")) { btn.setContentDescription("Reproducir"); Log.i(TAG, "prueba: WAREAL PAUSA el audio " + id + " de " + chat); return; }
        sonar(chat, a);
    }

    private void sonar(String chat, Object[] a) {
        final String id = (String) a[0];
        final ImageView btn = (ImageView) a[1];
        final int seg = (Integer) a[2];
        Log.i(TAG, "prueba: WAREAL REPRODUCE el audio " + id + " de " + chat + " (" + corta() + ")");
        btn.setContentDescription("Pausar");
        btn.postDelayed(() -> {
            if (!"Pausar".contentEquals(btn.getContentDescription())) return;
            btn.setContentDescription("Reproducir");
            Log.i(TAG, "prueba: WAREAL TERMINA el audio " + id);
            // Como WhatsApp: el audio que sigue de la misma persona arranca solo
            int k = audios.indexOf(a);
            if (sigueSolo && k >= 0 && k + 1 < audios.size() && (Integer) audios.get(k + 1)[3] == (Integer) a[3] + 1) {
                Object[] sig = audios.get(k + 1);
                if ("Reproducir".contentEquals(((ImageView) sig[1]).getContentDescription())) sonar(chat, sig);
            }
        }, seg * 1000L);
    }
}
