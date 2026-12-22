package com.lurveta.nexa;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.os.SystemClock;
import android.util.DisplayMetrics;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.Normalizer;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

// Las «manos» de Nexa: un servicio de accesibilidad que lee lo que hay en pantalla y actúa en cualquier app
// (tocar, escribir, deslizar, atrás, inicio, abrir apps). Solo existe si el dueño del teléfono lo enciende en
// Ajustes → Accesibilidad, y se apaga ahí mismo.
//
// Dos formas de usarlas, las dos las arranca la persona desde la app (el servidor no puede empezar nada solo):
//   · ordenar(pasos): órdenes directas que la interfaz ya entendió («abre WhatsApp, toca Buscar…»). No sale nada del teléfono.
//   · encargar(tarea): Nexa piensa los pasos. En cada paso se manda a POST /nexus/manos lo que hay en pantalla
//     (textos y botones, no imágenes) y el servidor responde la siguiente acción. Contrato en el README.
//
// Fase de prueba, por decisión del dueño: sin lista de apps vetadas ni confirmación por paso. Lo único fijo es
// la burbuja con «Parar» mientras trabaja. Los límites se ponen antes de publicarla.
public class ManosNexa extends AccessibilityService {
    interface Oyente {
        void paso(String texto);
        void fin(JSONObject resultado);
    }

    private static final String TAG = "ManosNexa";
    private static final int MAX_PASOS = 40;
    static volatile ManosNexa viva;
    static volatile Oyente oyente;
    static volatile String ultimo = "";          // resultado de la última tarea, por si la interfaz estaba dormida

    private final Handler ui = new Handler(Looper.getMainLooper());
    private HandlerThread hilo;
    private Handler trabajo;
    private volatile boolean parar, ocupado;
    private volatile long ultimoEvento;
    private View burbuja;
    private TextView burbujaTexto;

    // ── Vida del servicio ───────────────────────────────────────────────────────
    @Override
    protected void onServiceConnected() {
        hilo = new HandlerThread("nexa-manos");
        hilo.start();
        trabajo = new Handler(hilo.getLooper());
        viva = this;
        Log.i(TAG, "encendidas");
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent e) {
        ultimoEvento = SystemClock.uptimeMillis();
    }

    @Override
    public void onInterrupt() {
        parar = true;
    }

    @Override
    public boolean onUnbind(Intent i) {
        apagar();
        return super.onUnbind(i);
    }

    @Override
    public void onDestroy() {
        apagar();
        super.onDestroy();
    }

    private void apagar() {
        parar = true;
        if (viva == this) viva = null;
        quitarBurbuja();
        if (hilo != null) { hilo.quitSafely(); hilo = null; }
        Log.i(TAG, "apagadas");
    }

    boolean ocupado() { return ocupado; }

    void parar() { parar = true; }

    // ── Entradas ────────────────────────────────────────────────────────────────
    /** Órdenes directas: [{ tipo, texto?, app?, direccion?, ms? }]. */
    boolean ordenar(final String pasosJson) {
        if (ocupado || trabajo == null) return false;
        final JSONArray pasos;
        try { pasos = new JSONArray(pasosJson); } catch (Exception e) { return false; }
        if (pasos.length() == 0) return false;
        empezar();
        trabajo.post(() -> {
            JSONArray hechos = new JSONArray();
            boolean bien = true;
            String mensaje = "";
            try {
                for (int i = 0; i < pasos.length() && bien; i++) {
                    if (parar) { bien = false; mensaje = "Lo paraste."; break; }
                    JSONObject a = pasos.optJSONObject(i);
                    if (a == null) continue;
                    if (i > 0) quieto(2500);
                    Hecho h = hacer(a, null, true);
                    hechos.put(h.json());
                    burbuja(h.texto);
                    bien = h.ok;
                }
            } catch (Exception e) {
                bien = false; mensaje = "Algo falló al usar el teléfono.";
                Log.w(TAG, "fallo", e);
            }
            terminar(bien, "", mensaje, hechos);
        });
        return true;
    }

    /** Tarea en lenguaje natural: Nexa decide cada paso en el servidor. */
    boolean encargar(final String tarea) {
        if (ocupado || trabajo == null || tarea == null || tarea.trim().isEmpty()) return false;
        empezar();
        trabajo.post(() -> {
            JSONArray hechos = new JSONArray();
            boolean bien = false;
            String codigo = "", mensaje = "";
            try {
                for (int paso = 0; paso < MAX_PASOS; paso++) {
                    if (parar) { mensaje = "Lo paraste."; break; }
                    if (paso > 0) quieto(2500);
                    List<Nodo> nodos = leer();
                    // En plena transición Android puede no dar nada: se espera un poco antes de preguntarle al cerebro
                    for (int k = 0; k < 6 && nodos.isEmpty() && !parar; k++) { dormir(400); nodos = leer(); }
                    JSONObject cuerpo = new JSONObject()
                        .put("tarea", tarea.trim())
                        .put("paso", paso)
                        .put("pantalla", pantalla(nodos))
                        .put("historial", ultimos(hechos, 12));
                    if (paso == 0) cuerpo.put("apps", apps());
                    Red.Respuesta r = Red.pedir(this, "POST", "/nexus/manos", cuerpo, 45000);
                    if (r.status == 404 || r.status == 405 || r.status == 501) { codigo = "SIN_CEREBRO"; break; }
                    if (r.status == 401) { codigo = "SESION"; break; }
                    if (r.status == 0) { codigo = "RED"; mensaje = "Sin conexión con Lurveta."; break; }
                    JSONObject a = r.json.optJSONObject("accion");
                    if (r.status >= 400 || a == null) {
                        codigo = r.json.optString("code", "ERROR");
                        mensaje = r.json.optString("error", "Nexa no pudo decidir el siguiente paso.");
                        break;
                    }
                    String tipo = a.optString("tipo");
                    if ("fin".equals(tipo)) { bien = true; mensaje = a.optString("mensaje"); break; }
                    if ("preguntar".equals(tipo)) { codigo = "PREGUNTA"; mensaje = a.optString("mensaje"); break; }
                    String nota = a.optString("nota");
                    if (!nota.isEmpty()) burbuja(nota);
                    Hecho h = hacer(a, nodos, false);
                    hechos.put(h.json());
                    if (nota.isEmpty()) burbuja(h.texto);
                    if (paso == MAX_PASOS - 1) mensaje = "Llegué al máximo de pasos sin terminar.";
                }
            } catch (Exception e) {
                mensaje = "Algo falló al usar el teléfono.";
                Log.w(TAG, "fallo", e);
            }
            terminar(bien, codigo, mensaje, hechos);
        });
        return true;
    }

    private void empezar() {
        ocupado = true;
        parar = false;
        ultimo = "";
        ui.post(() -> ponerBurbuja("Nexa está en ello…"));
    }

    private void terminar(boolean bien, String codigo, String mensaje, JSONArray hechos) {
        JSONObject r = new JSONObject();
        try { r.put("ok", bien).put("codigo", codigo).put("mensaje", mensaje == null ? "" : mensaje).put("pasos", hechos); } catch (Exception ignorada) { /* claves fijas */ }
        Log.i(TAG, "fin ok=" + bien + " codigo=" + codigo + " pasos=" + hechos.length());
        ultimo = r.toString();
        ocupado = false;
        ui.post(this::quitarBurbuja);
        Oyente o = oyente;
        if (o != null) o.fin(r);
    }

    private static JSONArray ultimos(JSONArray a, int n) {
        JSONArray out = new JSONArray();
        for (int i = Math.max(0, a.length() - n); i < a.length(); i++) out.put(a.opt(i));
        return out;
    }

    // ── Leer la pantalla ────────────────────────────────────────────────────────
    static final class Nodo {
        AccessibilityNodeInfo info;
        String texto = "", desc = "", clase = "";
        boolean clic, edita, desliza, marcado, clave;
        final Rect r = new Rect();
    }

    private static String s(CharSequence c) {
        return c == null ? "" : c.toString().trim();
    }

    private List<Nodo> leer() {
        List<Nodo> out = new ArrayList<>();
        AccessibilityNodeInfo raiz = getRootInActiveWindow();
        if (raiz == null) return out;
        ArrayDeque<AccessibilityNodeInfo> cola = new ArrayDeque<>();
        cola.add(raiz);
        int vistos = 0;
        while (!cola.isEmpty() && vistos < 3000) {
            AccessibilityNodeInfo n = cola.poll();
            vistos++;
            if (n == null) continue;
            for (int i = 0, c = n.getChildCount(); i < c; i++) {
                AccessibilityNodeInfo h = n.getChild(i);
                if (h != null) cola.add(h);
            }
            if (!n.isVisibleToUser()) continue;
            Nodo x = new Nodo();
            x.clave = n.isPassword();
            x.texto = x.clave ? "" : s(n.getText());
            x.desc = s(n.getContentDescription());
            x.clic = n.isClickable();
            x.edita = n.isEditable();
            x.desliza = n.isScrollable();
            x.marcado = n.isChecked() || n.isSelected();
            if (!(x.clic || x.edita || x.desliza || n.isCheckable() || !x.texto.isEmpty() || !x.desc.isEmpty())) continue;
            n.getBoundsInScreen(x.r);
            if (x.r.width() <= 0 || x.r.height() <= 0) continue;
            String cl = s(n.getClassName());
            x.clase = cl.substring(cl.lastIndexOf('.') + 1);
            x.info = n;
            out.add(x);
        }
        // Orden de lectura: de arriba abajo y de izquierda a derecha
        Collections.sort(out, (a, b) -> a.r.top != b.r.top ? Integer.compare(a.r.top, b.r.top) : Integer.compare(a.r.left, b.r.left));
        return out.size() > 300 ? new ArrayList<>(out.subList(0, 300)) : out;
    }

    private JSONObject pantalla(List<Nodo> nodos) throws Exception {
        AccessibilityNodeInfo raiz = getRootInActiveWindow();
        DisplayMetrics dm = getResources().getDisplayMetrics();
        JSONArray lista = new JSONArray();
        for (int i = 0; i < nodos.size(); i++) {
            Nodo n = nodos.get(i);
            JSONObject o = new JSONObject().put("i", i).put("c", n.clase);
            if (!n.texto.isEmpty()) o.put("t", corto(n.texto));
            if (!n.desc.isEmpty() && !n.desc.equals(n.texto)) o.put("d", corto(n.desc));
            if (n.clic) o.put("k", 1);
            if (n.edita) o.put("e", 1);
            if (n.desliza) o.put("s", 1);
            if (n.marcado) o.put("m", 1);
            if (n.clave) o.put("p", 1);
            o.put("r", new JSONArray().put(n.r.left).put(n.r.top).put(n.r.right).put(n.r.bottom));
            lista.put(o);
        }
        return new JSONObject()
            .put("paquete", raiz == null ? "" : s(raiz.getPackageName()))
            .put("ancho", dm.widthPixels).put("alto", dm.heightPixels)
            .put("android", Build.VERSION.SDK_INT)
            .put("nodos", lista);
    }

    private static String corto(String t) {
        return t.length() > 160 ? t.substring(0, 160) + "…" : t;
    }

    static String norma(String t) {
        return Normalizer.normalize(t == null ? "" : t, Normalizer.Form.NFD).replaceAll("\\p{M}+", "").toLowerCase().replaceAll("[\"'«»“”]", "").replaceAll("\\s+", " ").trim();
    }

    private Nodo buscar(List<Nodo> nodos, String texto, boolean soloEditables) {
        String q = norma(texto);
        if (q.isEmpty()) return null;
        Nodo mejor = null;
        int nota = 0;
        for (Nodo n : nodos) {
            if (soloEditables && !n.edita) continue;
            int p = Math.max(puntos(norma(n.texto), q), puntos(norma(n.desc), q));
            if (p == 0) continue;
            p = p * 2 + (n.clic ? 1 : 0);
            if (p > nota) { nota = p; mejor = n; }
        }
        return mejor;
    }

    private static int puntos(String campo, String q) {
        if (campo.isEmpty()) return 0;
        if (campo.equals(q)) return 4;
        if (campo.startsWith(q)) return 3;
        if (campo.contains(" " + q)) return 2;
        return campo.contains(q) ? 1 : 0;
    }

    // ── Actuar ──────────────────────────────────────────────────────────────────
    static final class Hecho {
        final String tipo, texto;
        final boolean ok;
        Hecho(String tipo, boolean ok, String texto) { this.tipo = tipo; this.ok = ok; this.texto = texto; }
        JSONObject json() {
            try { return new JSONObject().put("accion", tipo).put("ok", ok).put("texto", texto); } catch (Exception e) { return new JSONObject(); }
        }
    }

    /** Ejecuta una acción. `nodos` es la pantalla que vio el cerebro (para «i»); si es null se lee al momento. */
    private Hecho hacer(JSONObject a, List<Nodo> nodos, boolean conPaciencia) {
        String tipo = a.optString("tipo");
        String texto = a.optString("texto");
        switch (tipo) {
            case "abrir_app": {
                String app = a.optString("paquete").isEmpty() ? a.optString("app", texto) : a.optString("paquete");
                String nombre = abrirApp(app);
                return nombre != null ? new Hecho(tipo, true, "Abrí " + nombre) : new Hecho(tipo, false, "No encontré una app llamada «" + app + "»");
            }
            case "tocar": {
                if (a.has("x") && a.has("y")) return toque(a.optInt("x"), a.optInt("y")) ? new Hecho(tipo, true, "Toqué la pantalla") : new Hecho(tipo, false, "No pude tocar la pantalla");
                Nodo n = null;
                if (a.has("i") && nodos != null) { int i = a.optInt("i", -1); if (i >= 0 && i < nodos.size()) n = nodos.get(i); }
                long fin = SystemClock.uptimeMillis() + (conPaciencia ? 5000 : 0);
                while (n == null && !texto.isEmpty()) {
                    n = buscar(leer(), texto, false);
                    if (n != null || SystemClock.uptimeMillis() >= fin || parar) break;
                    dormir(450);
                }
                if (n == null) return new Hecho(tipo, false, texto.isEmpty() ? "No encontré ese elemento en la pantalla" : "No encontré «" + texto + "» en la pantalla");
                String nombre = !n.texto.isEmpty() ? n.texto : (!n.desc.isEmpty() ? n.desc : texto);
                return tocar(n) ? new Hecho(tipo, true, "Toqué «" + corto(nombre) + "»") : new Hecho(tipo, false, "No pude tocar «" + corto(nombre) + "»");
            }
            case "escribir": {
                Nodo n = null;
                if (a.has("i") && nodos != null) { int i = a.optInt("i", -1); if (i >= 0 && i < nodos.size() && nodos.get(i).edita) n = nodos.get(i); }
                AccessibilityNodeInfo campo = n != null ? n.info : campoParaEscribir(conPaciencia);
                if (campo == null) return new Hecho(tipo, false, "No hay dónde escribir en esta pantalla");
                Bundle b = new Bundle();
                b.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, texto);
                campo.performAction(AccessibilityNodeInfo.ACTION_FOCUS);
                boolean ok = campo.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, b);
                if (ok && a.optBoolean("enviar")) { dormir(300); enviar(campo); }
                return ok ? new Hecho(tipo, true, "Escribí «" + corto(texto) + "»") : new Hecho(tipo, false, "No pude escribir ahí");
            }
            case "enviar": {
                AccessibilityNodeInfo campo = findFocus(AccessibilityNodeInfo.FOCUS_INPUT);
                if (campo != null && enviar(campo)) return new Hecho(tipo, true, "Lo envié");
                Nodo n = buscar(leer(), "enviar", false);
                if (n == null) n = buscar(leer(), "send", false);
                return n != null && tocar(n) ? new Hecho(tipo, true, "Toqué «Enviar»") : new Hecho(tipo, false, "No encontré cómo enviarlo");
            }
            case "deslizar": {
                String d = a.optString("direccion", "abajo");
                return deslizar(d) ? new Hecho(tipo, true, "Deslicé hacia " + d) : new Hecho(tipo, false, "No pude deslizar");
            }
            case "atras": return global(tipo, GLOBAL_ACTION_BACK, "Volví atrás");
            case "inicio": return global(tipo, GLOBAL_ACTION_HOME, "Fui al inicio");
            case "recientes": return global(tipo, GLOBAL_ACTION_RECENTS, "Abrí las apps recientes");
            case "notificaciones": return global(tipo, GLOBAL_ACTION_NOTIFICATIONS, "Bajé las notificaciones");
            case "esperar": {
                int ms = Math.max(200, Math.min(a.optInt("ms", 1000), 10000));
                dormir(ms);
                return new Hecho(tipo, true, "Esperé un momento");
            }
            default: return new Hecho(tipo, false, "No sé hacer «" + tipo + "»");
        }
    }

    private Hecho global(String tipo, int accion, String dicho) {
        return performGlobalAction(accion) ? new Hecho(tipo, true, dicho) : new Hecho(tipo, false, "Android no me dejó hacerlo");
    }

    private boolean tocar(Nodo n) {
        for (AccessibilityNodeInfo x = n.info; x != null; x = x.getParent()) {
            if (x.isClickable() && x.performAction(AccessibilityNodeInfo.ACTION_CLICK)) return true;
        }
        return toque(n.r.centerX(), n.r.centerY());
    }

    private boolean toque(float x, float y) {
        Path p = new Path();
        p.moveTo(x, y);
        return dispatchGesture(new GestureDescription.Builder().addStroke(new GestureDescription.StrokeDescription(p, 0, 70)).build(), null, null);
    }

    private AccessibilityNodeInfo campoParaEscribir(boolean conPaciencia) {
        long fin = SystemClock.uptimeMillis() + (conPaciencia ? 4000 : 0);
        while (true) {
            AccessibilityNodeInfo f = findFocus(AccessibilityNodeInfo.FOCUS_INPUT);
            if (f != null && f.isEditable()) return f;
            for (Nodo n : leer()) if (n.edita) return n.info;
            if (SystemClock.uptimeMillis() >= fin || parar) return null;
            dormir(450);
        }
    }

    private boolean enviar(AccessibilityNodeInfo campo) {
        if (Build.VERSION.SDK_INT < 30) return false;
        return campo.performAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_IME_ENTER.getId());
    }

    private boolean deslizar(String direccion) {
        String d = norma(direccion);
        boolean adelante = d.startsWith("abaj") || d.startsWith("derech");
        Nodo mayor = null;
        for (Nodo n : leer()) if (n.desliza && (mayor == null || n.r.width() * n.r.height() > mayor.r.width() * mayor.r.height())) mayor = n;
        if (mayor != null && mayor.info.performAction(adelante ? AccessibilityNodeInfo.ACTION_SCROLL_FORWARD : AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD)) return true;
        DisplayMetrics dm = getResources().getDisplayMetrics();
        float w = dm.widthPixels, h = dm.heightPixels;
        Path p = new Path();
        if (d.startsWith("abaj")) { p.moveTo(w / 2, h * 0.72f); p.lineTo(w / 2, h * 0.28f); }
        else if (d.startsWith("arrib")) { p.moveTo(w / 2, h * 0.28f); p.lineTo(w / 2, h * 0.72f); }
        else if (d.startsWith("derech")) { p.moveTo(w * 0.8f, h / 2); p.lineTo(w * 0.2f, h / 2); }
        else { p.moveTo(w * 0.2f, h / 2); p.lineTo(w * 0.8f, h / 2); }
        return dispatchGesture(new GestureDescription.Builder().addStroke(new GestureDescription.StrokeDescription(p, 0, 320)).build(), null, null);
    }

    /** Abre una app por nombre («whatsapp») o por paquete. Devuelve su nombre, o null si no está instalada. */
    private String abrirApp(String pedido) {
        PackageManager pm = getPackageManager();
        String q = norma(pedido);
        if (q.isEmpty()) return null;
        String paquete = null, nombre = null;
        int nota = 0;
        for (ResolveInfo r : pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)) {
            String etiqueta = s(r.loadLabel(pm)), pk = r.activityInfo.packageName;
            int p = pk.equalsIgnoreCase(pedido.trim()) ? 5 : puntos(norma(etiqueta), q);
            if (p == 0 && q.length() >= 4 && q.contains(norma(etiqueta)) && norma(etiqueta).length() >= 4) p = 1;
            if (p > nota) { nota = p; paquete = pk; nombre = etiqueta; }
        }
        if (paquete == null) return null;
        Intent i = pm.getLaunchIntentForPackage(paquete);
        if (i == null) return null;
        try {
            startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            return nombre;
        } catch (Exception e) {
            return null;
        }
    }

    private JSONArray apps() {
        JSONArray out = new JSONArray();
        PackageManager pm = getPackageManager();
        try {
            for (ResolveInfo r : pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)) {
                if (out.length() >= 150) break;
                out.put(new JSONObject().put("nombre", s(r.loadLabel(pm))).put("paquete", r.activityInfo.packageName));
            }
        } catch (Exception ignorada) { /* lista parcial */ }
        return out;
    }

    // Espera a que la pantalla deje de cambiar (o a `max` ms)
    private void quieto(long max) {
        long fin = SystemClock.uptimeMillis() + max;
        dormir(350);
        while (!parar && SystemClock.uptimeMillis() < fin && SystemClock.uptimeMillis() - ultimoEvento < 400) dormir(120);
    }

    private static void dormir(long ms) {
        try { Thread.sleep(ms); } catch (InterruptedException ignorada) { Thread.currentThread().interrupt(); }
    }

    // ── Burbuja: se ve qué hace Nexa y se puede parar ────────────────────────────
    private void burbuja(final String texto) {
        Log.i(TAG, "paso: " + texto);
        Oyente o = oyente;
        if (o != null) o.paso(texto);
        ui.post(() -> { if (burbujaTexto != null) burbujaTexto.setText("Nexa · " + texto); });
    }

    private void ponerBurbuja(String texto) {
        if (burbuja != null || viva != this) return;
        try {
            float dp = getResources().getDisplayMetrics().density;
            LinearLayout caja = new LinearLayout(this);
            caja.setOrientation(LinearLayout.HORIZONTAL);
            caja.setGravity(Gravity.CENTER_VERTICAL);
            caja.setPadding((int) (16 * dp), (int) (10 * dp), (int) (8 * dp), (int) (10 * dp));
            GradientDrawable fondo = new GradientDrawable();
            fondo.setColor(0xF2121018);
            fondo.setCornerRadius(24 * dp);
            fondo.setStroke((int) dp, 0x55B3A8FF);
            caja.setBackground(fondo);
            burbujaTexto = new TextView(this);
            burbujaTexto.setText("Nexa · " + texto);
            burbujaTexto.setTextColor(0xFFEDEAF5);
            burbujaTexto.setTextSize(13);
            burbujaTexto.setMaxLines(2);
            burbujaTexto.setMaxWidth((int) (220 * dp));
            TextView alto = new TextView(this);
            alto.setText("Parar");
            alto.setTextColor(0xFF050506);
            alto.setTextSize(13);
            alto.setPadding((int) (14 * dp), (int) (7 * dp), (int) (14 * dp), (int) (7 * dp));
            GradientDrawable boton = new GradientDrawable();
            boton.setColor(0xFFF2A65A);
            boton.setCornerRadius(18 * dp);
            alto.setBackground(boton);
            alto.setOnClickListener(v -> { parar = true; burbujaTexto.setText("Nexa · parando…"); });
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            lp.setMarginStart((int) (12 * dp));
            caja.addView(burbujaTexto);
            caja.addView(alto, lp);
            WindowManager.LayoutParams p = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT);
            p.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
            p.y = (int) (44 * dp);
            ((WindowManager) getSystemService(WINDOW_SERVICE)).addView(caja, p);
            burbuja = caja;
        } catch (Exception e) {
            burbuja = null;
            Log.w(TAG, "sin burbuja", e);
        }
    }

    private void quitarBurbuja() {
        if (burbuja == null) return;
        try { ((WindowManager) getSystemService(WINDOW_SERVICE)).removeView(burbuja); } catch (Exception ignorada) { /* ya no estaba */ }
        burbuja = null;
        burbujaTexto = null;
    }
}
