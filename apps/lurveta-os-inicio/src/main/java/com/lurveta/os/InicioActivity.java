package com.lurveta.os;

import android.app.Activity;
import android.app.AlarmManager;
import android.app.AlertDialog;
import android.app.role.RoleManager;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.LauncherApps;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.UserHandle;
import android.provider.MediaStore;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.text.Editable;
import android.text.TextWatcher;
import android.text.format.DateFormat;
import android.util.Log;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.WindowInsets;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.EditText;
import android.widget.FrameLayout;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Lurveta OS como inicio del celular. Lo que se ve está en Inicio; aquí va lo de Android: apps, avisos, hora, Nexa y la salida.
 *
 * Vive en su propio proceso («:inicio»), así que si Nexa se cae el inicio sigue, y al revés. Con Nexa habla por PuenteInicio.
 */
public class InicioActivity extends Activity implements Inicio.Oyente {
    /** Bancos, billeteras y claves: la persona las abre; Nexa no entra. Los de siempre, más los que diga Nexa. */
    private boolean vetada(String paquete) { return Vetadas.paquete(paquete) || Apps.prefs(this).getStringSet("vetadas", java.util.Collections.emptySet()).contains(paquete); }
    /** Lo lee Nexa con su voz; si no está, la del celular. */
    private void hablado(String s) { Bundle b = new Bundle(); b.putString("texto", s); if (aNexa("leer", b)) return; if (voz == null) voz = new TextToSpeech(getApplicationContext(), k -> { if (k != TextToSpeech.SUCCESS || voz == null) return; voz.setLanguage(new Locale("es", "CO")); lee(s); }); else lee(s); }
    private TextToSpeech voz; private void lee(String s) { Log.i(TAG, "voz: " + s.length()); voz.speak(s, TextToSpeech.QUEUE_FLUSH, null, "inicio"); }
    /** Abre la app que lleva este inicio. */
    private Intent nexa() { return getPackageManager().getLaunchIntentForPackage(getPackageName()); }
    /** «Cámara con la mano» es otro módulo de esta misma app. null si no está. */
    private Intent mano() { Intent n = new Intent("com.lurveta.os.MANO").setPackage(getPackageName()); return n.resolveActivity(getPackageManager()) == null ? null : n; }
    private boolean aNexa(String op, Bundle b) { return PuenteInicio.aNexa(op, b); }
    /** Lo que dijo Nexa. Solo en memoria. Por app: cuántos avisos hay y si son mensajes; los últimos mensajes (quién, qué); y las cosas de hoy. */
    static volatile Map<String, int[]> cuentas = new java.util.HashMap<>(); static volatile List<String[]> ultimos = new ArrayList<>(); static volatile List<Inicio.Cosa> hoy = new ArrayList<>(); static volatile boolean despierta;
    static void refresca(boolean lista) { InicioActivity a = abierta; if (a != null && a.i != null) a.h.post(lista ? a::listar : a::poner); }
    private void aNexa(String op, boolean si) { Bundle b = new Bundle(); b.putBoolean("si", si); aNexa(op, b); }

    static final String LIMPIO = "limpio", TAG = "LurvetaOS"; static volatile InicioActivity abierta;
    private final Handler h = new Handler(Looper.getMainLooper()); private Inicio i; private InicioVista v; private EditText caja; private boolean frente;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); if (getIntent().getBooleanExtra(LIMPIO, false)) Arranque.otraVez(this);
        if (Arranque.empieza(this)) { Arranque.bien(this); View n = new View(this); n.setBackgroundColor(Inicio.FONDO); setContentView(n); sencillo = true; return; }
        falla(); lleno(this); i = new Inicio(); i.al = this; i.hayMano = mano() != null; i.modo = Apps.prefs(this).getString("modo", "dial"); i.campoPropio = false; v = new InicioVista(this, i); FrameLayout f = new FrameLayout(this); f.setBackgroundColor(Inicio.FONDO); f.addView(v); f.addView(caja = campo()); setContentView(f);
        f.setOnApplyWindowInsetsListener((x, w) -> { int arr, aba, teclado; if (Build.VERSION.SDK_INT >= 30) { Insets s = w.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()); arr = s.top; aba = s.bottom; teclado = w.getInsets(WindowInsets.Type.ime()).bottom; } else { arr = w.getSystemWindowInsetTop(); int b0 = w.getSystemWindowInsetBottom(); teclado = b0 > getResources().getDisplayMetrics().density * 140 ? b0 : 0; aba = teclado > 0 ? 0 : b0; } v.bordes(arr, teclado > 0 ? 0 : aba); FrameLayout.LayoutParams p = (FrameLayout.LayoutParams) v.getLayoutParams(); if (p.bottomMargin != teclado) { p.bottomMargin = teclado; v.setLayoutParams(p); } v.post(this::ubicar); return w; });
        IntentFilter t = new IntentFilter(Intent.ACTION_TIME_TICK); t.addAction(Intent.ACTION_TIME_CHANGED); t.addAction(Intent.ACTION_TIMEZONE_CHANGED); t.addAction(AlarmManager.ACTION_NEXT_ALARM_CLOCK_CHANGED); registerReceiver(reloj, t); LauncherApps l = getSystemService(LauncherApps.class); if (l != null) l.registerCallback(cambios, h); listar(); if (b == null) pantalla(getIntent());
    }
    /** La pantalla que se pidió al abrir va en el propio Intent: por el puente se perdía si el inicio aún no había arrancado. */
    private void pantalla(Intent n) { String t = n == null ? null : n.getStringExtra("pantalla"); if (t != null && PANTALLAS.contains(t)) i.ir(t); } private static final List<String> PANTALLAS = Arrays.asList("inicio", "todas", "hoy", "ajustes");
    @Override protected void onResume() {
        super.onResume(); if (sencillo) { alSencillo(); return; } if (i == null) return; frente = true; abierta = this; i.quieto = Settings.Global.getFloat(getContentResolver(), Settings.Global.ANIMATOR_DURATION_SCALE, 1) == 0; i.esInicio = soyInicio(this); poner(); ancla.pon(this); aNexa("inicio", true); h.postDelayed(sano, Arranque.SANO);
    }
    /** Tras fallar dos veces. Si es el inicio del celular se queda debajo, vacío: Android siempre necesita uno, y así «atrás» no lleva a la nada. */
    private boolean sencillo; private void alSencillo() { Log.w(TAG, "inicio: falló dos veces, abro el sencillo"); startActivity(new Intent(this, SeguroActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); if (!soyInicio(this)) finish(); }
    // Salir por las buenas (irse, volver al inicio de siempre) no es una caída
    @Override protected void onPause() { super.onPause(); if (i == null) return; frente = false; h.removeCallbacks(sano); Arranque.bien(this); aNexa("inicio", false); ancla.quita(this); atendia = i.atiende() ? android.os.SystemClock.uptimeMillis() : 0; reposo(); }
    private final Ancla.Cabo ancla = new Ancla.Cabo();
    @Override protected void onStop() { super.onStop(); if (i == null) return; if (abierta == this) abierta = null; i.ir("inicio"); buscando(false); }
    @Override protected void onDestroy() { super.onDestroy(); if (i == null) return; if (voz != null) { voz.shutdown(); voz = null; } try { unregisterReceiver(reloj); LauncherApps l = getSystemService(LauncherApps.class); if (l != null) l.unregisterCallback(cambios); } catch (IllegalArgumentException ignorada) { /* no estaba */ } h.removeCallbacksAndMessages(null); }
    /** Solo en la versión de prueba: el inicio se cae a propósito, para ver que hay salida. */
    private void falla() { if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0 && new java.io.File(getFilesDir(), "falla").exists()) throw new IllegalStateException("caída de prueba"); }
    /** Dibuja también debajo de las barras de Android. */
    static void lleno(Activity a) { if (Build.VERSION.SDK_INT >= 30) a.getWindow().setDecorFitsSystemWindows(false); else a.getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION); }
    private final Runnable sano = () -> Arranque.bien(this);
    /** Tocar «inicio» estando en el inicio: vuelve al dial. Si Nexa estaba oyendo o preguntando ahí, también la cierra: si no, seguía oyendo sin que se viera y el micrófono la apagaba en vez de abrirla. */
    private long atendia;
    @Override protected void onNewIntent(Intent n) { super.onNewIntent(n); setIntent(n); if (sencillo && !Arranque.fallando(this)) { recreate(); return; } if (i == null) return; if (n.hasCategory(Intent.CATEGORY_HOME) && (i.atiende() || atendia > 0 && android.os.SystemClock.uptimeMillis() - atendia < 1500)) aNexa("cancelar", new Bundle()); atendia = 0; reposo(); i.ir("inicio"); pantalla(n); buscando(false); v.pinta(); }
    @Override public void onBackPressed() { if (i == null) { super.onBackPressed(); return; } if (caja.getVisibility() == View.VISIBLE && caja.hasFocus() && !i.busca.isEmpty()) { caja.setText(""); return; } boolean q = i.atras(); v.pinta(); if (!q && !soyInicio(this)) super.onBackPressed(); }
    static boolean soyInicio(Context c) { ResolveInfo r = c.getPackageManager().resolveActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), PackageManager.MATCH_DEFAULT_ONLY); return r != null && c.getPackageName().equals(r.activityInfo.packageName); }

    // ── La hora, lo que sigue y los mensajes ──
    private final BroadcastReceiver reloj = new BroadcastReceiver() { @Override public void onReceive(Context c, Intent n) { poner(); } };
    private void poner() {
        i.despierta = despierta;        Calendar c = Calendar.getInstance(); double ya = c.get(Calendar.HOUR_OF_DAY) + c.get(Calendar.MINUTE) / 60.; Locale es = new Locale("es", "CO"); i.hora = DateFormat.format(DateFormat.is24HourFormat(this) ? "H:mm" : "h:mm", c).toString(); String f = new java.text.SimpleDateFormat("EEEE d 'de' MMMM", es).format(c.getTime()); i.fecha = f.substring(0, 1).toUpperCase(es) + f.substring(1);
        List<Inicio.Cosa> l = new ArrayList<>(); for (Inicio.Cosa x : hoy) if (x.hora >= ya) l.add(x); AlarmManager m = getSystemService(AlarmManager.class); AlarmManager.AlarmClockInfo a = m == null ? null : m.getNextAlarmClock();
        if (a != null) { Calendar q = Calendar.getInstance(); q.setTimeInMillis(a.getTriggerTime()); if (q.get(Calendar.DAY_OF_YEAR) == c.get(Calendar.DAY_OF_YEAR) && q.get(Calendar.YEAR) == c.get(Calendar.YEAR) && !yaEsta(a, l, q.get(Calendar.HOUR_OF_DAY) + q.get(Calendar.MINUTE) / 60.)) l.add(new Inicio.Cosa("Alarma", q.get(Calendar.HOUR_OF_DAY) + q.get(Calendar.MINUTE) / 60., "Reloj")); }
        l.sort((x, y) -> Double.compare(x.hora, y.hora)); i.cosas = l; i.siguiente = l.isEmpty() ? "" : "Siguiente: " + l.get(0).que.substring(0, 1).toLowerCase(es) + l.get(0).que.substring(1) + ", " + Inicio.decirHora(l.get(0).hora);
        List<Inicio.Mensaje> s = new ArrayList<>(); for (String[] x : ultimos) s.add(new Inicio.Mensaje(x[0], x[1])); i.mensajes = s; Map<String, int[]> n = cuentas; for (Inicio.App x : i.apps) x.nota = nota(x, n); for (Inicio.App x : i.dial) x.nota = nota(x, n); v.pinta();
    }
    /** Los recordatorios de Nexa suenan como alarma de Android: si ya vino con su nombre, no se cuenta otra vez como «Alarma». */
    private boolean yaEsta(AlarmManager.AlarmClockInfo a, List<Inicio.Cosa> l, double hora) { if (a.getShowIntent() == null || !getPackageName().equals(a.getShowIntent().getCreatorPackage())) return false; for (Inicio.Cosa x : l) if (Math.abs(x.hora - hora) < 1.5 / 60) return true; return false; }
    private static String nota(Inicio.App a, Map<String, int[]> n) { int q = a.id.indexOf('/'); int[] k = q < 0 ? null : n.get(a.id.substring(0, q)); if (k == null || a.vetada) return ""; int c = k[0]; return c + (k[1] == 1 ? c == 1 ? " mensaje" : " mensajes" : c == 1 ? " aviso" : " avisos"); }

    // ── Las apps ──
    private void listar() { final Context c = getApplicationContext(); new Thread(() -> { final List<Inicio.App> l = Apps.leer(c, new ArrayList<>(), this::vetada), d = Apps.dial(c, l); h.post(() -> { if (isDestroyed()) return; boolean primera = i.dial.isEmpty(); Inicio.App e = primera ? null : i.opcion(Math.max(0, i.elegida())); i.apps = l; i.dial = d; int q = -1; for (int k = 0; k < d.size(); k++) if (e != null ? d.get(k).id.equals(e.id) : d.get(k).id.startsWith("com.whatsapp/")) q = k; if (!i.modo.equals("grande")) i.elegir(q >= 0 ? q : Math.min(2, d.size() / 2)); poner(); Log.i(TAG, "inicio: " + l.size() + " apps, " + d.size() + " en el dial"); }); }, "apps").start(); }
    private final LauncherApps.Callback cambios = new LauncherApps.Callback() {
        @Override public void onPackageRemoved(String p, UserHandle u) { listar(); } @Override public void onPackageAdded(String p, UserHandle u) { listar(); } @Override public void onPackageChanged(String p, UserHandle u) { listar(); }
        @Override public void onPackagesAvailable(String[] p, UserHandle u, boolean r) { listar(); } @Override public void onPackagesUnavailable(String[] p, UserHandle u, boolean r) { listar(); }
    };
    @Override public void abrir(Inicio.App a) { if (a.id.equals("ajustes-os")) { i.ir("ajustes"); v.pinta(); return; } ir(Apps.abrir(a.id)); }
    @Override public void opciones(Inicio.App a) {
        if (a == null || !a.id.contains("/")) return; boolean esta = false; for (Inicio.App x : i.dial) esta |= x.id.equals(a.id); final boolean si = esta; String p = a.id.substring(0, a.id.indexOf('/')); String[] o = { si ? "Quitar del dial" : "Poner en el dial", "Información de la app", "Desinstalar" };
        new AlertDialog.Builder(this).setTitle(a.nombre).setItems(o, (d, k) -> { if (k == 0) { List<Inicio.App> l = new ArrayList<>(i.dial); if (si) { if (l.size() <= 3) { decir("Deja al menos tres en el dial."); return; } l.removeIf(x -> x.id.equals(a.id)); } else { if (l.size() >= 12) { decir("El dial ya tiene doce. Quita una primero."); return; } l.add(a); } i.dial = l; i.elegir(si ? Math.min(i.elegida(), l.size() - 1) : l.size() - 1); Apps.guardar(this, l); decir(a.nombre + (si ? " ya no está en el dial" : " está en el dial")); v.pinta(); } else ir(new Intent(k == 1 ? Settings.ACTION_APPLICATION_DETAILS_SETTINGS : Intent.ACTION_DELETE, Uri.parse("package:" + p))); }).show();
    }
    @Override public void llamar() { ir(new Intent(Intent.ACTION_DIAL)); }
    @Override public void emergencia() { SeguroActivity.emergencia(this, SeguroActivity.emergencia(this)); }
    private void ir(Intent n) { try { startActivity(n); } catch (RuntimeException e) { Log.w(TAG, "inicio: no abrió: " + e); decir("No pude abrirla."); } }
    @Override public void toque() { v.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK); }

    // ── Buscar ──
    private EditText campo() {
        EditText e = new EditText(this); e.setBackground(null); e.setTextColor(Inicio.CREMA); e.setHintTextColor(Inicio.GRIS); e.setHint("Busca una app"); e.setSingleLine(true); e.setImeOptions(EditorInfo.IME_ACTION_GO | EditorInfo.IME_FLAG_NO_EXTRACT_UI); e.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS); e.setIncludeFontPadding(false); e.setPadding(0, 0, 0, 0); e.setGravity(android.view.Gravity.CENTER_VERTICAL); try { e.setTypeface(android.graphics.Typeface.createFromAsset(getAssets(), "outfit-400.ttf")); } catch (RuntimeException ignorada) { /* con la letra del celular */ } e.setVisibility(View.GONE);
        e.addTextChangedListener(new TextWatcher() { @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) { } @Override public void onTextChanged(CharSequence s, int a, int b, int c) { } @Override public void afterTextChanged(Editable s) { i.buscar(s.toString()); v.pinta(); } });
        e.setOnEditorActionListener((x, a, k) -> { Inicio.App p = i.primera(); if (p != null) abrir(p); return true; }); return e;
    }
    /** La caja de verdad va justo encima de la dibujada. */
    private void ubicar() { boolean si = i.hayLista(); i.campoPropio = si; if (!si) { if (caja.getVisibility() != View.GONE) caja.setVisibility(View.GONE); return; } double k = v.escala(); double[] c = i.cajaBuscar(); FrameLayout.LayoutParams p = new FrameLayout.LayoutParams((int) (c[2] * k), (int) (c[3] * k)); p.leftMargin = (int) (v.corrida() + c[0] * k); p.topMargin = (int) (c[1] * k); caja.setTextSize(0, (float) (17 * k)); caja.setLayoutParams(p); caja.setVisibility(View.VISIBLE); v.pinta(); }
    @Override public void buscando(boolean si) { InputMethodManager m = getSystemService(InputMethodManager.class); if (caja.length() > 0) caja.setText(""); v.post(() -> { ubicar(); if (si && i.hayLista()) { caja.requestFocus(); if (m != null) m.showSoftInput(caja, 0); } else { caja.clearFocus(); if (m != null) m.hideSoftInputFromWindow(v.getWindowToken(), 0); } }); }

    // ── Nexa ──
    @Override public void hablar() { v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY); if (aNexa("toque", new Bundle())) return; Intent n = nexa(); if (n == null) decir("No pude abrir a Nexa."); else ir(n); }
    @Override public void cancelar() { aNexa("cancelar", new Bundle()); reposo(); v.pinta(); }
    @Override public void elige(int k, String s) { Bundle b = new Bundle(); b.putInt("n", k); b.putString("texto", s); aNexa("elige", b); reposo(); v.pinta(); }
    private void reposo() { if (i != null) i.reposo(); h.removeCallbacks(callar); } private final Runnable callar = () -> { reposo(); v.pinta(); };
    /** Lo que Nexa manda por el puente mientras el inicio está al frente. true si esto era para el inicio. */
    static void orden(Bundle b) { InicioActivity a = abierta; if (a != null && a.i != null) a.h.post(() -> a.recibe(b)); }
    private void recibe(Bundle b) {
        String op = b.getString("op", ""), t = b.getString("texto", ""); double s = b.getDouble("segundos", 0); if (t.length() > 2000) t = t.substring(0, 2000);
        if (op.equals("inicio")) { if (t.equals("volver")) usar(false); else if (PANTALLAS.contains(t)) { i.ir(t); buscando(false); v.pinta(); } return; }
        if (!frente) return; h.removeCallbacks(callar); i.nexa(op, t, b.getString("titulo", ""), b.getStringArray("opciones"), b.getDouble("n", -1)); if (op.equals("decir")) h.postDelayed(callar, (long) (Math.max(3, s) * 1000) + 2500); else if (op.equals("acabar") || op.equals("fallar")) h.postDelayed(callar, op.equals("acabar") ? 1300 : 5000); v.pinta();
    }

    // ── Leer en voz alta ──
    @Override public void leer() { StringBuilder s = new StringBuilder(); for (Inicio.Cosa c : i.cosas) s.append(Inicio.decirHora(c.hora)).append(", ").append(c.que).append(". "); if (!i.mensajes.isEmpty()) s.append("Mensajes. "); for (Inicio.Mensaje m : i.mensajes) s.append(m.quien).append(": ").append(m.que).append(". "); hablado(s.length() == 0 ? "No tienes nada pendiente." : s.toString()); }
    private void decir(String s) { android.widget.Toast.makeText(this, s, android.widget.Toast.LENGTH_LONG).show(); }

    // ── Ajustes y salida ──
    @Override public void ajuste(String q) {
        switch (q) {
            case "modo": Apps.prefs(this).edit().putString("modo", i.modo).apply(); v.announceForAccessibility(Inicio.MODOS.get(i.modo)); break;
            case "avisos": ir(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)); break;
            case "voz": hablado("Puedes usar todo sin mirar. Di Nexa, y lo que necesites: llama a alguien, abre una app, léeme los mensajes, qué me falta hoy. Para volver a tu inicio de siempre, di: Nexa, vuelve a mi inicio."); break;
            case "mano": { Intent n = mano(); if (n != null) ir(n); break; }
            case "camara": ir(new Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); break;
            case "chats": { for (Inicio.App a : i.apps) if (a.id.startsWith("com.whatsapp/")) { abrir(a); return; } ir(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_APP_MESSAGING).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); break; }
            default: break;
        }
    }
    @Override public void usar(boolean si) {
        if (!si) { decir("Volviste a tu inicio de siempre."); SeguroActivity.devolver(this); return; }
        getPackageManager().setComponentEnabledSetting(new ComponentName(this, SeguroActivity.CASA), PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP); final RoleManager r = Build.VERSION.SDK_INT >= 29 ? getSystemService(RoleManager.class) : null;
        // Android tarda un instante en ver el nuevo inicio; ahí pregunta con su propia ventana
        h.postDelayed(() -> { try { if (Build.VERSION.SDK_INT >= 29 && r != null && r.isRoleAvailable(RoleManager.ROLE_HOME) && !r.isRoleHeld(RoleManager.ROLE_HOME)) startActivityForResult(r.createRequestRoleIntent(RoleManager.ROLE_HOME), 9); else ir(new Intent(Settings.ACTION_HOME_SETTINGS)); } catch (RuntimeException e) { ir(new Intent(Settings.ACTION_HOME_SETTINGS)); } }, 400);
    }
    /** Si dijo que no, Lurveta OS deja de ofrecerse como inicio: así Android no pregunta en cada toque. */
    @Override protected void onActivityResult(int q, int r, Intent d) { super.onActivityResult(q, r, d); if (q != 9) return; if (r != RESULT_OK && !soyInicio(this)) getPackageManager().setComponentEnabledSetting(new ComponentName(this, SeguroActivity.CASA), PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP); i.esInicio = soyInicio(this); v.pinta(); }
    @Override public void encargo(String q, String d) { }
}
