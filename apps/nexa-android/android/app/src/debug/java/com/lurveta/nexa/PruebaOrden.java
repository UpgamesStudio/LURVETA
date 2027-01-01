package com.lurveta.nexa;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

// Solo en la versión de prueba y no exportado (otras apps no pueden llamarlo): deja probar las manos y los
// avisos de Nexa desde adb en el emulador de GitHub, sin iniciar sesión y contra un servidor simulado.
//   adb root
//   adb shell am broadcast -n com.lurveta.nexa/.PruebaOrden --es pasos '[{"tipo":"inicio"}]'
//   adb shell am broadcast -n com.lurveta.nexa/.PruebaOrden --es api http://10.0.2.2:8787 --es token x --es usuario prueba --es avisos 1
//   adb shell am broadcast -n com.lurveta.nexa/.PruebaOrden --es tarea 'abre los ajustes'
//   … --es foto 1 (toma la captura)   … --es olvida 1 (vuelve a probar /nexus/plan y /nexus/pantalla)   … --es estado x
//   … --es falso 1   (abre la app de mensajería de mentira)   … --es datos 1 (qué hay guardado, sin valores)
//   … --es pedir 'busca arepas en google'   (como si se escribiera)   … --es voz 'nexa bloquea el celular'   (como si se oyera)   … --es panel 1
public class PruebaOrden extends BroadcastReceiver {
    // Un tono continuo por el canal de música durante unos segundos: para Nexa es «otra app que suena»
    private static volatile boolean pararSonido, enPausa;
    private static android.media.session.MediaSession botones;
    // Lo mismo, pero como una app de música de verdad: atiende las teclas de pausa y de reproducir (0.6, punto 22)
    private static void sonarComoMusica(Context app, int segundos) {
        try {
            if (botones != null) { botones.release(); botones = null; }
            final android.media.session.MediaSession s = new android.media.session.MediaSession(app, "nexa-prueba");
            final android.media.session.PlaybackState.Builder st = new android.media.session.PlaybackState.Builder().setActions(android.media.session.PlaybackState.ACTION_PLAY | android.media.session.PlaybackState.ACTION_PAUSE | android.media.session.PlaybackState.ACTION_PLAY_PAUSE);
            s.setCallback(new android.media.session.MediaSession.Callback() {
                @Override public void onPause() { enPausa = true; s.setPlaybackState(st.setState(android.media.session.PlaybackState.STATE_PAUSED, 0, 0f).build()); Log.i("ManosNexa", "prueba: SUENA en pausa (tecla)"); }
                @Override public void onPlay() { enPausa = false; s.setPlaybackState(st.setState(android.media.session.PlaybackState.STATE_PLAYING, 0, 1f).build()); Log.i("ManosNexa", "prueba: SUENA sigue (tecla)"); }
            });
            s.setPlaybackState(st.setState(android.media.session.PlaybackState.STATE_PLAYING, 0, 1f).build());
            s.setActive(true);
            botones = s;
        } catch (Exception e) { Log.i("ManosNexa", "prueba: sin sesión de música: " + e); }
        sonar(segundos);
    }
    private static void sonar(final int segundos) {
        pararSonido = false; enPausa = false;
        new Thread(() -> {
            android.media.AudioTrack pista = null;
            try {
                int hz = 22050, n = hz / 2;
                short[] onda = new short[n];
                for (int k = 0; k < n; k++) onda[k] = (short) (Math.sin(2 * Math.PI * 440 * k / hz) * 2000);
                pista = new android.media.AudioTrack.Builder()
                    .setAudioAttributes(new android.media.AudioAttributes.Builder().setUsage(android.media.AudioAttributes.USAGE_MEDIA).setContentType(android.media.AudioAttributes.CONTENT_TYPE_MUSIC).build())
                    .setAudioFormat(new android.media.AudioFormat.Builder().setEncoding(android.media.AudioFormat.ENCODING_PCM_16BIT).setSampleRate(hz).setChannelMask(android.media.AudioFormat.CHANNEL_OUT_MONO).build())
                    .setTransferMode(android.media.AudioTrack.MODE_STREAM).setBufferSizeInBytes(n * 2).build();
                pista.play();
                Log.i("ManosNexa", "prueba: SUENA de verdad " + segundos + " s");
                long fin = android.os.SystemClock.uptimeMillis() + segundos * 1000L;
                boolean pausada = false;
                while (android.os.SystemClock.uptimeMillis() < fin && !pararSonido) {
                    if (enPausa) { if (!pausada) { pista.pause(); pausada = true; } try { Thread.sleep(100); } catch (InterruptedException ignorada) { break; } continue; }
                    if (pausada) { pista.play(); pausada = false; }
                    pista.write(onda, 0, n);
                }
            } catch (Exception e) {
                Log.i("ManosNexa", "prueba: no pudo sonar: " + e);
            } finally {
                try { if (pista != null) { pista.stop(); pista.release(); } } catch (Exception ignorada) { /* ya estaba suelta */ }
                try { if (botones != null) { botones.release(); botones = null; } } catch (Exception ignorada) { /* ya estaba suelta */ }
                Log.i("ManosNexa", "prueba: SUENA terminó");
            }
        }).start();
    }

    @Override
    public void onReceive(Context c, Intent i) {
        try {
            final Context app = c.getApplicationContext();
            // El alma (punto 32) cambia lo que dice: las pruebas de siempre esperan las frases de siempre, así que con
            // pruebas va apagada salvo que una escena la pida («--es alma si»)
            if (i.hasExtra("alma")) { Alma.enPrueba = "si".equals(i.getStringExtra("alma")) ? 1 : 0; Log.i("ManosNexa", "prueba: alma=" + (Alma.enPrueba == 1 ? "si" : "no")); return; }
            if (Alma.enPrueba < 0) Alma.enPrueba = 0;
            // Punto 41, «Contesto por ti»: contestar al segundo, mirar la hora y Lurveta seguido, y empezar de cero
            if (i.hasExtra("contesto_ritmo")) { ContestoNexa.pruebaRitmoMs = Long.parseLong(i.getStringExtra("contesto_ritmo")); Log.i("ManosNexa", "prueba: contesto a los " + ContestoNexa.pruebaRitmoMs + " ms"); return; }
            // 0.7: quita los WhatsApp de mentira de la barra, para que la foto no muestre lo que escribieron («todo»: también los de Nexa, para que cada foto muestre uno)
            if (i.hasExtra("wa_quita")) { if ("todo".equals(i.getStringExtra("wa_quita"))) ((android.app.NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE)).cancelAll(); android.app.NotificationManager nq = (android.app.NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE); for (android.service.notification.StatusBarNotification n : nq.getActiveNotifications()) if ("wafalso".equals(n.getTag())) nq.cancel("wafalso", n.getId()); return; }
            if (i.hasExtra("contesto_sin_exactas")) { ContestoNexa.pruebaSinExactas = "si".equals(i.getStringExtra("contesto_sin_exactas")); ContestoNexa.volver(app); Log.i("ManosNexa", "prueba: contesto sin alarmas exactas=" + ContestoNexa.pruebaSinExactas); return; }
            if (i.hasExtra("contesto_vigia")) { ContestoNexa.pruebaVigiaMs = Long.parseLong(i.getStringExtra("contesto_vigia")); Log.i("ManosNexa", "prueba: contesto mira cada " + ContestoNexa.pruebaVigiaMs + " ms"); return; }
            // 0.7: el horario de «Contesto por ti», como si fuera su hora: empieza en este minuto y dura dos horas; o solo lo que hay guardado
            if (i.hasExtra("contesto_hora")) {
                android.content.SharedPreferences ph = app.getSharedPreferences("nexa_ausencia", 0);
                if ("ya".equals(i.getStringExtra("contesto_hora"))) { java.util.Calendar q = java.util.Calendar.getInstance(); int m0 = q.get(java.util.Calendar.HOUR_OF_DAY) * 60 + q.get(java.util.Calendar.MINUTE); ph.edit().putString("horario", "127," + m0 + "," + (m0 + 120) % 1440 + ",0,1").commit(); }
                if (!"mira".equals(i.getStringExtra("contesto_hora"))) TratoNexa.alSonar(app);
                Log.i("ManosNexa", "prueba: horario " + ph.getString("horario", "ninguno") + ", encendida " + ContestoNexa.encendida(app) + ", tratos " + TratoNexa.tratos(app).size()); return;
            }
            if (i.hasExtra("contesto_borrar")) { ContestoNexa.borrarParaPrueba(app, "todo".equals(i.getStringExtra("contesto_borrar"))); Log.i("ManosNexa", "prueba: contesto por ti, de cero"); return; }
            if (i.hasExtra("libre")) { ManosNexa mm = ManosNexa.viva; String no = mm == null ? "sin manos" : mm.libreParaPrueba(); Log.i("ManosNexa", "prueba: libre=" + (no == null ? "si" : "no (" + no + ")")); return; }
            if (i.hasExtra("calla")) { ManosNexa mm = ManosNexa.viva; Log.i("ManosNexa", "prueba: hablar primero: " + (mm == null ? "sin manos" : mm.porQueCallaParaPrueba())); return; }
            if (i.hasExtra("olvida_cierre")) { ManosNexa mm = ManosNexa.viva; if (mm != null) mm.olvidarCierreParaPrueba(); Log.i("ManosNexa", "prueba: como si nadie la hubiera cerrado"); return; }
            if (i.hasExtra("contesto_vence")) { ContestoNexa.vencerParaPrueba(app); Log.i("ManosNexa", "prueba: contesto por ti vence ya"); return; }
            // Punto 34, costumbres: una app que hace de juego, un reloj fijo «dia|hora|minuto», días vistos y revisar ya
            if (i.hasExtra("costumbre_tipo")) { ManosNexa.pruebaCostumbreTipo = i.getStringExtra("costumbre_tipo"); Log.i("ManosNexa", "prueba: costumbre tipo " + ManosNexa.pruebaCostumbreTipo); return; }
            if (i.hasExtra("costumbre_reloj")) { String r = i.getStringExtra("costumbre_reloj"); ManosNexa.pruebaCostumbreReloj = "real".equals(r) ? null : r; Log.i("ManosNexa", "prueba: costumbre reloj " + r); return; }
            if (i.hasExtra("costumbre_vio")) {
                String[] p = i.getStringExtra("costumbre_vio").split("\\|");
                Costumbres x = ManosNexa.costumbres(app);
                x.vio(p[0], p[1], p[2], Integer.parseInt(p[3]), Integer.parseInt(p[4]));
                ManosNexa.guardar(app, x);
                Log.i("ManosNexa", "prueba: costumbre vista el día " + p[3] + " a las " + p[4]);
                return;
            }
            // La segunda revisión del nombre: la regla del texto (sin micrófono) y apagarlo o prenderlo
            if (i.hasExtra("oido_texto_regla")) { Log.i("ManosNexa", "prueba: el texto " + (NombreOido.llama(i.getStringExtra("oido_texto_regla")) ? "llama" : "no llama")); return; }
            if (i.hasExtra("oido_texto_apagado")) { app.getSharedPreferences("nexa", Context.MODE_PRIVATE).edit().putBoolean("oido_texto_apagado", "1".equals(i.getStringExtra("oido_texto_apagado"))).commit(); Log.i("ManosNexa", "prueba: oído por texto apagado=" + i.getStringExtra("oido_texto_apagado")); return; }
            if (i.hasExtra("costumbre_borrar")) { app.getSharedPreferences("nexa_costumbres", Context.MODE_PRIVATE).edit().clear().commit(); Log.i("ManosNexa", "prueba: costumbres borradas"); return; }
            // Pruebas de la pública. «navegador caso»: qué hay de verdad dentro de la página del navegador, sin contar su barra ni lo de Nexa
            if (i.hasExtra("navegador")) {
                final ManosNexa mm = ManosNexa.viva; if (mm == null) return; final String n = i.getStringExtra("navegador"), tit = i.hasExtra("titulo") ? i.getStringExtra("titulo").toLowerCase(java.util.Locale.ROOT) : null;
                new Thread(() -> {
                    int[] va = new int[3]; StringBuilder b = new StringBuilder();
                    for (android.view.accessibility.AccessibilityWindowInfo w : mm.getWindows()) { android.view.accessibility.AccessibilityNodeInfo r = w.getRoot(); if (r != null && "com.android.chrome".contentEquals(String.valueOf(r.getPackageName()))) enPagina(r, false, 0, va, b, tit); }
                    Log.i("NexaVe", "navegador " + n + ": páginas=" + va[0] + " textos=" + va[1] + (tit == null ? "" : " título=" + (va[2] > 0 ? "si" : "no")) + " «" + b + "»");
                }).start(); return;
            }
            // «precios 1», después de «web tienda»: el catálogo sale del servidor de prueba, no de los datos fijos. «web_texto 1»: todo lo que dice la pantalla de la app
            if (i.hasExtra("precios") || i.hasExtra("web_texto")) {
                final boolean precios = i.hasExtra("precios");
                new Thread(() -> {
                    final Red.Respuesta r = precios ? Red.pedir(app, "GET", "/tienda/catalogo", null, 8000) : null, pl = precios ? Red.pedir(app, "GET", "/nexus/app/plan", null, 8000) : null;
                    final String js = precios ? "(function(){var C=" + r.json + ",P=" + pl.json + ",o=window.fetch;window.fetch=function(u,x){var s=String(u&&u.url||u),d=/\\/tienda\\/catalogo/.test(s)?C:/\\/nexus\\/app\\/plan/.test(s)&&P.funciones?P:null;return d?Promise.resolve(new Response(JSON.stringify(d),{status:200,headers:{'content-type':'application/json'}})):o.apply(this,arguments)};return 'catálogo del servidor, '+(C.planes||[]).length+' planes, '+(P.funciones||[]).length+' funciones'})()"
                        // lo que dice la pantalla, y qué textos quedan encima de otros
                        : "(function(){var p=" + V + ";if(!p)return 'dice: sin pantalla';var h=[].slice.call(p.querySelectorAll('*')).filter(function(e){return [].some.call(e.childNodes,function(n){return n.nodeType===3&&n.nodeValue.trim()})}).map(function(e){var r=document.createRange();r.selectNodeContents(e);return [e.textContent.trim().slice(0,28),r.getBoundingClientRect(),e]}).filter(function(x){return x[1].width>1&&x[1].height>1}),m=[];"
                        + "for(var i=0;i<h.length;i++)for(var j=i+1;j<h.length;j++){var a=h[i][1],b=h[j][1];if(h[i][2].contains(h[j][2])||h[j][2].contains(h[i][2]))continue;if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>3&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>3)m.push(h[i][0]+' + '+h[j][0])}"
                        + "return 'encimados: '+m.length+' ['+m.slice(0,6).join(' | ')+'] dice: '+p.innerText.replace(/\\s+/g,' ').slice(0,1500)})()";
                    new android.os.Handler(android.os.Looper.getMainLooper()).post(() -> {
                        android.webkit.WebView w = null; for (android.view.View v : android.view.inspector.WindowInspector.getGlobalWindowViews()) if (w == null) w = web(v);
                        if (w == null) { Log.i("ManosNexa", "prueba: web sin página"); return; }
                        w.evaluateJavascript(js, t -> Log.i("ManosNexa", "prueba: web " + t));
                    });
                }).start(); return;
            }
            // Lo que hay en la pantalla, visto por Nexa. «uiautomator dump» apaga la accesibilidad mientras mira, y con ella a Nexa
            if (i.hasExtra("ventanas")) { final String vt = i.getStringExtra("ventanas"); new Thread(() -> ventanas(vt)).start(); return; }
            if (i.hasExtra("que_se_ve")) {
                final ManosNexa mm = ManosNexa.viva; if (mm == null) return;
                final String n = i.getStringExtra("que_se_ve"); new Thread(() -> { Log.i("NexaVe", "vuelta " + n); for (android.view.accessibility.AccessibilityWindowInfo w : mm.getWindows()) nodos(w.getRoot(), 0); Log.i("NexaVe", "fin " + n); }).start(); return;
            }
            if (i.hasExtra("costumbre_revisar")) { final ManosNexa mm = ManosNexa.viva; if (mm != null) new Thread(() -> mm.revisarCostumbres(true)).start(); return; }
            if (i.hasExtra("api")) Ajustes.apiPrueba(app, i.getStringExtra("api"));
            if (i.hasExtra("token")) Ajustes.sesion(app, i.getStringExtra("token"), i.getStringExtra("usuario"));
            // 0.7, lámina 9: la sesión de prueba entra con los Términos ya aceptados, salvo que el tramo pida probarlos («sin_terminos 1»)
            if (i.hasExtra("token") && BuildConfig.PUBLICA && !"1".equals(i.getStringExtra("sin_terminos"))) TerminosNexa.guardar(app, "T9.3-P4.8");
            // Mantener la tecla de volumen un tiempo exacto («subir 3600»): el emulador no siempre deja mantenerla con «input»
            if (i.hasExtra("tecla_terminos")) {
                String[] t = i.getStringExtra("tecla_terminos").split(" ");
                final int k = "subir".equals(t[0]) ? android.view.KeyEvent.KEYCODE_VOLUME_UP : android.view.KeyEvent.KEYCODE_VOLUME_DOWN;
                final long ms = t.length > 1 ? Long.parseLong(t[1]) : 3600;
                final android.os.Handler h = new android.os.Handler(android.os.Looper.getMainLooper());
                final long d = android.os.SystemClock.uptimeMillis();
                Log.i("ManosNexa", "prueba: mantengo «" + t[0] + "» " + ms + " ms");
                h.post(() -> TerminosNexa.tecla(app, new android.view.KeyEvent(d, d, android.view.KeyEvent.ACTION_DOWN, k, 0)));
                h.postDelayed(() -> TerminosNexa.tecla(app, new android.view.KeyEvent(d, android.os.SystemClock.uptimeMillis(), android.view.KeyEvent.ACTION_UP, k, 0)), ms);
                return;
            }
            if (i.hasExtra("terminos_ver")) { Log.i("ManosNexa", "prueba: términos guardados=«" + TerminosNexa.guardada(app) + "»"); return; }
            if (i.hasExtra("terminos")) { TerminosNexa.guardar(app, i.getStringExtra("terminos")); Log.i("ManosNexa", "prueba: términos=" + TerminosNexa.guardada(app)); return; }
            Log.i("ManosNexa", "prueba: api=" + Ajustes.api(app));
            if (ManosNexa.viva != null) ManosNexa.viva.revisarLlamadas();      // por si los permisos de teléfono llegaron después de encender el servicio
            if ("1".equals(i.getStringExtra("avisos"))) {
                AvisosNexa.encender(app);
                Log.i("ManosNexa", "prueba: avisos encendidos, permiso=" + AvisosNexa.permiso(app));
                final PendingResult pendiente = goAsync();
                new Thread(() -> {
                    try { Log.i("ManosNexa", "prueba: avisos=" + AvisosNexa.revisar(app)); } catch (Throwable t) { Log.e("ManosNexa", "prueba: fallo al revisar", t); }
                    pendiente.finish();
                }).start();
            }
            if (i.hasExtra("escucha")) { if ("1".equals(i.getStringExtra("escucha"))) EscuchaNexa.encender(app); else EscuchaNexa.apagar(app); }
            // El oído de «nexa» (punto 19): lo que le pasa en un teléfono que cierra o duerme a Nexa
            if (i.hasExtra("escucha_cae")) { Log.i("ManosNexa", "prueba: el servicio de escucha se cae"); app.stopService(new Intent(app, EscuchaNexa.class)); return; }
            if (i.hasExtra("escucha_sin_arranque")) { EscuchaNexa.pruebaSinArranque = "1".equals(i.getStringExtra("escucha_sin_arranque")); EscuchaNexa.negado = false; Log.i("ManosNexa", "prueba: el servicio de escucha no arranca=" + EscuchaNexa.pruebaSinArranque); return; }
            if (i.hasExtra("oido_sin_micro")) { OidoClave.pruebaSinMicro = "1".equals(i.getStringExtra("oido_sin_micro")); Log.i("ManosNexa", "prueba: el micrófono no se deja usar=" + OidoClave.pruebaSinMicro); return; }
            // 0.6, su captura del micrófono «activo» sin respuesta: el reconocedor oye plano y la sonda dice si llegan ceros o ruido
            if (i.hasExtra("oido_plano")) { OidoClave.pruebaPlano = "1".equals(i.getStringExtra("oido_plano")); Log.i("ManosNexa", "prueba: el micrófono se oye plano=" + OidoClave.pruebaPlano); return; }
            if (i.hasExtra("oido_sonda")) { String v = i.getStringExtra("oido_sonda"); OidoClave.pruebaSonda = "real".equals(v) ? null : v; Log.i("ManosNexa", "prueba: la sonda del micrófono contesta " + v); return; }
            // 0.6: el reconocimiento dentro del teléfono «está» pero contesta siempre un error de idioma; el del sistema, uno de red; o todo sano
            if (i.hasExtra("oido_error_local")) { OidoClave.pruebaErrorLocal = Integer.parseInt(i.getStringExtra("oido_error_local")); Log.i("ManosNexa", "prueba: el reconocimiento dentro del teléfono contesta error " + OidoClave.pruebaErrorLocal); return; }
            if (i.hasExtra("oido_error_sistema")) { OidoClave.pruebaErrorSistema = Integer.parseInt(i.getStringExtra("oido_error_sistema")); Log.i("ManosNexa", "prueba: el reconocedor del sistema contesta error " + OidoClave.pruebaErrorSistema); return; }
            // 0.6.1: el oído propio. En el emulador no hay micrófono: con «oido_propio 1» corre en modo de prueba y lo
            // que «oye» llega con «oido_propio_oye». «oido_propio_diario» escribe el registro corto de la escucha.
            if (i.hasExtra("oido_propio")) { OidoPropio.prueba = "1".equals(i.getStringExtra("oido_propio")); if (!OidoPropio.prueba && OidoPropio.activo != null) OidoPropio.activo.parar(); Log.i("ManosNexa", "prueba: oído propio de prueba=" + OidoPropio.prueba + " hay modelo=" + OidoPropio.hay(app)); return; }
            if (i.hasExtra("oido_propio_oye")) { OidoPropio p = OidoPropio.activo; Log.i("ManosNexa", "prueba: el oído propio recibe una frase" + (p == null ? " (no hay oído propio)" : "")); if (p != null) p.pruebaOye(i.getStringExtra("oido_propio_oye")); return; }
            if (i.hasExtra("oido_propio_sordo")) { OidoPropio.pruebaSordo = "1".equals(i.getStringExtra("oido_propio_sordo")); Log.i("ManosNexa", "prueba: el oído propio solo recibe ceros=" + OidoPropio.pruebaSordo); return; }
            // 0.6.3: el oído propio con el micrófono de verdad del emulador (no modo de prueba), y lo que vería la app
            if (i.hasExtra("oido_real")) { boolean si = "1".equals(i.getStringExtra("oido_real")); OidoPropio.prueba = false; OidoPropio.pruebaMicReal = si; if (!si && OidoPropio.activo != null) OidoPropio.activo.parar(); Log.i("ManosNexa", "prueba: oído propio con el micrófono del emulador=" + si); return; }
            if (i.hasExtra("estado_escucha")) {
                ManosNexa v = ManosNexa.viva; OidoPropio p = OidoPropio.activo;
                Log.i("ManosNexa", "prueba: estado de la escucha (" + i.getStringExtra("estado_escucha") + "): interruptor=" + Ajustes.escucha(app) + " oyendo=" + (v != null && v.oyendoNexa())
                    + " oído propio=" + (p != null && p.vivo()) + " con micrófono=" + (p != null && p.conMicrofono()) + " aperturas=" + OidoPropio.aperturas
                    + " nota=«" + (v == null ? "" : v.oidoCorto()) + "»");
                return;
            }
            // 0.6.2: el detector propio de verdad (modelos de la APK), con un audio grabado en vez del micrófono
            if (i.hasExtra("oido_archivo")) { final String f = i.getStringExtra("oido_archivo"); new Thread(() -> oirArchivo(app, f, false), "nexa-oido-archivo").start(); return; }
            // 0.6.10: tras despertar, el micrófono se suelta y se vuelve a abrir varias veces en un cuarto callado: no debe despertarse sola
            if (i.hasExtra("oido_archivo_reabrir")) { final String f = i.getStringExtra("oido_archivo_reabrir"); new Thread(() -> oirArchivo(app, f, true), "nexa-oido-archivo").start(); return; }
            if (i.hasExtra("oido_propio_diario")) { String d = DiarioOido.leer(app); Log.i("ManosNexa", "prueba: registro de la escucha con " + (d.isEmpty() ? 0 : d.split("\n").length) + " líneas"); for (String l : d.split("\n")) Log.i("ManosNexa", "prueba: diario " + l); return; }
            if (i.hasExtra("oido_oye")) {
                // Lo que entregaría el reconocedor del oído de «nexa»: varias versiones de lo mismo, separadas por |
                OidoClave o = OidoClave.activo;
                Log.i("ManosNexa", "prueba: el oído de «nexa» recibe " + i.getStringExtra("oido_oye").split("\\|").length + " versiones" + (o == null ? " (no hay oído)" : ""));
                if (o != null) o.pruebaResultados(i.getStringExtra("oido_oye").split("\\|"));
                return;
            }
            if (i.hasExtra("oido_sano")) { OidoClave.pruebaSano = "1".equals(i.getStringExtra("oido_sano")); Log.i("ManosNexa", "prueba: el reconocedor oye bien=" + OidoClave.pruebaSano); return; }
            if (i.hasExtra("oido_trabado")) { OidoClave.pruebaTrabado = "1".equals(i.getStringExtra("oido_trabado")); Log.i("ManosNexa", "prueba: el oído se traba=" + OidoClave.pruebaTrabado); return; }
            if (i.hasExtra("oido_pausa")) { Log.i("ManosNexa", "prueba: una pausa que nadie suelta"); OidoClave.pausa(true); return; }
            if (i.hasExtra("vigia_ms")) { ManosNexa.pruebaVigiaMs = Long.parseLong(i.getStringExtra("vigia_ms")); Log.i("ManosNexa", "prueba: el vigilante mira cada " + ManosNexa.pruebaVigiaMs + " ms"); return; }
            if (i.hasExtra("oido_estado")) {
                ManosNexa v = ManosNexa.viva; OidoClave o = OidoClave.activo;
                Log.i("ManosNexa", "prueba: oído=" + (v == null ? "sin manos" : v.oidoEstado()) + " desde=" + (o == null ? "nadie" : o.desde) + " ajuste=" + Ajustes.escucha(app) + " pausa=" + OidoClave.enPausa() + " (" + i.getStringExtra("oido_estado") + ")" + (v == null ? "" : " nota=«" + v.oidoNota() + "»"));
                return;
            }
            // 0.6.7, actualizaciones: sin instalador de verdad en el emulador, y una consulta a mano («version_consulta 1»)
            if (i.hasExtra("actualizar_prueba")) { ActualizarNexa.pruebaSinInstalar = "1".equals(i.getStringExtra("actualizar_prueba")); Log.i("ManosNexa", "prueba: actualizar sin instalador=" + ActualizarNexa.pruebaSinInstalar); return; }
            // 0.6.10: «cortes nombre»: mira lo que Nexa tiene pintado fuera de la app y dice qué texto quedó cortado (con la letra en grande)
            if (i.hasExtra("cortes")) { new android.os.Handler(android.os.Looper.getMainLooper()).post(() -> cortes(app, i.getStringExtra("cortes"))); return; }
            // 0.6.10: la página de la app, que en el Android de prueba no sale en las capturas: «web interruptor» toca «Lectura clara» en Ajustes y «web pantalla» dice qué hay («web todo», entero);
            // «web_foto nombre» la dibuja en un PNG (files/nombre.png)
            if (i.hasExtra("web") || i.hasExtra("web_foto")) {
                new android.os.Handler(android.os.Looper.getMainLooper()).post(() -> {
                    android.webkit.WebView w = null;
                    for (android.view.View v : android.view.inspector.WindowInspector.getGlobalWindowViews()) if (w == null) w = web(v);
                    if (w == null) { Log.i("ManosNexa", "prueba: web sin página"); return; }
                    if ("suave".equals(i.getStringExtra("web"))) { w.setLayerType(android.view.View.LAYER_TYPE_SOFTWARE, null); Log.i("ManosNexa", "prueba: web, pintada sin la tarjeta gráfica"); return; }      // la del emulador se cae pintando esta página
                    // 0.7, la pregunta antes de pagar: «web compra:caso» (la tienda de mentira), «web pagos» (cuántas peticiones de pago salieron), «web foco» y «web dedo:Pagar» (dónde queda ese botón, para tocarlo de verdad)
                    if (i.hasExtra("web") && i.getStringExtra("web").matches("(?s)compra:.*|pagos|foco|dedo:.*")) {
                        String q = i.getStringExtra("web"), x = q.replaceFirst("^\\w+:?", ""), k = org.json.JSONObject.quote(x);
                        int[] en = new int[2]; w.getLocationOnScreen(en);
                        w.evaluateJavascript(q.startsWith("compra:") ? WEB_COMPRA.replace("%T", k) : "pagos".equals(q) ? "'peticiones de pago='+(window.__pagos||[]).length+' '+JSON.stringify(window.__pagos||[])" : "foco".equals(q) ? WEB_FOCO
                            : WEB_DEDO.replace("%T", org.json.JSONObject.quote(x.toLowerCase(java.util.Locale.ROOT))).replace("%X", "" + en[0]).replace("%Y", "" + en[1]), r -> Log.i("ManosNexa", "prueba: web dio " + r)); return; }
                    if (i.hasExtra("web")) { String q = i.getStringExtra("web"); w.evaluateJavascript("interruptor".equals(q) ? WEB_INTERRUPTOR : "tienda".equals(q) ? WEB_TIENDA : q.startsWith("terminos:") ? WEB_TERMINOS.replace("%M", org.json.JSONObject.quote(q.substring(9))).replace("%L", "true") : q.startsWith("terminos-modo:") ? WEB_TERMINOS.replace("%M", org.json.JSONObject.quote(q.substring(14))).replace("%L", "false") : q.startsWith("toca:") ? WEB_TOCA.replace("%T", org.json.JSONObject.quote(q.substring(5).toLowerCase(java.util.Locale.ROOT))) : q.startsWith("escribe:") ? WEB_ESCRIBE.replace("%T", org.json.JSONObject.quote(q.substring(8))) : "todo".equals(q) ? WEB_PANTALLA.replace("120", "900") : WEB_PANTALLA, r -> Log.i("ManosNexa", "prueba: web dio " + r)); return; }
                    try {
                        android.graphics.Bitmap b = android.graphics.Bitmap.createBitmap(w.getWidth(), w.getHeight(), android.graphics.Bitmap.Config.ARGB_8888);
                        w.draw(new android.graphics.Canvas(b));
                        java.io.FileOutputStream f = new java.io.FileOutputStream(new java.io.File(app.getExternalFilesDir(null), i.getStringExtra("web_foto") + ".png"));
                        b.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, f); f.close();
                        Log.i("ManosNexa", "prueba: web, foto lista");
                    } catch (Throwable e) { Log.i("ManosNexa", "prueba: web sin foto: " + e); }
                });
                return;
            }
            // 0.6.10: «lectura si | no | sin | 0…3 | estado»: Lectura clara y el tamaño, como desde Ajustes («sin»: la persona no ha elegido)
            if (i.hasExtra("lectura")) {
                String q = i.getStringExtra("lectura");
                if ("si".equals(q) || "no".equals(q)) LecturaNexa.clara(app, "si".equals(q));
                else if ("sin".equals(q)) { Ajustes.lecturaClara(app, ""); Ajustes.tamanoLetra(app, -1); LecturaNexa.aplicar(app); }
                else if (q != null && q.matches("[0-3]")) LecturaNexa.tamano(app, Integer.parseInt(q));
                Log.i("ManosNexa", "prueba: lectura clara=" + LecturaNexa.clara(app) + " letra=" + LecturaNexa.tamano(app) + " página=" + LecturaNexa.porcentaje(app));
                return;
            }
            // 0.6.8, mensaje del día: «mensaje_dia reiniciar | hora:7 | desbloqueo | cerrar | estado»
            if (i.hasExtra("mensaje_dia")) {
                String q = i.getStringExtra("mensaje_dia");
                if ("reiniciar".equals(q)) { MensajeDiaNexa.reiniciar(app); Log.i("ManosNexa", "prueba: mensaje del día olvidado"); }
                else if (q != null && q.startsWith("hora:")) { MensajeDiaNexa.pruebaHora = Integer.parseInt(q.substring(5)); Log.i("ManosNexa", "prueba: hora fingida " + MensajeDiaNexa.pruebaHora); }
                else if ("desbloqueo".equals(q) && ManosNexa.viva != null) { Log.i("ManosNexa", "prueba: desbloqueo"); ManosNexa.viva.alDesbloquear(); }
                else if ("olvida_hoy".equals(q)) app.getSharedPreferences("nexa_mensaje_dia", 0).edit().remove("dia").apply();
                else if ("cerrar".equals(q) && ManosNexa.viva != null) MensajeDiaNexa.quitar(ManosNexa.viva, true);
                else if ("estado".equals(q)) Log.i("ManosNexa", "prueba: mensaje del día visible=" + MensajeDiaNexa.visible() + " dia=" + app.getSharedPreferences("nexa_mensaje_dia", 0).getString("dia", "") + " usadas=" + app.getSharedPreferences("nexa_mensaje_dia", 0).getString("usadas", "").split(",").length);
                return;
            }
            // 0.6.9, Horizonte: «horizonte oir | abrio | nivel:0.7 | palabras:… | pensar | hacer:… | decir:… | acabar | fallar:… | preguntar:q|a|b
            // | sorda | oye | banco | sinbanco | dia | sindia | cerrar | izquierda | derecha | donde | abre | estado | dibujo»
            if (i.hasExtra("horizonte")) {
                String q = i.getStringExtra("horizonte"); ManosNexa v = ManosNexa.viva; HorizonteNexa h = v == null ? null : v.horizonteDePrueba();
                if (h == null) { Log.i("ManosNexa", "prueba: horizonte sin burbuja"); return; }
                Log.i("ManosNexa", "prueba: horizonte " + q);
                String[] k = q.split(":", 2); String r = k.length > 1 ? k[1] : "";
                switch (k[0]) {
                    case "oir": h.oir(false); break;
                    case "oir_voz": h.oir(true); break;
                    case "abrio": h.abrio(); break;
                    case "nivel": h.m.nivel(Double.parseDouble(r)); break;
                    case "palabras": h.palabras(r); break;
                    case "pensar": h.pensar(); break;
                    case "hacer": h.hacer(r); break;
                    case "decir": h.decir(r); break;
                    case "acabar": h.acabar(); break;
                    case "fallar": h.fallar(r); break;
                    case "preguntar": { String[] p = r.split("\\|"); String[] ops = new String[Math.max(0, p.length - 1)]; System.arraycopy(p, 1, ops, 0, ops.length); h.preguntar(p[0], ops, false, ""); break; }
                    case "sorda": h.sorda(true); break;
                    case "oye": h.sorda(false); break;
                    case "banco": h.banco(true); break;
                    case "sinbanco": h.banco(false); break;
                    case "dia": h.mensajeDelDia(true); break;
                    case "sindia": h.mensajeDelDia(false); break;
                    case "cerrar": h.cerrar(); break;
                    case "dibujo": HorizonteNexa.pruebaDibujo = "1".equals(r); break;
                    case "estado": Log.i("ManosNexa", "prueba: horizonte está «" + h.estado() + "», lado " + h.lado() + ", altura " + Math.round(h.altura()) + " dp, puesta=" + h.puesta()); break;
                    default: h.dePrueba(k[0]);
                }
                return;
            }
            // 0.6.9, la voz: dice la misma frase con la voz de antes (la que da el motor) y con la que Nexa elige, en dos archivos
            if (i.hasExtra("voz_muestra")) { muestrasDeVoz(app, i.getStringExtra("voz_muestra")); return; }
            if (i.hasExtra("version_consulta")) { ActualizarNexa.consultar(app, "1".equals(i.getStringExtra("version_consulta"))); return; }
            if (i.hasExtra("creacion_js")) { CreacionActivity.prueba(i.getStringExtra("creacion_js")); return; }
            if (i.hasExtra("creacion_toca")) { CreacionActivity.toque(i.getStringExtra("creacion_toca")); return; }
            if (i.hasExtra("muere")) { Log.i("ManosNexa", "prueba: el teléfono mata el proceso de Nexa"); android.os.Process.killProcess(android.os.Process.myPid()); return; }
            // La app de mensajería de mentira (WhatsFalso), para reproducir fallos en el emulador
            // 0.6, mensajes: la mensajería de mentira hace de WhatsApp («si»), abre el chat de otra persona («otro») o su botón no envía («mudo»)
            if (i.hasExtra("chat_prueba")) { String v = i.getStringExtra("chat_prueba"); ManosNexa.pruebaChat = "no".equals(v) || v == null || v.isEmpty() ? null : v; Log.i("ManosNexa", "prueba: mensajería de mentira=" + ManosNexa.pruebaChat); return; }
            // …y un chat ya abierto en ella: «falso_chat Mamita» o «falso_chat 'LOS AMO' --es grupo 'Marta, Mamita, Nati, Tú'»
            if (i.hasExtra("falso_chat")) {
                Intent w = new Intent(app, WhatsFalso.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK).putExtra("chat", i.getStringExtra("falso_chat")).putExtra("anota", true);
                if (i.hasExtra("grupo")) w.putExtra("grupo", i.getStringExtra("grupo"));
                if (i.hasExtra("mudo")) w.putExtra("mudo", true);
                if (i.hasExtra("audio")) w.putExtra("audio", true);
                if (i.hasExtra("texto")) w.putExtra("texto", i.getStringExtra("texto"));
                (ManosNexa.viva != null ? ManosNexa.viva : app).startActivity(w);
                return;
            }
            if (i.hasExtra("falso")) { (ManosNexa.viva != null ? ManosNexa.viva : app).startActivity(new Intent(app, WhatsFalso.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK)); return; }
            // Mensajes: notificaciones como las de WhatsApp, puestas por esta misma app (los nombres y textos son inventados)
            if (i.hasExtra("wa_prueba")) { MensajesNexa.pruebaPaquete = "1".equals(i.getStringExtra("wa_prueba")) ? app.getPackageName() : null; Log.i("ManosNexa", "prueba: notificaciones de mentira=" + (MensajesNexa.pruebaPaquete != null)); return; }
            // La cámara en pruebas: en vez de lo que ve, toma estos archivos de la carpeta privada de la app, en orden («» = cámara de verdad)
            if (i.hasExtra("camara_fotos")) {
                String v = i.getStringExtra("camara_fotos");
                java.util.List<String> l = new java.util.ArrayList<>();
                if (v != null) for (String f : v.split(",")) if (!f.trim().isEmpty()) l.add(new java.io.File(app.getFilesDir(), f.trim().replaceAll("[^A-Za-z0-9_.-]", "")).getPath());
                CamaraNexa.pruebaFotos = l.isEmpty() ? null : l;
                Log.i("ManosNexa", "prueba: la cámara toma " + l.size() + " fotos de archivo");
                return;
            }
            // Ubicación en pruebas: el punto «lat,lng,precisión[,segundos de vieja]», la dirección «vía|barrio|ciudad» ("" = sin servicio de direcciones) y la ruta sin abrir el mapa
            if (i.hasExtra("ubica_prueba")) { String v = i.getStringExtra("ubica_prueba"); UbicacionNexa.pruebaPunto = v.isEmpty() ? null : v; Log.i("ManosNexa", "prueba: punto de mentira=" + (UbicacionNexa.pruebaPunto != null)); return; }
            if (i.hasExtra("direccion_prueba")) { String v = i.getStringExtra("direccion_prueba"); UbicacionNexa.pruebaDireccion = "-".equals(v) ? null : v; return; }
            if (i.hasExtra("ruta_prueba")) { UbicacionNexa.pruebaRuta = "1".equals(i.getStringExtra("ruta_prueba")); return; }
            if (i.hasExtra("lugares_limpia")) { Ajustes.lugares(app, "[]"); Ajustes.modoViaje(app, ""); Log.i("ManosNexa", "prueba: lugares en cero"); return; }
            if (i.hasExtra("rutinas_limpia")) { Ajustes.rutinas(app, ""); RutinasNexa.cargar(app); Log.i("ManosNexa", "prueba: rutinas de fábrica"); return; }
            // Recordatorios en pruebas: vaciar la lista, poner uno que ya pasó (como si el teléfono hubiera estado apagado) y revisar ya
            if (i.hasExtra("rec_limpia")) { Ajustes.recordatorios(app, "[]"); RecordatoriosNexa.programar(app); Log.i("ManosNexa", "prueba: recordatorios en cero"); return; }
            if (i.hasExtra("rec_prueba")) {
                java.util.Map<String, String> d = new java.util.HashMap<>();
                for (String par : i.getStringExtra("rec_prueba").split(";")) { String[] kv = par.split("=", 2); if (kv.length == 2) d.put(kv[0].trim(), kv[1].trim()); }
                RecordatoriosNexa.agregar(app, d.getOrDefault("texto", "algo"), System.currentTimeMillis() + (d.containsKey("en") ? Long.parseLong(d.get("en")) : -Long.parseLong(d.getOrDefault("hace", "1800"))) * 1000L, false, 0, d.getOrDefault("repite", ""), d.containsKey("pago"));
                return;
            }
            // El candado de bancos: un paquete de mentira que se veta para la prueba (solo agrega, nunca quita), y cómo se ve desde Nexa
            if (i.hasExtra("gafas_sin_firma")) { PuenteGafas.pruebaSinFirma = true; PuenteGafas.desconectar(app); PuenteGafas.conectar(app, null); return; }
            if (i.hasExtra("vetadas_puestas")) {        // qué apps instaladas cierra el candado, y cuánto tarda en saberlo
                StringBuilder q = new StringBuilder(); int n = 0; long t0 = android.os.SystemClock.elapsedRealtimeNanos();
                for (android.content.pm.ResolveInfo r : app.getPackageManager().queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)) { n++; if (NombreApp.vetada(app, r.activityInfo.packageName)) q.append(' ').append(r.activityInfo.packageName); }
                long t1 = android.os.SystemClock.elapsedRealtimeNanos(); for (int k = 0; k < 1000; k++) NombreApp.vetada(app, "com.android.settings");
                Log.i("ManosNexa", "prueba: candado en " + n + " apps:" + (q.length() == 0 ? " ninguna" : q) + " · " + (t1 - t0) / 1000000 + " ms · mil veces más " + (android.os.SystemClock.elapsedRealtimeNanos() - t1) / 1000000 + " ms");
                return;
            }
            if (i.hasExtra("vetada_prueba")) {
                String pk = i.getStringExtra("vetada_prueba");
                boolean conNombre = pk != null && pk.contains("=");        // «paquete=Nombre»: un nombre visible de mentira para una app instalada
                NombreApp.deMentira = conNombre ? pk : null; NombreApp.olvidar();
                Vetadas.deMentira = pk == null || pk.isEmpty() || conNombre ? null : pk.toLowerCase(java.util.Locale.ROOT);
                ManosNexa m0 = ManosNexa.viva;
                Log.i("ManosNexa", "prueba: vetada de mentira=" + Vetadas.deMentira + " delante=" + (m0 != null && m0.vetadaDelante()));
                return;
            }
            // El sonido: qué ve Nexa («suena otra app» frente a lo que diría Android a secas), y un sonido de verdad, como el de otra app
            if (i.hasExtra("suena_mira")) {
                android.media.AudioManager am = (android.media.AudioManager) app.getSystemService(Context.AUDIO_SERVICE);
                Log.i("ManosNexa", "prueba: suena otra app=" + Sonido.suenaOtraApp(app) + " música activa=" + (am != null && am.isMusicActive()) + " (" + i.getStringExtra("suena_mira") + ")");
                return;
            }
            if (i.hasExtra("suena_de_verdad")) { sonar(Integer.parseInt(i.getStringExtra("suena_de_verdad"))); return; }
            if (i.hasExtra("suena_como_musica")) { sonarComoMusica(app, Integer.parseInt(i.getStringExtra("suena_como_musica"))); return; }
            if (i.hasExtra("suena_para")) { pararSonido = true; return; }
            if (i.hasExtra("abierta_ms")) { PanelNexa.pruebaAbiertaMs = Long.parseLong(i.getStringExtra("abierta_ms")); Log.i("ManosNexa", "prueba: conversación abierta por " + PanelNexa.pruebaAbiertaMs + " ms"); return; }
            if (i.hasExtra("rec_suena")) { RecordatoriosNexa.alSonar(app); return; }
            // 0.7: la próxima de cada uno que se repite, sin decir qué es
            // 0.7: lo que arranca solo, sin audífonos ni viajes de verdad: «bluetooth|Toyota|1», la hora que se finge y el sitio de ubica_prueba
            if (i.hasExtra("auto_audio")) { String[] x = i.getStringExtra("auto_audio").split("\\|"); new android.os.Handler(android.os.Looper.getMainLooper()).post(() -> { if (ManosNexa.viva != null) ManosNexa.viva.solas.conectado(x[0], x[1], x[2].equals("1")); }); return; }
            // 0.7: «Tu día» y el informe a su hora, y una pasada por las alertas, sin esperar
            if (i.hasExtra("creador_suena")) { CreadorNexa.alSonar(app, i.getStringExtra("creador_suena"), System.currentTimeMillis()); return; }
            // La hora de la primera que quedó para más tarde, ya
            if (i.hasExtra("estilo_borrar")) { EstiloNexa.borrar(app); return; }
            if (i.hasExtra("estilo_estado")) { Log.i("ManosNexa", "prueba: estilo guardado " + Estilo.ID[EstiloNexa.guardado(app)] + ", se ve " + Estilo.ID[Tema.estilo] + ", temas " + MensajeDiaNexa.temas(app)); return; }
            if (i.hasExtra("captura_prueba")) { PanelNexa.capturaDePrueba = i.getStringExtra("captura_prueba").equals("si"); return; }
            if (i.hasExtra("auto_borrar")) { AutomaticasNexa.olvidar(app); return; }
            if (i.hasExtra("pase_borrar")) { PaseNexa.borrar(app); return; }
            if (i.hasExtra("pase_estado")) { Log.i("ManosNexa", "prueba: pase " + PaseNexa.estado(app)); return; }
            if (i.hasExtra("dia_borrar")) { DiaNexa.borrar(app); return; }
            if (i.hasExtra("dia_estado")) { Log.i("ManosNexa", "prueba: día " + DiaNexa.estado(app)); return; }
            if (i.hasExtra("luego_suena")) { LuegoNexa.pruebaYa(app); return; }
            if (i.hasExtra("luego_estado")) { Log.i("ManosNexa", "prueba: para más tarde " + LuegoNexa.leer(app).size()); return; }
            if (i.hasExtra("creador_mira")) { new Thread(() -> CreadorNexa.mirar(app)).start(); return; }
            if (i.hasExtra("creador_horas")) { android.content.SharedPreferences pc = app.getSharedPreferences(CreadorNexa.ARCHIVO, 0); Log.i("ManosNexa", "prueba: día a las " + pc.getInt("dia", -1) + ", informe a las " + pc.getInt("semana", -1) + " el día " + pc.getInt("semana_dia", 0) + ", alertas " + Creador.leer(pc.getString("alertas", "")).size()); return; }
            if (i.hasExtra("auto_hora")) { AutomaticasNexa.pruebaHora = Integer.parseInt(i.getStringExtra("auto_hora")); return; }
            if (i.hasExtra("auto_lugar")) { if (ManosNexa.viva != null) ManosNexa.viva.solas.estoy(UbicacionNexa.reciente(app, 60000)); return; }
            if (i.hasExtra("auto_estado")) { for (Automaticas.A x : AutomaticasNexa.leer(app)) Log.i("ManosNexa", "prueba: automática " + x.cuando + " activa=" + x.activa + " una=" + x.una + " pide=" + x.pide + " pasos=" + Rutinas.leer(x.pasos).size()); Log.i("ManosNexa", "prueba: automáticas=" + AutomaticasNexa.leer(app).size()); return; }
            if (i.hasExtra("portada_a")) { Publicar.pruebaPortada = i.getStringExtra("portada_a"); return; }
            if (i.hasExtra("lurveta_sondeo")) { if (ManosNexa.viva != null) ManosNexa.viva.lurveta.sondearYa(); return; }
            // 0.7: los dos avisos de «Te cuido», encendidos o apagados: «codigos=0;estafas=1»
            if (i.hasExtra("cuido")) { PanelNexa.capturaDePrueba = true; String cu = i.getStringExtra("cuido"); if (cu.contains("codigos=")) Ajustes.codigosSolos(app, cu.contains("codigos=1")); if (cu.contains("estafas=")) Ajustes.avisaEstafas(app, cu.contains("estafas=1")); Log.i("ManosNexa", "prueba: cuido " + cu); return; }
            if (i.hasExtra("rec_proximos")) { for (Recordatorios.R r : RecordatoriosNexa.leer(app)) Log.i("ManosNexa", "prueba: repite=" + r.repite + " próxima=" + new java.text.SimpleDateFormat("yyyy-MM-dd HH:mm", java.util.Locale.ROOT).format(new java.util.Date(r.cuando)) + " pendiente=" + (r.pendiente > 0) + " hecho=" + (r.hecho > 0)); return; }
            if (i.hasExtra("rec_cuantos")) { Log.i("ManosNexa", "prueba: recordatorios guardados=" + RecordatoriosNexa.leer(app).size()); return; }
            if (i.hasExtra("apoyo")) { ApoyoActivity.prueba(i.getStringExtra("apoyo")); return; }      // tocar un botón de la tarjeta de apoyo, o «escribe:…»
            if (i.hasExtra("sos_pais")) { String[] v = i.getStringExtra("sos_pais").split(";", -1); EmergenciaNexa.pruebaPais = v.length == 3 ? v : null; Log.i("ManosNexa", "prueba: país " + i.getStringExtra("sos_pais")); return; }      // «red;SIM;zona», o vacío para el de verdad
            if (i.hasExtra("sos_ventana")) { EmergenciaNexa.pruebaVentana = Integer.parseInt(i.getStringExtra("sos_ventana")); return; }
            if (i.hasExtra("sos_vence")) { EmergenciaNexa.pruebaVence = Integer.parseInt(i.getStringExtra("sos_vence")); return; }
            if (i.hasExtra("motivo")) { Log.i("ManosNexa", "prueba: a oscuras: " + (ManosNexa.viva == null ? "sin servicio" : ManosNexa.viva.motivoDePrueba())); return; }
            if (i.hasExtra("sos_duracion")) { EmergenciaNexa.pruebaDuracion = Integer.parseInt(i.getStringExtra("sos_duracion")); return; }
            if (i.hasExtra("billete_olvida")) { Ajustes.billeteAvisado(app, false); return; }
            // 0.6, punto 25: cerrar la sesión como lo hace el botón «Salir» de la app
            // El lector de letras de verdad sobre una foto de archivo (en la carpeta de la app): qué lee y dónde, bloque por
            // bloque y renglón por renglón, con su caja. Para guardar como prueba lo que lee en un billete real (con la serie tapada)
            // «f.jpg>f-girado.jpg:girar=90;luz=45;tapar=x1,y1,x2,y2»: una variante de una foto de prueba, hecha en el teléfono
            if (i.hasExtra("variante_foto")) {
                final String v = i.getStringExtra("variante_foto");
                try {
                    String[] ab = v.split(":", 2), od = ab[0].split(">");
                    android.graphics.Bitmap b = android.graphics.BitmapFactory.decodeFile(new java.io.File(app.getFilesDir(), od[0]).getPath());
                    if (b == null) { Log.i("ManosNexa", "prueba: VARIANTE " + od[1] + " sin origen"); return; }
                    b = b.copy(android.graphics.Bitmap.Config.ARGB_8888, true);
                    for (String op : ab.length > 1 ? ab[1].split(";") : new String[0]) {
                        String[] kv = op.split("=");
                        if ("girar".equals(kv[0])) { android.graphics.Matrix m = new android.graphics.Matrix(); m.postRotate(Float.parseFloat(kv[1])); b = android.graphics.Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), m, true).copy(android.graphics.Bitmap.Config.ARGB_8888, true); }
                        else if ("luz".equals(kv[0])) {
                            float f = Float.parseFloat(kv[1]) / 100f;
                            android.graphics.ColorMatrix cm = new android.graphics.ColorMatrix(new float[] { f,0,0,0,0, 0,f,0,0,0, 0,0,f,0,0, 0,0,0,1,0 });
                            android.graphics.Bitmap o = android.graphics.Bitmap.createBitmap(b.getWidth(), b.getHeight(), android.graphics.Bitmap.Config.ARGB_8888);
                            android.graphics.Paint p = new android.graphics.Paint(); p.setColorFilter(new android.graphics.ColorMatrixColorFilter(cm));
                            new android.graphics.Canvas(o).drawBitmap(b, 0, 0, p); b = o;
                        } else if ("tapar".equals(kv[0])) {
                            String[] cc = kv[1].split(",");
                            android.graphics.Paint p = new android.graphics.Paint(); p.setColor(0xFF808080);
                            new android.graphics.Canvas(b).drawRect(Float.parseFloat(cc[0]), Float.parseFloat(cc[1]), Float.parseFloat(cc[2]), Float.parseFloat(cc[3]), p);
                        }
                    }
                    try (java.io.FileOutputStream out = new java.io.FileOutputStream(new java.io.File(app.getFilesDir(), od[1]))) { b.compress(android.graphics.Bitmap.CompressFormat.JPEG, 92, out); }
                    Log.i("ManosNexa", "prueba: VARIANTE " + od[1] + " lista " + b.getWidth() + "x" + b.getHeight());
                } catch (Throwable e) { Log.i("ManosNexa", "prueba: VARIANTE falló (" + e.getClass().getSimpleName() + ")"); }
                return;
            }
            if (i.hasExtra("lector_archivo")) {
                final String nombre = i.getStringExtra("lector_archivo");
                new Thread(() -> {
                    com.google.mlkit.vision.text.TextRecognizer lec = null;
                    try {
                        android.graphics.Bitmap b = android.graphics.BitmapFactory.decodeFile(new java.io.File(app.getFilesDir(), nombre).getPath());
                        if (b == null) { Log.i("ManosNexa", "prueba: LECTOR " + nombre + " no se pudo abrir"); return; }
                        lec = com.google.mlkit.vision.text.TextRecognition.getClient(com.google.mlkit.vision.text.latin.TextRecognizerOptions.DEFAULT_OPTIONS);
                        com.google.mlkit.vision.text.Text t = com.google.android.gms.tasks.Tasks.await(lec.process(com.google.mlkit.vision.common.InputImage.fromBitmap(b, 0)), 30, java.util.concurrent.TimeUnit.SECONDS);
                        Log.i("ManosNexa", "prueba: LECTOR " + nombre + " " + b.getWidth() + "x" + b.getHeight() + " valor=" + Billetes.valor(t.getText()));
                        int k = 0;
                        for (com.google.mlkit.vision.text.Text.TextBlock bl : t.getTextBlocks()) {
                            k++;
                            for (com.google.mlkit.vision.text.Text.Line l : bl.getLines()) {
                                android.graphics.Rect r = l.getBoundingBox();
                                Log.i("ManosNexa", "prueba: LECTOR " + nombre + " bloque " + k + " " + (r == null ? "sin caja" : r.left + "," + r.top + "," + r.width() + "x" + r.height()) + " «" + l.getText().replace('\n', ' ') + "»");
                            }
                        }
                        Log.i("ManosNexa", "prueba: LECTOR " + nombre + " fin");
                    } catch (Throwable e) {
                        Log.i("ManosNexa", "prueba: LECTOR " + nombre + " falló (" + e.getClass().getSimpleName() + ")");
                    } finally { try { if (lec != null) lec.close(); } catch (Throwable ignorada) { /* ya cerrado */ } }
                }, "lector-prueba").start();
                return;
            }
            if (i.hasExtra("salir")) { TelefonoNexa.salir(app); Log.i("ManosNexa", "prueba: sesión cerrada desde la app"); return; }
            if (i.hasExtra("wa_aviso")) { avisoFalso(app, i.getStringExtra("wa_aviso")); return; }
            // 0.6.4: la WhatsApp de mentira completa (WhatsReal): encenderla, abrir un chat o la lista, si sigue sola con el
            // siguiente audio, olvidar lo descargado, y quitar una notificación de mentira (como si la persona la hubiera visto)
            // 0.6.5: una pantalla de mentira para leer por partes (tienda, aviso, letra, seleccion, foto, web)
            if (i.hasExtra("pin_teclas")) { ManosNexa v = ManosNexa.viva; new Thread(() -> Log.i("ManosNexa", "prueba: teclas del bloqueo " + (v == null ? -1 : v.teclasDelPin().size()))).start(); return; }
            if (i.hasExtra("texto_falso")) { (ManosNexa.viva != null ? ManosNexa.viva : app).startActivity(new Intent(app, TextoFalso.class).putExtra("modo", i.getStringExtra("texto_falso")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK)); return; }
            // 0.7: los límites de la versión pública
            if (i.hasExtra("compra")) {      // «tapa»: la pantalla de mentira hace de ventana de pago; «mira»: si Nexa la mira; «revisa=ID»: cómo quedó
                String v = i.getStringExtra("compra");
                if (v.equals("tapa")) CompraNexa.prueba(app.getPackageName());
                if (v.startsWith("abre=")) Log.i("ManosNexa", "prueba: se abrió=" + CompraNexa.abrir(app, v.substring(5), "65f0a1b2c3d4e5f6a7b8c9d0"));
                if (v.startsWith("revisa=")) { CompraNexa.sigue(app, v.substring(7)); new Thread(() -> CompraNexa.revisar(app)).start(); return; }
                ManosNexa m0 = ManosNexa.viva;
                Log.i("ManosNexa", "prueba: ventana de pago delante=" + (m0 != null && m0.vetadaDelante()) + " pendiente=" + CompraNexa.pendiente(app));
                return;
            }
            if (i.hasExtra("peligro")) { (ManosNexa.viva != null ? ManosNexa.viva : app).startActivity(new Intent(app, PeligroFalso.class).putExtra("modo", i.getStringExtra("peligro")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK)); return; }
            if (i.hasExtra("datos_estado")) {
                Log.i("ManosNexa", "prueba: publica=" + BuildConfig.PUBLICA + " datos: usuario=" + Ajustes.usuario(app) + " aprendido=" + Ajustes.aprendido(app).length() + " recordatorios=" + RecordatoriosNexa.leer(app).size() + " lugares=" + UbicacionNexa.leer(app).size() + " emergencia=" + EmergenciaNexa.contactos(app).size() + " envíos=" + (Ajustes.envios(app).split(";").length - (Ajustes.envios(app).isEmpty() ? 1 : 0)));
                return;
            }
            if (i.hasExtra("aprende")) { String[] v = i.getStringExtra("aprende").split("="); Ajustes.appDe(app, v[0], v[1]); return; }
            if (i.hasExtra("sos_guarda")) { String[] v = i.getStringExtra("sos_guarda").split("="); EmergenciaNexa.agregar(app, v[0], v[1]); return; }
            if (i.hasExtra("wareal")) { ManosNexa.pruebaReal = "1".equals(i.getStringExtra("wareal")); Log.i("ManosNexa", "prueba: WhatsApp de mentira completa=" + ManosNexa.pruebaReal); return; }
            if (i.hasExtra("wareal_abre")) {
                String[] v = i.getStringExtra("wareal_abre").split(";");
                Intent w = new Intent(app, WhatsReal.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP).putExtra("app", "business".equals(v[0]) ? "com.whatsapp.w4b" : "com.whatsapp");
                if (v.length > 1 && !v[1].isEmpty()) w.putExtra("contacto", v[1]);
                (ManosNexa.viva != null ? ManosNexa.viva : app).startActivity(w);
                return;
            }
            if (i.hasExtra("wareal_sigue")) { WhatsReal.sigueSolo = !"0".equals(i.getStringExtra("wareal_sigue")); Log.i("ManosNexa", "prueba: WhatsReal sigue solo con el siguiente audio=" + WhatsReal.sigueSolo); return; }
            if (i.hasExtra("wareal_reinicia")) { WhatsReal.descargados.clear(); Log.i("ManosNexa", "prueba: WhatsReal sin audios descargados"); return; }
            if (i.hasExtra("wa_quita")) { ((android.app.NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE)).cancel("wafalso", Integer.parseInt(i.getStringExtra("wa_quita"))); Log.i("ManosNexa", "prueba: notificación de mentira " + i.getStringExtra("wa_quita") + " quitada"); return; }
            if (i.hasExtra("despierta")) { ManosNexa v = ManosNexa.viva; Log.i("ManosNexa", "prueba: el oído oye «nexa " + i.getStringExtra("despierta") + "»"); if (v != null) v.despertar(i.getStringExtra("despierta")); return; }
            if (i.hasExtra("olvida_persona")) { ManosNexa v = ManosNexa.viva; if (v != null) v.olvidarPersona(); Log.i("ManosNexa", "prueba: Nexa olvida de quién se habló"); return; }
            if (i.hasExtra("sonando")) { Log.i("ManosNexa", "prueba: suena un audio de chat=" + ManosNexa.sonandoAudioDeChat()); return; }
            if (i.hasExtra("camara_prueba")) { String v = i.getStringExtra("camara_prueba"); ManosNexa.pruebaCamara = "no".equals(v) || v == null || v.isEmpty() ? null : v; Log.i("ManosNexa", "prueba: cámara de mentira=" + ManosNexa.pruebaCamara); return; }
            // ¿Puede Nexa guardar un rato el aviso de otra app? Solo mide: la app todavía no lo hace
            if (i.hasExtra("pospone")) {
                int id = Integer.parseInt(i.getStringExtra("pospone")), quedan = 0; boolean esta = false;
                MensajesNexa v = MensajesNexa.viva;
                if (v != null && android.os.Build.VERSION.SDK_INT >= 26) for (android.service.notification.StatusBarNotification s : v.getActiveNotifications()) {
                    if (s.getId() == id && "wafalso".equals(s.getTag())) { esta = true; v.snoozeNotification(s.getKey(), 120000); } else quedan++;
                }
                Log.i("ManosNexa", "prueba: pospuesto=" + esta + " otros=" + quedan);
                return;
            }
            if (i.hasExtra("otra_aviso")) { otroAviso(app, i.getStringExtra("otra_aviso")); return; }
            // 0.6, punto 42: una llamada de WhatsApp de mentira. Su notificación trae «Contestar» y «Rechazar», como la de verdad
            if (i.hasExtra("wa_llamada")) { llamadaFalsa(app, i.getStringExtra("wa_llamada"), false); return; }
            if (i.hasExtra("wa_llamada_boton")) {
                String que = i.getStringExtra("wa_llamada_boton"), datos = i.getStringExtra("wa_llamada_datos");
                Log.i("ManosNexa", "prueba: WAFALSO LLAMADA " + que);
                int id = i.getIntExtra("wa_id", 0);
                if ("contestada".equals(que)) llamadaFalsa(app, datos, true);        // pasa a «en curso», con su botón de colgar
                else ((android.app.NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE)).cancel("wafalso", id);
                return;
            }
            if (i.hasExtra("wa_quita")) { ((android.app.NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE)).cancel("wafalso", Integer.parseInt(i.getStringExtra("wa_quita"))); return; }
            // La respuesta que alguien escribió en una de esas notificaciones (aquí, Nexa): queda en el registro y la notificación se va, como en WhatsApp
            if (i.hasExtra("wa_respuesta")) {
                android.os.Bundle r = android.app.RemoteInput.getResultsFromIntent(i);
                CharSequence t = r == null ? null : r.getCharSequence("respuesta");
                Log.i("ManosNexa", "prueba: WAFALSO RESPUESTA a " + i.getStringExtra("wa_respuesta") + " por " + i.getStringExtra("wa_app") + ": «" + t + "»");
                app.getSharedPreferences("nexa_prueba", 0).edit().putString("r" + i.getIntExtra("wa_id", 0), String.valueOf(t)).putLong("rt" + i.getIntExtra("wa_id", 0), System.currentTimeMillis()).commit();
                ((android.app.NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE)).cancel("wafalso", i.getIntExtra("wa_id", 0));
                return;
            }
            // Lo guardado en el teléfono, sin mostrar valores: sirve para comprobar que una actualización no borra nada
            if (i.hasExtra("datos")) {
                android.content.SharedPreferences sp = app.getSharedPreferences("nexa", Context.MODE_PRIVATE);
                String tk = Ajustes.token(app), cif = sp.getString("token_c", "");
                Log.i("ManosNexa", "prueba: datos sesion=" + (tk.isEmpty() ? "no" : "sí") + " usuario=" + Ajustes.usuario(app) + " manos=" + (ManosNexa.viva != null ? "encendidas" : "apagadas")
                    + " en_claro=" + (sp.contains("token") || (!tk.isEmpty() && cif.contains(tk)) ? "sí" : "no") + " cifrada=" + (cif.isEmpty() ? "no" : "sí"));
                return;
            }
            // Cómo está la pantalla, visto desde la app: encendida o no, bloqueada o no
            if (i.hasExtra("estado")) {
                android.os.PowerManager pm = (android.os.PowerManager) app.getSystemService(Context.POWER_SERVICE);
                android.app.KeyguardManager km = (android.app.KeyguardManager) app.getSystemService(Context.KEYGUARD_SERVICE);
                Log.i("ManosNexa", "prueba: estado " + i.getStringExtra("estado") + ": encendida=" + (pm != null && pm.isInteractive()) + " bloqueado=" + (km != null && km.isKeyguardLocked()));
                return;
            }
            String pasos = i.getStringExtra("pasos"), tarea = i.getStringExtra("tarea"), pedir = i.getStringExtra("pedir"), panel = i.getStringExtra("panel"), voz = i.getStringExtra("voz");
            if (pasos == null && tarea == null && pedir == null && panel == null && voz == null && !i.hasExtra("responde") && !i.hasExtra("foto") && !i.hasExtra("pin_prueba") && !i.hasExtra("secreto") && !i.hasExtra("olvida") && !i.hasExtra("oido") && !i.hasExtra("oido_propio") && !i.hasExtra("oido_propio_oye") && !i.hasExtra("oido_propio_diario") && !i.hasExtra("oido_propio_sordo") && !i.hasExtra("boton") && !i.hasExtra("dial") && !i.hasExtra("olvida_camara") && !i.hasExtra("oido_eco") && !i.hasExtra("oido_prueba") && !i.hasExtra("actualizar_prueba") && !i.hasExtra("version_consulta") && !i.hasExtra("mensaje_dia") && !i.hasExtra("interrumpe") && !i.hasExtra("ajuste_voz") && !i.hasExtra("sos_prueba") && !i.hasExtra("sos_contactos") && !i.hasExtra("teclas")) return;
            ManosNexa m = ManosNexa.viva;
            if (m == null) { Log.i("ManosNexa", "prueba: manos apagadas"); return; }
            // La conversación por voz, sin micrófono: lo que el panel «oye» llega por adb
            if (i.hasExtra("oido_prueba")) { String o = i.getStringExtra("oido_prueba"); PanelNexa.pruebaOido = !"0".equals(o) && ("1".equals(o) || "2".equals(o));
                // «2»: que siga así aunque Android cierre la app
                try { if ("2".equals(o)) c.openFileOutput("prueba_oido", 0).close(); else c.deleteFile("prueba_oido"); } catch (Exception ignorada) { /* solo pruebas */ }
                Log.i("ManosNexa", "prueba: lo oído llega por adb=" + PanelNexa.pruebaOido); return; }
            if (i.hasExtra("oido")) { Log.i("ManosNexa", "prueba: dicho"); m.oidoDePrueba(i.getStringExtra("oido"), false); return; }
            // Tocar un botón de la tarjeta que Nexa tiene puesta sobre otras apps (por lo que vale decir: «listo», «repite»…)
            if (i.hasExtra("boton")) { m.botonDePrueba(i.getStringExtra("boton")); return; }
            // El dial de media luna: abrirlo como tocando la burbuja, llevar la burbuja a un lado, activar una opción como TalkBack
            if (i.hasExtra("dial")) { m.dialDePrueba(i.getStringExtra("dial")); return; }
            if (i.hasExtra("olvida_camara")) { m.olvidarCamara(); return; }
            if (i.hasExtra("oido_eco")) { m.oidoDePrueba(i.getStringExtra("oido_eco"), true); return; }
            if (i.hasExtra("interrumpe")) { m.interrumpirVoz(); return; }
            if (i.hasExtra("ajuste_voz")) {     // conversa=0|1, sonidos=0|1, interrumpir=0|1
                for (String par : i.getStringExtra("ajuste_voz").split(",")) {
                    String[] kv = par.split("=");
                    boolean si = kv.length > 1 && "1".equals(kv[1]);
                    if ("conversa".equals(kv[0])) Ajustes.conversa(app, si); else if ("sonidos".equals(kv[0])) Ajustes.sonidos(app, si); else if ("interrumpir".equals(kv[0])) Ajustes.interrumpir(app, si);
                }
                Log.i("ManosNexa", "prueba: voz conversa=" + Ajustes.conversa(app) + " sonidos=" + Ajustes.sonidos(app) + " interrumpir=" + Ajustes.interrumpir(app));
                return;
            }
            // Emergencia: en las pruebas los SMS y la línea de emergencias no salen (quedan en el registro), los contactos se
            // ponen por adb con números inventados («Nombre=numero;Nombre=numero») y los toques al volumen también llegan por adb
            if (i.hasExtra("sos_prueba")) { EmergenciaNexa.simulada = "1".equals(i.getStringExtra("sos_prueba")); Log.i("ManosNexa", "prueba: emergencia simulada=" + EmergenciaNexa.simulada); return; }
            if (i.hasExtra("sos_contactos")) {
                Ajustes.emergencia(app, "[]");
                for (String par : i.getStringExtra("sos_contactos").split(";")) { String[] kv = par.split("="); if (kv.length == 2) Log.i("ManosNexa", "prueba: " + EmergenciaNexa.agregar(app, kv[0].trim(), kv[1].trim())); }
                Log.i("ManosNexa", "prueba: " + EmergenciaNexa.lista(app));
                return;
            }
            if (i.hasExtra("teclas")) { int n = Integer.parseInt(i.getStringExtra("teclas")); for (int k = 0; k < n; k++) m.teclaDePrueba(android.view.KeyEvent.KEYCODE_VOLUME_DOWN); return; }
            if (i.hasExtra("pin_prueba")) { ManosNexa.pruebaSecreto = "1".equals(i.getStringExtra("pin_prueba")); Log.i("ManosNexa", "prueba: el PIN llega por adb=" + ManosNexa.pruebaSecreto); return; }
            if (i.hasExtra("olvida")) { m.olvidarServidor(); Log.i("ManosNexa", "prueba: vuelve a preguntar al servidor por el plan y las imágenes"); return; }
            if (i.hasExtra("secreto")) { m.respuestaSecreta(i.getStringExtra("secreto")); return; }
            if (panel != null) { m.abrirPanel(false); return; }
            if (i.hasExtra("foto")) { new Thread(() -> { String f = m.fotoDePantalla(); Log.i("ManosNexa", "prueba: foto " + (f == null ? "no hay" : "lista, " + f.length() / 1024 + " KB en base64")); }).start(); return; }
            if (i.hasExtra("responde")) { m.revisarLlamadas(); m.respuestaLlamada(i.getStringExtra("responde")); return; }
            if (voz != null) { String o = EscuchaNexa.orden(voz); Log.i("ManosNexa", "prueba: voz → " + (o == null ? "sin «nexa»" : "orden «" + o + "»")); if (o != null) m.despertar(o); return; }
            Log.i("ManosNexa", "prueba: aceptada=" + (pedir != null ? m.pedir(pedir) : pasos != null ? m.ordenar(pasos) : m.encargar(tarea)));
        } catch (Throwable t) {
            Log.e("ManosNexa", "prueba: fallo", t);
        }
    }

    // «id=1;app=whatsapp|business;chat=Mamita;grupo=1;de=Ana|Luis;textos=Hola|[audio 0:07]|[foto]»
    // Los textos llegan por adb sin acentos ni emojis; las marcas [audio m:ss], [foto], [video], [sticker] se cambian por lo que pone WhatsApp.
    private static void llamadaFalsa(Context app, String datos, boolean enCurso) {
        java.util.Map<String, String> d = new java.util.HashMap<>();
        for (String par : datos.split(";")) { int k = par.indexOf('='); if (k > 0) d.put(par.substring(0, k).trim(), par.substring(k + 1).trim()); }
        int id = Integer.parseInt(d.getOrDefault("id", "7"));
        boolean negocio = "business".equals(d.get("app")), video = "1".equals(d.get("video"));
        String quien = d.getOrDefault("quien", "Mamita");
        android.app.NotificationManager nm = (android.app.NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE);
        nm.createNotificationChannel(new android.app.NotificationChannel("wafalso", "WhatsFalso", android.app.NotificationManager.IMPORTANCE_DEFAULT));
        int fijo = android.os.Build.VERSION.SDK_INT >= 31 ? android.app.PendingIntent.FLAG_IMMUTABLE : 0;
        android.os.Bundle como = new android.os.Bundle();
        como.putString("nexa.como", negocio ? "com.whatsapp.w4b" : "com.whatsapp");
        android.app.Notification.Builder b = new android.app.Notification.Builder(app, "wafalso").setSmallIcon(R.drawable.ic_aviso).setCategory(android.app.Notification.CATEGORY_CALL)
            .setContentTitle(quien).setContentText(enCurso ? "Llamada en curso" : video ? "Videollamada entrante" : "Llamada entrante").setOngoing(true).addExtras(como);
        String[][] botones = enCurso ? new String[][] { { "Colgar", "colgada" } } : new String[][] { { "Rechazar", "rechazada" }, { "Contestar", "contestada" } };
        int k = 0;
        for (String[] bt : botones)
            b.addAction(new android.app.Notification.Action.Builder(null, bt[0], android.app.PendingIntent.getBroadcast(app, 300 + id * 10 + (k++) + (enCurso ? 5 : 0),
                new Intent(app, PruebaOrden.class).putExtra("wa_llamada_boton", bt[1]).putExtra("wa_llamada_datos", datos).putExtra("wa_id", id), android.app.PendingIntent.FLAG_UPDATE_CURRENT | fijo)).build());
        nm.notify("wafalso", id, b.build());
        Log.i("ManosNexa", "prueba: WAFALSO LLAMADA " + (enCurso ? "en curso" : "timbrando") + " de " + quien);
    }

    // Una notificación corriente de «otra app» (Instagram, el banco, un código por SMS): lleva en sus extras de qué app se hace pasar
    private static void otroAviso(Context app, String datos) {
        java.util.Map<String, String> d = new java.util.HashMap<>();
        for (String par : datos.split(";")) { int k = par.indexOf('='); if (k > 0) d.put(par.substring(0, k).trim(), par.substring(k + 1).trim()); }
        int id = Integer.parseInt(d.getOrDefault("id", "40"));
        android.app.NotificationManager nm = (android.app.NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE);
        nm.createNotificationChannel(new android.app.NotificationChannel("wafalso", "WhatsFalso", android.app.NotificationManager.IMPORTANCE_DEFAULT));
        android.os.Bundle como = new android.os.Bundle();
        como.putString("nexa.como", d.getOrDefault("paquete", "com.ejemplo.otra"));
        como.putString("nexa.app", d.getOrDefault("app", "Otra app"));
        if (d.containsKey("tapado")) como.putString("nexa.tapado", "1");      // como lo entrega Android 15: se ve al bajar las notificaciones, pero no se lo da a Nexa
        nm.notify("wafalso", id, new android.app.Notification.Builder(app, "wafalso").setSmallIcon(R.drawable.ic_aviso).setContentTitle(d.getOrDefault("titulo", "Algo nuevo")).setContentText(d.getOrDefault("texto", "")).addExtras(como).build());
        Log.i("ManosNexa", "prueba: notificación de otra app " + id + " puesta (" + d.getOrDefault("app", "Otra app") + ")");
    }

    private static void avisoFalso(Context app, String datos) {
        java.util.Map<String, String> d = new java.util.HashMap<>();
        for (String par : datos.split(";")) { int k = par.indexOf('='); if (k > 0) d.put(par.substring(0, k).trim(), par.substring(k + 1).trim()); }
        int id = Integer.parseInt(d.getOrDefault("id", "1"));
        boolean negocio = "business".equals(d.get("app")), grupo = "1".equals(d.get("grupo")), audio = false;
        String chat = d.getOrDefault("chat", "Mamita");
        String[] textos = d.getOrDefault("textos", "Hola").split("\\|"), de = d.getOrDefault("de", "").split("\\|");
        android.app.NotificationManager nm = (android.app.NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE);
        nm.createNotificationChannel(new android.app.NotificationChannel("wafalso", "WhatsFalso", android.app.NotificationManager.IMPORTANCE_DEFAULT));
        android.app.Notification.MessagingStyle estilo = new android.app.Notification.MessagingStyle(new android.app.Person.Builder().setName("Yo").build());
        if (grupo) estilo.setConversationTitle(chat).setGroupConversation(true);
        long t0 = System.currentTimeMillis() - textos.length * 1000L;
        for (int k = 0; k < textos.length; k++) {
            String t = textos[k].trim();
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("^\\[audio (\\d+:\\d+)\\]$").matcher(t);
            if (m.matches()) { t = "\uD83C\uDFA4 Mensaje de voz (" + m.group(1) + ")"; audio = k == textos.length - 1; }
            else if (t.equals("[foto]")) t = "\uD83D\uDCF7 Foto";
            else if (t.equals("[video]")) t = "\uD83C\uDFA5 Video";
            else if (t.equals("[sticker]")) t = "\uD83D\uDC9F Sticker";
            String quien = grupo ? (k < de.length && !de[k].isEmpty() ? de[k] : "Alguien") : chat;
            // Como el WhatsApp de verdad: «fijo=1», cada mensaje conserva su hora aunque el aviso se vuelva a poner; «yo:», lo que escribió el dueño; «[nexa]», lo último que mandó ella
            android.content.SharedPreferences g = app.getSharedPreferences("nexa_prueba", 0); long cuando = t0 + k * 1000L;
            if ("1".equals(d.get("fijo"))) { cuando = g.getLong("t" + id + "_" + k, System.currentTimeMillis()); g.edit().putLong("t" + id + "_" + k, cuando).commit(); }
            if (t.equals("[nexa]")) { estilo.addMessage(g.getString("r" + id, ""), g.getLong("rt" + id, 0), (android.app.Person) null); continue; }
            if (t.startsWith("yo:")) { estilo.addMessage(t.substring(3).trim(), cuando, (android.app.Person) null); continue; }
            estilo.addMessage(t, cuando, new android.app.Person.Builder().setName(quien).build());
        }
        int mutable = android.os.Build.VERSION.SDK_INT >= 31 ? android.app.PendingIntent.FLAG_MUTABLE : 0;
        android.app.PendingIntent responder = android.app.PendingIntent.getBroadcast(app, 100 + id,
            new Intent(app, PruebaOrden.class).putExtra("wa_respuesta", chat).putExtra("wa_app", negocio ? "business" : "whatsapp").putExtra("wa_id", id), android.app.PendingIntent.FLAG_UPDATE_CURRENT | mutable);
        Intent abreEsto = "real".equals(d.get("abre"))
            ? new Intent(app, WhatsReal.class).putExtra("app", negocio ? "com.whatsapp.w4b" : "com.whatsapp").putExtra("contacto", chat).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP)
            : new Intent(app, WhatsFalso.class).putExtra("chat", chat).putExtra("audio", audio).putExtra("aviso", id).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        android.app.PendingIntent abrir = android.app.PendingIntent.getActivity(app, 200 + id, abreEsto, android.app.PendingIntent.FLAG_UPDATE_CURRENT | android.app.PendingIntent.FLAG_IMMUTABLE);
        android.os.Bundle como = new android.os.Bundle();
        como.putString("nexa.como", negocio ? "com.whatsapp.w4b" : "com.whatsapp");
        android.app.Notification n = new android.app.Notification.Builder(app, "wafalso")
            .setSmallIcon(R.drawable.ic_aviso).setStyle(estilo).setCategory(android.app.Notification.CATEGORY_MESSAGE).setContentIntent(abrir).addExtras(como)
            .addAction(new android.app.Notification.Action.Builder(null, "Responder", responder).addRemoteInput(new android.app.RemoteInput.Builder("respuesta").setLabel("Responder").build()).build())
            .build();
        nm.notify("wafalso", id, n);
        Log.i("ManosNexa", "prueba: notificación de mentira " + id + " puesta (" + textos.length + " mensajes)");
    }

    /** Pasa un WAV (en la carpeta de la app) por el detector propio, como si llegara del micrófono, y dice cuándo despertaría. */
    static void oirArchivo(Context c, String nombre, boolean reabrir) {
        java.io.File f = new java.io.File(c.getFilesDir(), nombre);
        DetectorNexa d = null;
        try {
            byte[] b = java.nio.file.Files.readAllBytes(f.toPath());
            java.nio.ByteBuffer bb = java.nio.ByteBuffer.wrap(b).order(java.nio.ByteOrder.LITTLE_ENDIAN);
            int canales = 1, hz = 16000, datos = -1, largo = 0;
            int p = 12;
            while (p + 8 <= b.length) {
                String id = new String(b, p, 4, "US-ASCII"); int t = bb.getInt(p + 4);
                if (id.equals("fmt ")) { canales = bb.getShort(p + 10); hz = bb.getInt(p + 12); }
                if (id.equals("data")) { datos = p + 8; largo = Math.min(t, b.length - datos); break; }
                p += 8 + t + (t & 1);
            }
            if (datos < 0) throw new java.io.IOException("sin datos");
            int n = largo / 2 / canales;
            float[] x = new float[n];
            for (int k = 0; k < n; k++) x[k] = bb.getShort(datos + 2 * k * canales);
            int m = (int) ((long) n * 16000 / hz);
            short[] y = new short[16000 + m + 8000];          // 1 s de silencio antes y medio después
            for (int k = 0; k < m; k++) {
                double q = (double) k * hz / 16000; int q0 = (int) q; double w = q - q0;
                float v = q0 + 1 < n ? (float) (x[q0] * (1 - w) + x[q0 + 1] * w) : x[Math.min(q0, n - 1)];
                y[16000 + k] = (short) Math.max(-32768, Math.min(32767, Math.round(v)));
            }
            d = DetectorNexa.abrir(c);
            if (d == null) { Log.i("ManosNexa", "prueba: detector propio: la APK no trae el detector"); return; }
            StringBuilder cuando = new StringBuilder();
            int veces = 0, espera = 0; float max = 0;
            short[] trozo = new short[1280];
            for (int k = 0; k + 1280 <= y.length; k += 1280) {
                System.arraycopy(y, k, trozo, 0, 1280);
                float r = d.oir(trozo, 1280);
                max = Math.max(max, d.ultimo);
                if (espera > 0) { espera--; continue; }
                if (r >= OidoPropio.UMBRAL) { veces++; espera = 18; cuando.append(cuando.length() == 0 ? "" : ", ").append(String.format(java.util.Locale.ROOT, "%.1f s", (k + 1280 - 16000) / 16000f)); if (reabrir) break; }   // reabrir: al despertar suelta el micrófono, como el teléfono
            }
            Log.i("ManosNexa", String.format(java.util.Locale.ROOT, "prueba: detector propio en %s: %d despertares%s · puntaje más alto %.2f", nombre, veces, veces > 0 ? " (" + cuando + ")" : "", max));
            if (reabrir) {
                // Como OidoPropio: al despertar suelta el micrófono (Nexa habla y escucha) y lo vuelve a abrir; aquí 8 veces, 2 s cada una,
                // con un ruido de cuarto muy bajo. Cada vez que pase el umbral, como en el teléfono, cuenta como otro despertar
                java.util.Random azar = new java.util.Random(7);
                int solos = 0;
                for (int vez = 0; vez < 8; vez++)
                    for (int k = 0; k < 25; k++) {
                        for (int j = 0; j < 1280; j++) trozo[j] = (short) Math.round(azar.nextGaussian() * 60);
                        if (d.oir(trozo, 1280) >= OidoPropio.UMBRAL) { solos++; break; }
                    }
                Log.i("ManosNexa", "prueba: detector propio tras despertar en " + nombre + ": " + solos + " despertares solos al volver a abrir el micrófono 8 veces");
            }
        } catch (Throwable e) {
            Log.i("ManosNexa", "prueba: detector propio en " + nombre + ": error " + e.getClass().getSimpleName() + " " + e.getMessage());
        } finally { if (d != null) d.close(); }
    }

    // 0.6.9: las muestras de voz, antes y después, en /sdcard/Android/data/com.lurveta.nexa/files/voz-antes.wav y voz-despues.wav
    private static android.speech.tts.TextToSpeech vozMuestra;
    private static void muestrasDeVoz(final Context app, final String frase) {
        final java.io.File dir = app.getExternalFilesDir(null);
        final android.speech.tts.TextToSpeech[] t = new android.speech.tts.TextToSpeech[1];
        t[0] = new android.speech.tts.TextToSpeech(app, st -> {
            if (st != android.speech.tts.TextToSpeech.SUCCESS) { Log.i("ManosNexa", "prueba: voz, el motor no arrancó"); return; }
            android.speech.tts.TextToSpeech v = t[0];
            int r = v.setLanguage(new java.util.Locale("es", "CO"));
            if (r < 0) r = v.setLanguage(new java.util.Locale("es", "US"));
            if (r < 0) v.setLanguage(new java.util.Locale("es"));
            android.speech.tts.Voice antes = v.getVoice();
            Log.i("ManosNexa", "prueba: voz de antes " + (antes == null ? "ninguna" : antes.getName() + " calidad " + antes.getQuality()) + ", motor " + v.getDefaultEngine());
            v.setOnUtteranceProgressListener(new android.speech.tts.UtteranceProgressListener() {
                @Override public void onStart(String id) { }
                @Override public void onDone(String id) {
                    Log.i("ManosNexa", "prueba: voz, archivo listo " + id);
                    if ("antes".equals(id)) {
                        String elegida = Sonido.elegirVoz(v);
                        Log.i("ManosNexa", "prueba: voz de después " + (elegida == null ? "la misma, no hay otra mejor (en el teléfono)" : elegida + ", en el teléfono"));
                        v.synthesizeToFile(frase, null, new java.io.File(dir, "voz-despues.wav"), "despues");
                    }
                }
                @Override public void onError(String id) { Log.i("ManosNexa", "prueba: voz, no se pudo el archivo " + id); }
            });
            try {
                StringBuilder b = new StringBuilder();
                for (android.speech.tts.Voice x : v.getVoices()) if (x.getLocale() != null && "es".equals(x.getLocale().getLanguage()) || x.getLocale() != null && "spa".equals(x.getLocale().getISO3Language()))
                    b.append(x.getName()).append(" (").append(x.getQuality()).append(x.isNetworkConnectionRequired() ? ", red" : "").append(x.getFeatures() != null && x.getFeatures().contains(android.speech.tts.TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED) ? ", sin bajar" : "").append(") ");
                Log.i("ManosNexa", "prueba: voz, voces en español: " + b);
            } catch (Exception ignorada) { /* sin lista */ }
            v.synthesizeToFile(frase, null, new java.io.File(dir, "voz-antes.wav"), "antes");
        });
        vozMuestra = t[0];
    }

    private static final String V = "document.querySelector('.ob-pantalla:not([inert])')",
        WEB_TERMINOS = "(function(){var M=%M,L=%L,o=window.__fetchOriginal||window.fetch;window.__fetchOriginal=o;window.__terminosModo=M;"
            + "function r(s,d){return Promise.resolve(new Response(JSON.stringify(d),{status:s,headers:{'content-type':'application/json'}}))}"
            + "window.fetch=function(u,x){u=String(u&&u.url||u);var post=!!(x&&x.method==='POST'),m=window.__terminosModo,V='T9.4-P4.9',D=[{id:'terminos',titulo:'T\u00e9rminos y Condiciones',version:'9.4'},{id:'privacidad',titulo:'Pol\u00edtica de Privacidad',version:'4.9'}],"
            + "R=['Nexa para Android es una beta, una versi\u00f3n de prueba: puede fallar.','Debes tener 18 a\u00f1os o m\u00e1s.'],C='contacto@ejemplo.com';"
            + "if(!/api\\.lurveta\\.com/.test(u))return o.apply(this,arguments);var ruta=u.replace(/^https:\\/\\/api\\.lurveta\\.com/,'').split('?')[0];"
            + "if(ruta!=='/legal/aceptacion'){console.log('prueba: terminos otra '+(x&&x.method||'GET')+' '+ruta);return r(200,{success:true});}"
            + "console.log('prueba: terminos '+(post?'POST '+(x.body||''):'GET')+' modo='+m);"
            + "if(m==='sin-red')return Promise.reject(new TypeError('sin red'));"
            + "if(post){if(m==='409')return r(409,{success:false,code:'VERSION_DESACTUALIZADA',version:V});if(m==='503')return r(500,{success:false,error:'No se pudo'});window.__terminosModo='aceptada';return r(200,{success:true,version:JSON.parse(x.body).version,fecha:new Date().toISOString()});}"
            + "if(m==='aceptada')return r(200,{success:true,version:V,aceptada:true,anterior:null,documentos:D,resumen:R,contacto:C});"
            + "return r(200,{success:true,version:V,aceptada:false,anterior:m==='cambio'?'T9.3-P4.8':null,documentos:D,resumen:R,contacto:C})};"
            + "if(L&&window.nexaTerminos)window.nexaTerminos();return 'terminos '+M})()",
        WEB_INTERRUPTOR = "(function(){var p=" + V + ";if(!p)return 'sin pantalla';var b=[].slice.call(p.querySelectorAll('[role=switch]')).filter(function(x){return /Lectura clara/.test(x.textContent+(x.getAttribute('aria-label')||''))})[0];if(!b)return 'sin interruptor';b.click();return 'tocado: '+b.getAttribute('aria-checked')})()",
        // 0.7: «web escribe:una frase» abre «Escribir» si hace falta, la pone y la envía, como con el teclado
        WEB_ESCRIBE = "(function(){function p(){return " + V + "}function va(){var f=p()&&p().querySelector('form.ob-escribe');if(!f)return false;f.querySelector('input').value=%T;f.requestSubmit();return true}if(va())return 'enviada';var b=p()&&p().querySelector('.ob-campo-t');if(!b)return 'sin botón de escribir';b.click();setTimeout(va,1200);return 'abrí escribir'})()",
        // 0.7: los planes con datos fijos y sin red, para mirar las pantallas. Aquí no se abre ningún cobro: la ventana de pago responde que no
        WEB_TIENDA = "(function(){var F=[{ id: 'leer', plan: 'gratis', nombre: 'Leer' }, { id: 'conversar_mas', plan: 'premium', nombre: 'Más conversación' }, { id: 'contesto', plan: 'premium', nombre: '«Contesto por ti»' }],C={ success: true, metodos: { mercadopago: { moneda: 'COP' }, paypal: true, ventana: true }, local: { 'plan:pase7': 24000, 'plan:pase30': 56000, 'plan:pase365': 400000, 'plan:avanzado30': 76000, 'plan:avanzado365': 560000 }, planes: [{ id: 'pase7', nombre: 'Premium 7 días', dias: 7, usd: 5.99, monedasRegalo: 75 }, { id: 'pase30', nombre: 'Premium 30 días', dias: 30, usd: 13.99, monedasRegalo: 140 }, { id: 'pase365', nombre: 'Premium 1 año', dias: 365, usd: 99.99, monedasRegalo: 2085 }, { id: 'avanzado30', nombre: 'Avanzado 30 días', dias: 30, usd: 18.99, monedasRegalo: 190, avanzado: true, resumen: 'Todo Premium + 20 GB' }, { id: 'avanzado365', nombre: 'Avanzado 1 año', dias: 365, usd: 139.99, monedasRegalo: 2915, avanzado: true }] },o=window.fetch;window.fetch=function(u,x){u=String(u&&u.url||u);var d=/\\/tienda\\/catalogo/.test(u)?C:/\\/nexus\\/app\\/plan/.test(u)?{plan:'gratis',hasta:null,funciones:F}:/\\/tienda\\/ventana/.test(u)?{error:'En la prueba no se cobra.'}:null;return d?Promise.resolve(new Response(JSON.stringify(d),{status:d.error?503:200,headers:{'content-type':'application/json'}})):o.apply(this,arguments)};return 'tienda de prueba'})()",
        // Un pago de mentira de principio a fin, sin red: la dirección de la ventana no existe. Cuenta cada petición de pago que sale de la página
        WEB_COMPRA = "(function(){var c=%T,P=window.__pagos=[],S='" + "a1b2c3d4".repeat(4) + "',X={id:'b5f0a1b2c3d4e5f6a7b8c9d0',producto:'plan:pase30',nombre:'Premium 30 días',medio:'mercadopago',monto:56000,moneda:'COP',regalo:140},o=window.__f0||(window.__f0=window.fetch);"
            + "function J(s,d){return new Promise(function(ok){setTimeout(function(){ok(new Response(JSON.stringify(d),{status:s,headers:{'content-type':'application/json'}}))},300)})}function E(e,m){var y=Object.assign({},X,{estado:e});if(m)y.motivo=m;return y}"
            + "window.fetch=function(u,x){var r=String(u&&u.url||u),m=x&&x.method||'GET';if(!/\\/tienda\\/ventana/.test(r))return o.apply(this,arguments);if(m==='POST'&&!/cancelar/.test(r)){var b=JSON.parse(x.body);P.push(b);"
            + "if(c==='duda')return J(409,{success:false,code:'PAGO_POR_CONFIRMAR',error:'Estamos confirmando tu pago anterior y no te cobramos otra vez. Puedes cerrar esta página: si pasó, te llega solo. Si no pasó, podrás usar otro medio en 8 minutos.',compra:E('abierta')});"
            + "if(!(b.si||[]).length)return J(409,{success:false,code:'OTRA_VEZ',error:'Ya lo compraste hace 5 minutos. No se te cobró otra vez.',pregunta:{texto:'Ya lo compraste hace 5 minutos. ¿Quieres comprarlo otra vez?',boton:'Sí, comprarlo otra vez',si:S}});"
            + "if(c==='sinred')return Promise.reject(new TypeError('Failed to fetch'));return J(200,{success:true,url:'https://nexa-prueba.mercadopago.com/checkout',compra:E('abierta')})}"
            + "if(c==='corte')return Promise.reject(new TypeError('Failed to fetch'));return J(200,{success:true,compra:c==='rechazada'?E('rechazada','La tarjeta no tiene fondos suficientes.'):c==='cerrada'?E(/cancelar/.test(r)?'cancelada':'abierta'):E('aprobada')})};return 'compra de prueba: '+c})()",
        WEB_FOCO = "(function(){var p=" + V + ",a=document.activeElement,b=p?[].slice.call(p.querySelectorAll('.ob-pie button')):[];return 'foco en '+a.tagName+' «'+a.textContent.slice(0,90)+'» botones='+b.map(function(x){return x.textContent+(x===a||x.getAttribute('aria-checked')==='true'||x.getAttribute('aria-pressed')==='true'?' (marcado)':'')}).join(' / ')+' iguales='+(b.length>1&&b[0].className===b[1].className)})()",
        WEB_DEDO = "(function(){var p=" + V + ",b=p&&[].slice.call(p.querySelectorAll('button')).filter(function(x){return ((x.getAttribute('aria-label')||'')+' '+x.textContent).toLowerCase().indexOf(%T)>=0})[0];if(!b)return 'no está';var r=b.getBoundingClientRect(),d=devicePixelRatio;return 'dedo '+Math.round(%X+(r.left+r.width/2)*d)+' '+Math.round(%Y+(r.top+r.height/2)*d)})()",
        // «web toca:Premium» toca el primer botón de la pantalla que diga eso
        WEB_TOCA = "(function(){var p=" + V + ";if(!p)return 'sin pantalla';var b=[].slice.call(p.querySelectorAll('button')).filter(function(x){return ((x.getAttribute('aria-label')||'')+' '+x.textContent).toLowerCase().indexOf(%T)>=0})[0];if(!b)return 'no está';b.click();return 'tocado'})()",
        WEB_PANTALLA = "(function(){var p=" + V + ";return (p?p.textContent.slice(0,120):'sin pantalla')+' | clase '+document.documentElement.className+' | ancho '+innerWidth})()";
    private static android.webkit.WebView web(android.view.View v) {
        if (v instanceof android.webkit.WebView) return (android.webkit.WebView) v;
        if (v instanceof android.view.ViewGroup) for (int k = 0; k < ((android.view.ViewGroup) v).getChildCount(); k++) { android.webkit.WebView w = web(((android.view.ViewGroup) v).getChildAt(k)); if (w != null) return w; }
        return null;
    }

    // ── 0.6.10: textos cortados ──
    private static void cortes(Context app, String nombre) {
        int n = 0; StringBuilder mal = new StringBuilder();
        for (android.view.View v : android.view.inspector.WindowInspector.getGlobalWindowViews()) n += mirarCortes(v, mal);
        Log.i("ManosNexa", "prueba: cortes en " + nombre + " con letra " + app.getResources().getConfiguration().fontScale + ": " + n + " textos, " + (mal.length() == 0 ? "ninguno cortado" : "CORTADOS " + mal));
    }
    private static int mirarCortes(android.view.View v, StringBuilder mal) {
        if (v.getVisibility() != android.view.View.VISIBLE) return 0;
        int n = 0;
        if (v instanceof android.view.ViewGroup) for (int i = 0; i < ((android.view.ViewGroup) v).getChildCount(); i++) n += mirarCortes(((android.view.ViewGroup) v).getChildAt(i), mal);
        if (v instanceof PanelNexa.Pintado) { n++; if (!((PanelNexa.Pintado) v).entero()) mal.append("«lo pintado en el aro» "); }
        if (v instanceof android.widget.TextView && ((android.widget.TextView) v).length() > 0) {
            n++;
            android.text.Layout l = ((android.widget.TextView) v).getLayout();
            boolean corta = l == null || l.getHeight() > v.getHeight() - v.getPaddingTop() - v.getPaddingBottom() + 2;
            for (int i = 0; l != null && i < l.getLineCount(); i++) corta |= l.getEllipsisCount(i) > 0;
            // con Lectura clara ninguna letra baja de 18 (en la medida del teléfono)
            android.util.DisplayMetrics dm = v.getResources().getDisplayMetrics();
            if (Tema.clara && ((android.widget.TextView) v).getTextSize() < 17.6f * dm.density) mal.append("CHICA ").append(Math.round(((android.widget.TextView) v).getTextSize() / dm.density)).append(" ");
            if (corta) mal.append('«').append(((android.widget.TextView) v).getText()).append("» ");
        }
        return n;
    }
    /** Cuenta las páginas del navegador (c[0]), sus textos a la vista (c[1]) y los que traen el título (c[2]), y guarda un poco de lo que dicen. */
    private static void enPagina(android.view.accessibility.AccessibilityNodeInfo n, boolean dentro, int hondo, int[] c, StringBuilder b, String tit) {
        if (n == null || hondo > 60 || c[1] > 400) return;
        String t = (n.getText() == null ? "" : n.getText() + " ") + (n.getContentDescription() == null ? "" : n.getContentDescription()); t = t.replaceAll("\\s+", " ").trim();
        if (dentro && n.isVisibleToUser() && t.length() > 1) { c[1]++; if (tit != null && t.toLowerCase(java.util.Locale.ROOT).contains(tit)) c[2]++; if (b.length() < 160) b.append(t, 0, Math.min(40, t.length())).append(" · "); }
        boolean pagina = String.valueOf(n.getClassName()).endsWith("WebView"); if (pagina) c[0]++;
        for (int i = 0; i < n.getChildCount(); i++) enPagina(n.getChild(i), dentro || pagina, hondo + 1, c, b, tit);
    }
    private static void nodos(android.view.accessibility.AccessibilityNodeInfo n, int hondo) {
        if (n == null || hondo > 40) return; android.graphics.Rect r = new android.graphics.Rect(); n.getBoundsInScreen(r); String t = n.getText() == null ? "" : n.getText().toString(), d = n.getContentDescription() == null ? "" : n.getContentDescription().toString();
        if (n.isVisibleToUser() && t.length() + d.length() > 0) Log.i("NexaVe", "<node text=\"" + t.replaceAll("[\"\\s]+", " ") + "\" content-desc=\"" + d.replaceAll("[\"\\s]+", " ") + "\" bounds=\"[" + r.left + "," + r.top + "][" + r.right + "," + r.bottom + "]\">");
        for (int i = 0; i < n.getChildCount(); i++) nodos(n.getChild(i), hondo + 1);
    }
    private static void ventanas(String t) {
        ManosNexa m = ManosNexa.viva; if (m == null) return;
        if (t.contains("limpia") && android.os.Build.VERSION.SDK_INT >= 33) Log.i("NexaVentanas", t + " memoria borrada=" + m.clearCache());
        android.view.accessibility.AccessibilityNodeInfo a = m.getRootInActiveWindow(); Log.i("NexaVentanas", t + " activa=" + (a == null ? "nada" : a.getPackageName()));
        for (android.view.accessibility.AccessibilityWindowInfo w : m.getWindows()) { android.view.accessibility.AccessibilityNodeInfo r = w.getRoot(); android.graphics.Rect q = new android.graphics.Rect(); w.getBoundsInScreen(q); Log.i("NexaVentanas", t + " tipo=" + w.getType() + " capa=" + w.getLayer() + " activa=" + w.isActive() + " foco=" + w.isFocused() + " pip=" + w.isInPictureInPictureMode() + " «" + w.getTitle() + "» " + (r == null ? "sin respuesta" : r.getPackageName()) + " " + q); }
    }
}
