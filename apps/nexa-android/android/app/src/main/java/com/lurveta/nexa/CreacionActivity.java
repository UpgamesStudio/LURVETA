package com.lurveta.nexa;

import static com.lurveta.nexa.Tema.*;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.graphics.RectF;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * 0.7, láminas 18 a 20: una creación en su pantalla. «haciendo» el aro y los pasos, «lista» la página, el modelo o el documento con sus
 * botones, «compartir» la pregunta del enlace, «guardar» para qué quiere el modelo, «cambio» qué cambió de verdad y «mias» las guardadas.
 *
 * Lo creado se muestra aislado: sin red, sin archivos del celular y sin puente con la app. Lo que se le pide al visor (abrir, girar,
 * sacar el STL) va de aquí para allá; la página no puede llamar a Nexa.
 */
public class CreacionActivity extends Activity {
    private static final String TAG = "ManosNexa";
    private static volatile CreacionActivity viva;
    private static final Handler ui = new Handler(Looper.getMainLooper());

    // ── Desde fuera ──
    static Intent pedir(Context c, String modo, String id) { return new Intent(c, CreacionActivity.class).putExtra("modo", modo).putExtra("id", id == null ? "" : id).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP); }
    static void abrir(Context c, String modo, String id) { CreacionActivity v = viva; if (v != null && v.delante) { ui.post(() -> v.poner(modo, id == null ? "" : id)); return; } try { c.startActivity(pedir(c, modo, id)); } catch (Exception e) { Registro.w(TAG, "creaciones: no se abrió la pantalla", e); } }
    /** ¿Está esa en la pantalla ahora? */
    static boolean mira(String id) { CreacionActivity v = viva; return v != null && v.delante && !id.isEmpty() && v.id.equals(id); }
    static String abierta() { CreacionActivity v = viva; return v != null && v.delante ? v.id : ""; }
    static void llego(JSONObject x) { CreacionActivity v = viva; if (v == null) return; final String id = x.optString("id"); final boolean bien = "lista".equals(x.optString("estado")), cambio = !x.optString("cambio").isEmpty(); ui.post(() -> { if (v.id.equals(id)) v.poner(!bien ? "haciendo" : cambio ? "cambio" : "lista", id); }); }
    static void cerrar(String id) { CreacionActivity v = viva; if (v != null && v.id.equals(id)) ui.post(v::finish); }
    static void alternar(String id, String modo) { CreacionActivity v = viva; if (v != null && v.id.equals(id)) ui.post(() -> v.poner(modo, id)); }
    /** Abre, cierra o gira el modelo, señala una pieza o baja a una lámina. */
    static void mover(final String id, final String como) { new Thread(() -> { CreacionActivity v = esperar(id, 6000); if (v != null) ui.post(() -> v.js(orden(como), null)); }, "nexa-creacion").start(); }
    private static CreacionActivity esperar(String id, long ms) { long fin = SystemClock.uptimeMillis() + ms; while (SystemClock.uptimeMillis() < fin) { CreacionActivity v = viva; if (v != null && v.delante && v.id.equals(id) && v.cargada) return v; SystemClock.sleep(120); } return null; }

    static void ofrecer(final Context c, final File f, final String nombre) { ui.post(() -> { try { Uri u = CreacionArchivo.uri(c, f, nombre); Intent i = new Intent(Intent.ACTION_SEND).setType(CreacionesNexa.mime(nombre)).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION); i.setClipData(android.content.ClipData.newRawUri(nombre, u)); c.startActivity(Intent.createChooser(i, "Guardar o enviar").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION)); } catch (Exception e) { Registro.w(TAG, "creaciones: no se pudo ofrecer", e); } }); }
    static void ofrecerTexto(final Context c, final String t) { ui.post(() -> { try { c.startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, t), "Compartir").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception e) { Registro.w(TAG, "creaciones: no se pudo compartir", e); } }); }
    static boolean abrirCon(Context c, File f, String nombre) { try { Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(CreacionArchivo.uri(c, f, nombre), CreacionesNexa.mime(nombre)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION); c.startActivity(i); return true; } catch (Exception e) { return false; } }

    /** El STL, el GLB o la foto que saca el visor, en un archivo de Nexa. Nunca desde el hilo de la pantalla. */
    static File exportar(String id, String formato, long ms) {
        if (!formato.matches("stl|glb|png")) return null; final CreacionActivity v = esperar(id, 12000); if (v == null) return null; long fin = SystemClock.uptimeMillis() + ms;
        v.pide("(()=>{window.__nf='';(async()=>{try{const b=await nexa3d.archivos." + formato + "();const r=new FileReader();r.onload=()=>{window.__nf=String(r.result).split(',')[1]||'!'};r.onerror=()=>{window.__nf='!'};r.readAsDataURL(b)}catch(e){window.__nf='!'}})();return 1})()");
        int n = 0; while (SystemClock.uptimeMillis() < fin) { SystemClock.sleep(200); String q = v.pide("window.__nf==='!'?-1:window.__nf.length"); try { n = Integer.parseInt(q); } catch (Exception e) { n = 0; } if (n != 0) break; } if (n <= 0 || n > 60_000_000) return null;
        File f = new File(new File(v.getFilesDir(), "creaciones"), id.replaceAll("[^a-zA-Z0-9]", "") + "-modelo." + formato);
        try (FileOutputStream o = new FileOutputStream(f)) { final int trozo = 400_000; for (int i = 0; i < n; i += trozo) { String s = v.pide("window.__nf.slice(" + i + "," + (i + trozo) + ")"); if (s == null || s.length() < 2) return null; o.write(Base64.decode(s.replace("\"", ""), Base64.DEFAULT)); } } catch (Exception e) { Registro.w(TAG, "creaciones: no salió el archivo", e); return null; }
        v.pide("window.__nf=''"); return f;
    }
    /** Ejecuta algo en la página y espera lo que contesta. */
    private String pide(final String codigo) { final String[] r = { null }; final CountDownLatch l = new CountDownLatch(1); ui.post(() -> js(codigo, s -> { r[0] = s; l.countDown(); })); try { l.await(8, TimeUnit.SECONDS); } catch (InterruptedException e) { Thread.currentThread().interrupt(); } return r[0]; }
    private void js(String codigo, android.webkit.ValueCallback<String> al) { if (web == null) { if (al != null) al.onReceiveValue(null); return; } web.evaluateJavascript(codigo, al); }
    private static String orden(String como) {
        if (como.matches("pieza:\\d{1,3}")) return "window.nexa3d&&nexa3d.elegir(" + como.substring(6) + ")";
        if (como.matches("lamina:\\d{1,3}")) return "(()=>{const l=document.querySelectorAll('.l')[" + como.substring(7) + "];if(!l)return;document.querySelectorAll('.l.g').forEach(x=>x!==l&&x.querySelector('.am').click());l.classList.contains('g')||l.querySelector('.am').click();l.scrollIntoView({behavior:'smooth',block:'start'})})()";
        if (como.matches("abrir|cerrar")) return "(()=>{const s=document.getElementById('abrir');if(!s)return;const a=+s.value,b=" + (como.equals("abrir") ? 100 : 0) + ",t0=performance.now(),f=t=>{let k=Math.max(0,Math.min(1,(t-t0)/800));k=1-Math.pow(1-k,3);s.value=a+(b-a)*k;s.oninput({target:s});if(k<1)requestAnimationFrame(f);else{const n=document.getElementById('bnom');if(n&&(n.getAttribute('aria-pressed')==='true')!==(b>0))n.click()}};requestAnimationFrame(f)})()";   // lámina 19, «Por piezas»: abierto, con sus nombres
        switch (como) {
            case "arriba": return "nexa3d.vista(0,1,.02)"; case "abajo": return "nexa3d.vista(0,-1,.02)"; case "atras": return "nexa3d.vista(-.45,.35,-1)"; case "frente": return "nexa3d.vista(0,.25,1)";
            case "izquierda": case "derecha": return "(()=>{const c=document.querySelector('#escena canvas');let n=0;const f=()=>{c.dispatchEvent(new KeyboardEvent('keydown',{key:'" + (como.equals("izquierda") ? "ArrowLeft" : "ArrowRight") + "',bubbles:true}));if(++n<9)requestAnimationFrame(f)};f()})()";
            default: return "0";
        }
    }

    /** Solo la versión de prueba: qué hay en la página creada. */
    static void prueba(final String codigo) { if (!BuildConfig.DEBUG) return; new Thread(() -> { CreacionActivity v = viva; for (int i = 0; i < 60 && (v == null || !v.cargada); i++) { SystemClock.sleep(150); v = viva; } Registro.i(TAG, "prueba: creación " + (v == null ? "sin pantalla" : v.modo + ": " + v.pide(codigo))); }, "nexa-prueba").start(); }
    static void toque(final String d) { if (!BuildConfig.DEBUG) return; CreacionActivity v = viva; if (v != null) ui.post(() -> { for (int i = 0; i < v.raiz.getChildCount(); i++) { View h = v.raiz.getChildAt(i); if (h.isClickable() && d.contentEquals(String.valueOf(h.getContentDescription()))) { Registro.i(TAG, "prueba: toca " + d); h.performClick(); return; } } Registro.i(TAG, "prueba: no hay " + d); }); }

    // ── La pantalla ──
    private FrameLayout raiz; private PaginaNexa pg; private WebView web; private volatile String modo = "", id = ""; private volatile boolean delante, cargada; private String webDe = ""; private long abrio;
    private final Runnable latido = new Runnable() { @Override public void run() { if ("haciendo".equals(modo) && delante) { pinta(); ui.postDelayed(this, 1000); } } };

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); LecturaNexa.cargar(this); viva = this;
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false); else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        if (Build.VERSION.SDK_INT < 35) { getWindow().setStatusBarColor(0); getWindow().setNavigationBarColor(0); } if (Build.VERSION.SDK_INT >= 29) getWindow().setNavigationBarContrastEnforced(false);
        raiz = new FrameLayout(this); raiz.setBackgroundColor(BG); setContentView(raiz);
        // La lámina deja 32 abajo: si la barra de Android es más alta (la de tres botones), todo sube lo que falte
        raiz.setOnApplyWindowInsetsListener((v, i) -> { int n = Build.VERSION.SDK_INT >= 30 ? i.getInsets(WindowInsets.Type.navigationBars()).bottom : i.getSystemWindowInsetBottom(), deja = Math.round(24 * getResources().getDisplayMetrics().density); v.setPadding(0, 0, 0, Math.max(0, n - deja)); return i; });
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::atras);
        String m = b != null ? b.getString("modo") : getIntent().getStringExtra("modo"), x = b != null ? b.getString("id") : getIntent().getStringExtra("id"); poner(m == null ? "mias" : m, x == null ? "" : x);
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); String m = i.getStringExtra("modo"), x = i.getStringExtra("id"); poner(m == null ? "mias" : m, x == null ? "" : x); }
    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); b.putString("modo", modo); b.putString("id", id); }
    @Override protected void onResume() { super.onResume(); viva = this; delante = true; CreacionesNexa.alCambiar = () -> ui.post(this::cambioLaLista); if (web != null) web.onResume(); if ("haciendo".equals(modo)) { ui.removeCallbacks(latido); ui.post(latido); CreacionesNexa.seguir(this); revisaSiYa(); } }
    @Override protected void onPause() { delante = false; CreacionesNexa.alCambiar = () -> {}; ui.removeCallbacks(latido); if (web != null) web.onPause(); super.onPause(); }
    @Override protected void onDestroy() { if (viva == this) viva = null; soltarWeb(); super.onDestroy(); }
    @SuppressWarnings("deprecation") @Override public void onBackPressed() { atras(); }
    private void atras() { if (modo.matches("compartir|guardar|cambio")) poner("lista", id); else finish(); }

    /** Terminó mientras la pantalla no estaba delante. */
    private void revisaSiYa() { JSONObject x = CreacionesNexa.enLista(this, id); if (x != null && "lista".equals(x.optString("estado"))) poner(x.optString("cambio").isEmpty() ? "lista" : "cambio", id); }
    private void cambioLaLista() { if ("mias".equals(modo) || "haciendo".equals(modo)) pinta(); }

    private void poner(String m, String x) {
        if (!m.equals(modo) || !x.equals(id)) abrio = SystemClock.elapsedRealtime(); modo = m; id = x; if (!"lista".equals(m) && web != null) web.setVisibility(View.INVISIBLE); pinta(); ui.removeCallbacks(latido); if ("haciendo".equals(m)) ui.postDelayed(latido, 1000);
        Registro.i(TAG, "creaciones: pantalla " + m);
    }

    private JSONObject x() { JSONObject y = CreacionesNexa.una(this, id); return y == null ? new JSONObject() : y; }
    private JSONObject viva2() { JSONObject y = CreacionesNexa.enLista(this, id); return y == null ? x() : y; }

    private void pinta() {
        PaginaNexa g = new PaginaNexa(this, BG, 0).entera();
        switch (modo) { case "haciendo": haciendo(g); break; case "lista": lista(g); break; case "compartir": compartir(g); break; case "guardar": guardar(g); break; case "cambio": cambio(g); break; default: mias(g); }
        if (pg != null) raiz.removeView(pg); while (raiz.getChildCount() > (web == null ? 0 : 1)) raiz.removeViewAt(raiz.getChildCount() - 1);
        pg = g; raiz.addView(g, 0, new FrameLayout.LayoutParams(-1, -1)); g.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_NONE);
        g.addOnLayoutChangeListener((v, l, t, r, b, a1, a2, a3, a4) -> { if (r - l > 0 && pg == g) raiz.post(() -> { if (pg == g) encima(g); }); });
    }
    /** La página creada en su sitio y un botón de verdad sobre cada zona, para el lector de pantalla y el teclado. */
    private void encima(PaginaNexa g) {
        while (raiz.getChildCount() > (web == null ? 1 : 2)) raiz.removeViewAt(raiz.getChildCount() - 1);
        if ("lista".equals(modo)) ponerWeb(g);
        for (int i = 0; i < g.zonas(); i++) {
            final String d = g.dichoDe(i); RectF z = g.zona(i); View v = new View(this); v.setContentDescription(nombre(d)); v.setFocusable(true); v.setOnClickListener(q -> tocado(d)); v.setAccessibilityDelegate(new View.AccessibilityDelegate() { @Override public void onInitializeAccessibilityNodeInfo(View h, android.view.accessibility.AccessibilityNodeInfo n) { super.onInitializeAccessibilityNodeInfo(h, n); n.setClassName("android.widget.Button"); } });
            FrameLayout.LayoutParams p = new FrameLayout.LayoutParams(Math.round(z.width()), Math.round(z.height())); p.leftMargin = Math.round(z.left); p.topMargin = Math.round(z.top); raiz.addView(v, p);
        }
    }
    private String nombre(String d) { if (d.startsWith("abrir:")) { JSONObject y = CreacionesNexa.enLista(this, d.substring(6)); return y == null ? "Abrir" : "Abrir " + y.optString("titulo"); } return d; }

    // 18-1 y 19-1
    private void haciendo(PaginaNexa g) {
        JSONObject x = viva2(); String clase = x.optString("clase", "pagina"), dicho = CreacionesNexa.dicho(this, id); boolean fallo = "fallo".equals(x.optString("estado")), corrige = !dicho.isEmpty() && x.optInt("version", 0) > 0, fem = Creaciones.fem(clase), modelo = "modelo".equals(clase); long seg = Math.max(0, (SystemClock.elapsedRealtime() - abrio) / 1000); try { java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", java.util.Locale.US); f.setTimeZone(java.util.TimeZone.getTimeZone("UTC")); seg = Math.max(seg, Math.min(3600, (System.currentTimeMillis() - f.parse(x.optString(corrige ? "cambiada" : "creada").substring(0, 19)).getTime()) / 1000)); } catch (Exception ignorada) { /* sin hora, la de la pantalla */ }
        String una = Creaciones.una(clase); g.cabCampana(una.substring(0, 1).toUpperCase(java.util.Locale.ROOT) + una.substring(1)); int va = Creaciones.paso(seg, x.optInt("vuelta", 1));
        g.progreso(195, 250, 100, 15, fallo ? 0 : (float) Math.min(.94, va == 3 ? .74 + .2 * (1 - Math.exp(-Math.max(0, seg - 12) / 30.0)) : .06 + .66 * (1 - Math.exp(-seg / (modelo ? 26.0 : 14.0)))));
        g.T(195, 248, fallo ? "No me" : fem ? "La estoy" : "Lo estoy", true, 28, CR, 'm').T(195, 282, fallo ? "salió" : corrige ? "cambiando" : modelo ? "armando" : "haciendo", true, 28, CR, 'm');
        g.T(24, 412, corrige ? "Me dijiste" : "Me pediste", true, 17, AM, 'l'); String q = corrige ? "«" + dicho + "»" : Creaciones.tema(x.optString("pedido")); float y = g.P(24, 442, g.renglones(q, 21, 330, corrige ? 2 : 3), true, 21, CR, 342, 29, 'l') + 26;
        if (fallo) { g.P(24, y, x.optString("error"), false, 19, GR, 342, 27, 'l'); g.dos(744, "Otra vez", "Cerrar", 68, "Otra vez", "Cerrar"); return; }
        String[] ps = Creaciones.pasos(clase); for (int i = 0; i < 3; i++) { g.marca(y, ps[i], i + 1 < va ? "ok" : i + 1 == va ? "va" : "falta"); y += 46; }
        g.P(24, 682, x.optBoolean("demorada") ? "Hay mucha gente pidiendo cosas. Puedes apagar el celular: te aviso." : modelo ? "Tarda un poco más que una página. Te aviso." : "Sigue con lo tuyo. Te aviso apenas esté.", false, 16, GR, 342, 23, 'l'); g.boton(24, 744, 342, 68, "Cancelar", CA2, CR, "Cancelar");
    }
    // 18-2, 19-2, 20-1, 20-2 y 20-4
    private void lista(PaginaNexa g) {
        String clase = x().optString("clase", "pagina"); boolean doc = Creaciones.documento(clase); g.abajo(630).cabCampana("Tu " + Creaciones.cosa(clase, x().optString("pedido"))); g.R(0, doc ? 644 : 636, 390, 1, 0, CA2);
        if (doc) { g.tres(664, clase.equals("excel") || clase.equals("pdf") ? "Léemelo" : "Léemela", "Corregir", clase.equals("presentacion") ? "Ensayar" : "Abrir", 60); g.boton(24, 744, 342, 68, "Guardar o enviar", CR, BG, "Guardar o enviar"); }
        else if (clase.equals("modelo")) { g.dos(656, "Descríbelo", "Corregirlo", 62, "Descríbelo", "Corregirlo"); g.boton(24, 744, 342, 68, "Guardar o compartir", CR, BG, "Guardar o compartir"); }
        else { g.dos(656, "Léemela", "Corregirla", 62, "Léemela", "Corregirla"); g.boton(24, 744, 342, 68, "Compartir", CR, BG, "Compartir"); }
    }
    // 18-3
    private void compartir(PaginaNexa g) {
        JSONObject x = x(); boolean modelo = "modelo".equals(x.optString("clase")); g.cabCampana("Compartir").aro(84, 184, 50, 11, 90, 14, CR, AM, 9); g.P(24, 290, "¿Creo el enlace?", true, 30, CR, 342, 36, 'l'); g.P(24, 332, "Quien lo tenga puede " + (modelo ? "girar tu modelo" : "ver tu página") + ", aunque no use Nexa.", false, 20, CR, 342, 28, 'l'); g.R(24, 420, 342, 150, 28, CA);
        String[][] f = { { "Se borra", "El " + CreacionesNexa.fecha(x.optString("vence")) }, { "Puedes cerrarlo", "Cuando quieras" }, { "Tu nombre", "No sale" } }; for (int i = 0; i < 3; i++) g.T(46, 460 + i * 42, f[i][0], false, 17, GR, 'l').T(344, 460 + i * 42, f[i][1], true, 17, CR, 'e');
        g.P(24, 612, "Mandárselo a alguien es otro paso: te digo a quién y espero tu «sí».", false, 16, GR, 342, 23, 'l'); g.dos(744, "Sí, créalo", "No", 68, "Sí, créalo", "No");
    }
    // 18-4
    private void mias(PaginaNexa g) {
        JSONArray l = CreacionesNexa.lista(this); int n = 0; for (int i = 0; i < l.length(); i++) if (!"fallo".equals(l.optJSONObject(i).optString("estado"))) n++; g.abajo(622).cabCampana("Mis creaciones"); g.T(24, 134, n == 0 ? "Todavía no hay" : "Tienes " + Creaciones.numero(n), true, 28, CR, 'l'); int k = 0, hasta = n > 5 ? 5 : 4;
        for (int i = 0; i < l.length() && k < hasta; i++) { JSONObject x = l.optJSONObject(i); if ("fallo".equals(x.optString("estado"))) continue; String clase = x.optString("clase"); boolean va = "creando".equals(x.optString("estado")), comp = !x.isNull("enlace") && !x.optString("enlace").isEmpty(); g.fila(160 + k++ * 86, x.optString("titulo").isEmpty() ? Creaciones.tema(x.optString("pedido")) : x.optString("titulo"), Creaciones.tipo(clase) + (va ? " · haciéndose" : " · " + (Creaciones.documento(clase) ? "guardado en el celular" : "se borra el " + CreacionesNexa.fecha(x.optString("vence")))), comp ? "Compartida" : "", "abrir:" + x.optString("id")); }
        float y = 160 + Math.max(k, 1) * 86 + 34; if (n == 0) g.P(24, 176, "Di «hazme una página del ciclo del agua», «un reloj por dentro» o «mis gastos en Excel».", false, 19, GR, 342, 27, 'l'); else if (y < 600) g.P(24, y, n > k ? "Y hay " + Creaciones.numero(n - k) + " más. Di «¿qué tengo guardado?» y te las digo." : "Di «abre la primera», «borra la de los gastos» o «¿qué tengo guardado?».", false, 17, GR, 342, 25, 'l');
        JSONObject q = CreacionesNexa.cuentas(this), v = q.optJSONObject("llevas"), t = q.optJSONObject("topes"); if (v != null && t != null) { String[] s = Creaciones.llevas(v.optInt("pagina"), t.optInt("pagina"), v.optInt("modelo"), t.optInt("modelo"), v.optInt("documento"), t.optInt("documento")); g.T(24, 634, s[0], false, 16, GR, 'l').T(24, 658, s[1], false, 16, GR, 'l'); }
        g.botonMic(744, 68, n == 0 ? "Hazme una" : "Hazme otra", "Hazme otra");
    }
    // 19-4
    private void guardar(PaginaNexa g) {
        g.cabCampana("Tu modelo"); g.T(24, 140, "¿Para qué lo quieres?", true, 28, CR, 'l'); String[][] f = { { "Para imprimirlo", "Archivo STL, en milímetros" }, { "Para otro programa", "Archivo GLB, con sus piezas" }, { "Para mandar una foto", "Imagen del modelo como lo tienes" }, { "Para que otro lo gire", "Un enlace que vence en 7 días" } };
        for (int i = 0; i < 4; i++) g.fila(172 + i * 88, f[i][0], f[i][1], "", f[i][0]); g.P(24, 560, "Las medidas las supuse yo. Revísalas antes de imprimir o fabricar algo.", false, 17, AM, 342, 25, 'l'); g.boton(24, 744, 342, 68, "Volver al modelo", CA2, CR, "Volver al modelo");
    }
    // 20-3
    private void cambio(PaginaNexa g) {
        JSONObject x = x(); String clase = x.optString("clase"), dicho = CreacionesNexa.dicho(this, id); boolean doc = Creaciones.documento(clase); g.abajo(700).cabCampana("Tu " + Creaciones.cosa(clase, x.optString("pedido"))).aro(84, 184, 50, 11, -45, 16, CR, AM, 9); g.T(24, 290, "Listo, " + Creaciones.la(clase) + " cambié", true, 30, CR, 'l'); float y = 346;
        if (!dicho.isEmpty()) { g.T(24, y, "Me dijiste", true, 17, AM, 'l'); y = g.P(24, y + 30, g.renglones("«" + dicho + "»", 19, 330, 3), false, 19, GR, 342, 27, 'l') + 16; }
        // Lo que cuenta el servidor comparando las dos versiones: «Agregué: …», «Quité: …», «Ahora dice: …»
        String[] partes = paraVer(x.optString("cambio")).split("(?<=\\S)\\s+(?=(?:Agregué|Quité|Ahora dice|Y ahora|Cambié)\\b)"); int n = Math.min(partes.length, 2), max = n == 2 ? 2 : 4; float alto = 24; String[][] q = new String[n][]; for (int i = 0; i < n; i++) { int k = partes[i].indexOf(": "); String cab = k > 0 && k < 40 ? partes[i].substring(0, k) : "Cambié", cu = k > 0 && k < 40 ? partes[i].substring(k + 2) : partes[i]; q[i] = new String[] { cab, g.renglones(cu, 20, 292, max) }; alto += (q[i][1].startsWith("Total") ? 14 : 36) + g.cuantos(q[i][1], true, 20, 298) * 28 + 10; }
        float caja = Math.max(y, 430); g.R(24, caja, 342, Math.max(108, alto), 28, CA); float z = caja + 36; for (String[] p : q) { boolean total = p[1].startsWith("Total"); if (!total) g.T(46, z, p[0], false, 16, GR, 'l'); z = g.P(46, total ? z - 2 : z + 26, p[1], true, 20, total ? AM : CR, 298, 28, 'l') + 16; }
        float nota = caja + Math.max(108, alto) + 42; if (nota < 680) g.P(24, nota, "Lo demás quedó igual. Lo comprobé comparando " + (doc ? "los dos archivos." : "las dos versiones."), false, 16, GR, 342, 23, 'l'); g.dos(744, "Deshacer", "Así está bien", 68, "Deshacer", "Así está bien");
    }

    /** Lo que se dice trae el nombre de cada columna; en la caja sobra: «Celular, $45.000» y «Total: $1.460.000». */
    static String paraVer(String t) { return Creaciones.paraVer(t); }

    // ── La creación, aislada ──
    @SuppressLint("SetJavaScriptEnabled")
    private void ponerWeb(PaginaNexa g) {
        File f = CreacionesNexa.vista(this, id); String cual = f.getName() + f.lastModified(); boolean doc = Creaciones.documento(x().optString("clase"));
        if (web == null) {
            web = new WebView(this); WebSettings s = web.getSettings(); s.setJavaScriptEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setBlockNetworkLoads(true); s.setGeolocationEnabled(false); s.setSaveFormData(false); s.setJavaScriptCanOpenWindowsAutomatically(false); s.setCacheMode(WebSettings.LOAD_NO_CACHE); s.setMinimumFontSize(1); s.setMinimumLogicalFontSize(1); web.setBackgroundColor(BG); web.setOverScrollMode(View.OVER_SCROLL_NEVER);
            web.setWebViewClient(new WebViewClient() {
                @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
                @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { String e = r.getUrl().getScheme(); return "data".equals(e) || "blob".equals(e) || "about".equals(e) ? null : new WebResourceResponse("text/plain", "utf-8", new java.io.ByteArrayInputStream(new byte[0])); }
                // «Descargar» ya está en los botones de Nexa. Con la letra grande, la hoja y las láminas salen ya agrandadas
                @Override public void onPageFinished(WebView v, String u) { v.evaluateJavascript("(()=>{const b=document.querySelector('.bajar');if(b){b.previousElementSibling.style.display='none';b.style.display='none'}" + (LecturaNexa.porcentaje(CreacionActivity.this) > 100 ? "document.querySelectorAll('.am').forEach(x=>x.click());" : "") + "return 1})()", r -> cargada = true); Registro.i(TAG, "creaciones: se ve"); }
                @Override public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail d) { Registro.w(TAG, "creaciones: se cerró el visor"); soltarWeb(); ui.post(CreacionActivity.this::pinta); return true; }
            });
            raiz.addView(web, 1);
        }
        int arriba = Math.round(g.enY(92)), abajo = Math.round(g.enY(doc ? 644 : 636)); FrameLayout.LayoutParams p = new FrameLayout.LayoutParams(-1, Math.max(1, abajo - arriba)); p.topMargin = arriba; web.setLayoutParams(p); web.getSettings().setTextZoom(LecturaNexa.porcentaje(this)); web.setVisibility(View.VISIBLE);
        if (cual.equals(webDe)) return; webDe = cual; cargada = false;
        new Thread(() -> { String t; try (FileInputStream i = new FileInputStream(f)) { java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream(); byte[] b = new byte[32768]; int n; while ((n = i.read(b)) > 0) o.write(b, 0, n); t = new String(o.toByteArray(), StandardCharsets.UTF_8); } catch (Exception e) { t = "<!doctype html><html lang=es><meta charset=utf-8><body style='background:#09090B;color:#F4F1EC;font:20px sans-serif;padding:24px'>No tengo internet para mostrarla."; }
            // Las mismas reglas que pone el servidor en su cabecera, que aquí no viaja: nada de red ni formularios
            final String h = t.replaceFirst("<head>", "<head><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src blob: data:; form-action 'none'; base-uri 'none'\">"); ui.post(() -> { if (web != null && cual.equals(webDe)) web.loadDataWithBaseURL(null, h, "text/html", "utf-8", null); }); }, "nexa-creacion").start();
    }
    private void soltarWeb() { if (web != null) { WebView w = web; web = null; webDe = ""; cargada = false; if (w.getParent() != null) ((ViewGroup) w.getParent()).removeView(w); w.destroy(); } }

    // ── Los botones: lo mismo que decirlo ──
    private void tocado(String d) {
        try {
            if ("abre nexa".equals(d)) { startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)); return; } if (d.startsWith("abrir:")) { JSONObject y = CreacionesNexa.enLista(this, d.substring(6)); if (y != null && "creando".equals(y.optString("estado"))) poner("haciendo", d.substring(6)); else manda("abrir", d.substring(6)); return; }
            switch (d) {
                case "Cerrar": finish(); return; case "No": case "Volver al modelo": case "Así está bien": poner("lista", id); return;
                case "Cancelar": manda(!CreacionesNexa.dicho(this, id).isEmpty() && viva2().optInt("version") > 0 ? "abrir" : "cancelar", id); return;
                case "Otra vez": { JSONObject y = viva2(); hazlo(new JSONObject().put("tipo", Creaciones.TIPO).put("que", "nueva").put("clase", y.optString("clase")).put("pedido", y.optString("pedido"))); return; }
                case "Léemela": case "Léemelo": case "Descríbelo": manda("leer", id); return; case "Corregirla": case "Corregirlo": case "Corregir": manda("corregir", id); return; case "Deshacer": manda("deshacer", id); return;
                case "Compartir": case "Para que otro lo gire": manda("compartir", id); return; case "Sí, créalo": hazlo(paso("compartir", id).put("confirmada", true).put("toque", true)); return;
                case "Guardar o compartir": poner("guardar", id); return; case "Guardar o enviar": hazlo(paso("archivo", id).put("toque", true)); return; case "Abrir": manda("abrir_archivo", id); return; case "Ensayar": manda("ensayar", id); return; case "Hazme otra": manda("otra", ""); return;
                case "Para imprimirlo": hazlo(paso("guardar", id).put("formato", "stl").put("toque", true)); return; case "Para otro programa": hazlo(paso("guardar", id).put("formato", "glb").put("toque", true)); return; case "Para mandar una foto": hazlo(paso("guardar", id).put("formato", "png").put("toque", true)); return;
                default:
            }
        } catch (JSONException ignorada) { /* claves fijas */ }
    }
    private static JSONObject paso(String que, String id) throws JSONException { JSONObject o = new JSONObject().put("tipo", Creaciones.TIPO).put("que", que); if (!id.isEmpty()) o.put("id", id); return o; }
    private void manda(String que, String id) throws JSONException { hazlo(paso(que, id)); }
    private void hazlo(final JSONObject a) {
        ManosNexa m = ManosNexa.viva; if (m != null) { m.ordenDeCuido(a.toString()); return; }
        // Sin «las manos» encendidas: se hace igual, y lo que Nexa diría se lee en la pantalla
        new Thread(() -> { final ManosNexa.Hecho h = CreacionesNexa.hacer(getApplicationContext(), null, a); final CreacionesNexa.Pregunta q = CreacionesNexa.pregunta; ui.post(() -> { if (isFinishing()) return; if (q != null && q.falta.matches("cambio|que|tema|confirmar")) pregunta(h.texto, q); else if ("leer".equals(a.optString("que"))) ventana(h.texto); else { Toast.makeText(this, h.texto, Toast.LENGTH_LONG).show(); } }); }, "nexa-creacion").start();
    }
    private void ventana(String t) { new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert).setMessage(t).setPositiveButton("Listo", null).show(); }
    private void pregunta(String t, CreacionesNexa.Pregunta q) {
        AlertDialog.Builder b = new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert).setMessage(t); final boolean si = "confirmar".equals(q.falta); final EditText e = si ? null : new EditText(this); if (e != null) { e.setContentDescription(t); b.setView(e); }
        b.setNegativeButton("No", null).setPositiveButton(si ? "Sí" : "Listo", (d, w) -> { try { String r = CreacionesNexa.respuesta(this, new JSONObject().put("falta", q.falta).put("texto", q.dato), si ? "sí" : e.getText().toString()); if (r != null) { JSONObject p = new JSONArray(r).optJSONObject(0); if (p != null && Creaciones.TIPO.equals(p.optString("tipo"))) hazlo(p); } } catch (JSONException ignorada) { /* nada que hacer */ } }).show();
    }
}
