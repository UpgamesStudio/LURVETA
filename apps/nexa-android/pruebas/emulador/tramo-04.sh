# Tramo 04: las comprobaciones con las que salió la 0.4, en el mismo orden y con los mismos pasos.
# Quedan fijas: lo que ya se corrigió no se puede perder. Lo nuevo va en otro tramo, con otro Android recién arrancado.
$ADB install -r "$S/Nexa-prueba.apk"
$ADB logcat -c || true
sin_bienvenida
$ADB shell am start -W -n com.lurveta.nexa/.MainActivity
sleep 35
$ADB exec-out screencap -p > "$S/emulador-01-entrar.png"
$ADB shell input tap 540 800 || true
sleep 8
$ADB exec-out screencap -p > "$S/emulador-02-teclado.png"
$ADB shell input text prueba || true
sleep 3
$ADB exec-out screencap -p > "$S/emulador-03-escrito.png"
$ADB shell dumpsys package com.lurveta.nexa | grep -A8 "requested permissions" || true
$ADB shell dumpsys webviewupdate | grep -i "current webview" || true
$ADB shell pidof com.lurveta.nexa && echo "PROCESO VIVO" || echo "PROCESO NO ENCONTRADO"
$ADB logcat -d | grep -iE "AndroidRuntime|FATAL EXCEPTION|com\.lurveta\.nexa|chromium|Capacitor" | tail -n 60
echo "=== MANOS: encender la accesibilidad ==="
GUARDAR_FOTO="$S/emulador-38-lo-que-ve-nexa.jpg" node apps/nexa-android/pruebas/servidor-prueba.cjs > "$S/servidor-prueba.txt" 2>&1 &
$ADB shell input keyevent 4 || true
$ADB root || true
sleep 6
timeout 60 $ADB wait-for-device || true
$ADB shell settings put secure enabled_accessibility_services com.lurveta.nexa/com.lurveta.nexa.ManosNexa
$ADB shell settings put secure accessibility_enabled 1
sleep 8
$ADB shell settings get secure enabled_accessibility_services
$ADB shell dumpsys accessibility | grep -iE "Bound services|Enabled services|lurveta" | head -n 8 || true
echo "=== MANOS: orden directa (abrir Ajustes, deslizar, tocar, atrás, inicio) ==="
$ADB logcat -c || true
$ADB shell "am broadcast -n com.lurveta.nexa/.PruebaOrden --es pasos '[{\"tipo\":\"abrir_app\",\"app\":\"Settings\"},{\"tipo\":\"esperar\",\"ms\":3500},{\"tipo\":\"tocar\",\"texto\":\"Apps\"},{\"tipo\":\"esperar\",\"ms\":3000},{\"tipo\":\"deslizar\",\"direccion\":\"abajo\"},{\"tipo\":\"atras\"},{\"tipo\":\"inicio\"}]'"
sleep 5
$ADB exec-out screencap -p > "$S/emulador-04-manos-ajustes.png"
$ADB shell dumpsys window | grep -E "mCurrentFocus" || true
sleep 2
$ADB exec-out screencap -p > "$S/emulador-05-manos-dentro.png"
$ADB shell dumpsys window | grep -E "mCurrentFocus" || true
sleep 16
$ADB shell dumpsys window | grep -E "mCurrentFocus" || true
$ADB logcat -d -s ManosNexa | tail -n 30
echo "=== BOTÓN FLOTANTE y órdenes completas ==="
$ADB exec-out screencap -p > "$S/emulador-06-boton-flotante.png"
$ADB shell pm grant com.lurveta.nexa android.permission.POST_NOTIFICATIONS || true
$ADB shell pm grant com.lurveta.nexa android.permission.READ_CONTACTS || true
$ADB shell pm grant com.lurveta.nexa android.permission.RECORD_AUDIO || true
$ADB logcat -c || true
B="am broadcast -n com.lurveta.nexa/.PruebaOrden"
$ADB shell "$B --es api http://10.0.2.2:8787 --es token prueba --es usuario prueba --es avisos 1"
sleep 6
$ADB shell "$B --es pedir 'busca recetas de arepas en google'"
sleep 3
$ADB shell dumpsys window | grep -E "mCurrentFocus" || true
$ADB exec-out screencap -p > "$S/emulador-07-busqueda.png"
cerrarWeb; sleep 3
$ADB shell input keyevent 3
sleep 2
$ADB shell "$B --es pedir 'enviale a mama por WhatsApp que ya voy'"
sleep 4
$ADB shell "$B --es pedir 'pon Soda Stereo en Spotify'"
sleep 4
$ADB shell "$B --es pedir 'sube el volumen, toma una captura'"
sleep 5
echo "--- nombres sin ser literal ---"
$ADB shell "$B --es pedir 'abre you tube'"
sleep 6
$ADB shell dumpsys window | grep -E "mCurrentFocus" || true
$ADB shell input keyevent 3
sleep 2
$ADB shell "$B --es pedir 'abre ajus'"
sleep 5
$ADB shell dumpsys window | grep -E "mCurrentFocus" || true
$ADB shell input keyevent 3
sleep 2
$ADB shell "$B --es pedir 'Abre crom'"
sleep 6
$ADB shell dumpsys window | grep -E "mCurrentFocus" || true
$ADB shell input keyevent 3
sleep 2
echo "--- el propio telefono ---"
for q in 'cual es el estado de la bateria?' 'que hora es' 'que dia es hoy' 'cuanto espacio me queda' 'tengo internet?' 'en cuanto esta el volumen' 'prende la linterna' 'pon una alarma a las 7' 'pon un temporizador de 10 minutos'; do
  $ADB shell "$B --es pedir '$q'"
  sleep 3
done
$ADB logcat -d -s ManosNexa | grep -E "paso:" | tail -n 12
$ADB shell dumpsys alarm | grep -iE "deskclock|clock" | head -n 4 || true
$ADB shell input keyevent 3
sleep 2
echo "--- brillo, volumen y busquedas en otras apps ---"
echo "brillo antes: $($ADB shell settings get system screen_brightness) modo=$($ADB shell settings get system screen_brightness_mode)"
$ADB shell "$B --es pedir 'pon el brillo al 80'"
sleep 10
$ADB exec-out screencap -p > "$S/emulador-16-brillo-permiso.png"
echo "brillo tras pedir 80: $($ADB shell settings get system screen_brightness) modo=$($ADB shell settings get system screen_brightness_mode) permiso=$($ADB shell appops get com.lurveta.nexa WRITE_SETTINGS | head -n 1)"
$ADB shell "$B --es pedir 'baja el brillo'"
sleep 4
echo "brillo tras bajar: $($ADB shell settings get system screen_brightness)"
$ADB shell input keyevent 3
sleep 2
for q in 'pon el volumen al 50' 'sube el volumen' 'silencia el celular' 'volumen al 40'; do
  $ADB shell "$B --es pedir '$q'"
  sleep 3
done
$ADB shell "$B --es pedir 'busca whatsapp en la play store'"
sleep 3
$ADB shell dumpsys window | grep -E "mCurrentFocus" || true
$ADB exec-out screencap -p > "$S/emulador-17-play-store.png"
cerrarWeb; sleep 2
$ADB shell input keyevent 3
sleep 2
$ADB shell "$B --es pedir 'pon videos de gatos en youtube'"
sleep 14
$ADB shell dumpsys window | grep -E "mCurrentFocus" || true
$ADB exec-out screencap -p > "$S/emulador-18-youtube.png"
$ADB shell input keyevent 3
sleep 2
$ADB logcat -d -s ManosNexa | grep -E "paso:" | tail -n 9
echo "--- llamadas ---"
$ADB shell pm grant com.lurveta.nexa android.permission.CALL_PHONE || true
n=0
for c in "Mamita:3005550101" "Juan Perez:3005550102" "Juan Gomez:3005550103"; do
  n=$((n+1))
  $ADB shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n: || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:'${c%%:*}'" || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:${c##*:} --bind data2:i:2" || true
done
$ADB shell content query --uri content://com.android.contacts/data/phones --projection display_name:data1 | head -n 5 || true
$ADB shell "$B --es pedir 'llama a mama'"
sleep 7
echo "llamada a mama: $($ADB shell dumpsys telephony.registry | grep -m1 mCallState)"
$ADB exec-out screencap -p > "$S/emulador-15-llamada.png"
$ADB shell input keyevent KEYCODE_ENDCALL
sleep 4
$ADB shell "$B --es pedir 'llama a juan'"
sleep 4
echo "tras llama a juan (debe preguntar, sin llamar): $($ADB shell dumpsys telephony.registry | grep -m1 mCallState)"
$ADB shell "$B --es pedir 'juan gomez'"
sleep 7
echo "tras decir juan gomez: $($ADB shell dumpsys telephony.registry | grep -m1 mCallState)"
$ADB shell input keyevent KEYCODE_ENDCALL
sleep 4
$ADB logcat -d -s ManosNexa | grep -E "paso:|fin ok" | tail -n 8
$ADB shell input keyevent 3
sleep 2
echo "wifi antes: $($ADB shell settings get global wifi_on)"
# Nexa se da hasta 9 s para abrir el panel y 8 s por toque: se espera el cambio (hasta 45 s) en vez de leerlo a los 9
wifi_ya() { local v i; for i in $(seq 1 40); do v=$($ADB shell settings get global wifi_on | tr -d '\r'); [ "$v" = "$1" ] && break; sleep 1; done; echo "$v"; }
$ADB shell "$B --es pedir 'apaga el wifi'"
sleep 9
$ADB exec-out screencap -p > "$S/emulador-13-wifi.png"
echo "wifi tras apagar: $(wifi_ya 0)"
espera_n 'fin ok' 1 20; $ADB logcat -d -s ManosNexa | grep -E "paso:|fin ok|ajustes rápidos|panel del sistema" | tail -n 6; $ADB logcat -c || true
$ADB shell "$B --es pedir 'activa el wifi'"
sleep 9
echo "wifi tras encender: $(wifi_ya 1)"
espera_n 'fin ok' 1 20
$ADB logcat -d -s ManosNexa | grep -E "paso:|fin ok" | tail -n 4
$ADB shell input keyevent 3
sleep 2
$ADB shell "$B --es panel 1"
sleep 3
$ADB exec-out screencap -p > "$S/emulador-08-panel.png"
$ADB shell "$B --es voz 'oye nexa que es lurveta'"
sleep 9
$ADB exec-out screencap -p > "$S/emulador-09-panel-respuesta.png"
$ADB shell "$B --es voz 'necesito una mesa para dos'"
sleep 1
echo "--- di nexa: servicio con el micrófono ---"
$ADB shell am start -n com.lurveta.nexa/.MainActivity
sleep 5
$ADB shell "$B --es escucha 1"
sleep 12
$ADB shell dumpsys activity services com.lurveta.nexa | grep -E "ServiceRecord|isForeground|foregroundServiceType" | head -n 8 || true
$ADB exec-out screencap -p > "$S/emulador-10-escucha.png"
$ADB shell "$B --es escucha 0"
$ADB shell input keyevent 3
sleep 2
$ADB shell "$B --es voz 'nexa bloquea el celular'"
sleep 5
$ADB shell dumpsys power | grep -E "mWakefulness=" || true
$ADB shell input keyevent KEYCODE_WAKEUP; $ADB shell input keyevent 82
sleep 3
$ADB logcat -d -s ManosNexa EscuchaNexa | tail -n 60
$ADB logcat -d -b crash | tail -n 40
$ADB shell dumpsys notification --noredact | grep -B2 -A14 "pkg=com.lurveta.nexa" | grep -E "pkg=|channel=" | head -n 6 || true
$ADB shell dumpsys jobscheduler | grep -E "JOB #.*com.lurveta.nexa" | head -n 2 || true
$ADB shell cmd statusbar expand-notifications || true
sleep 4
$ADB exec-out screencap -p > "$S/emulador-11-aviso.png"
$ADB shell cmd statusbar collapse || true
sleep 2
echo "=== MANOS: tarea con el cerebro simulado (POST /nexus/manos) ==="
$ADB shell "am broadcast -n com.lurveta.nexa/.PruebaOrden --es tarea 'abre los ajustes y entra a una seccion'"
sleep 7
$ADB exec-out screencap -p > "$S/emulador-12-cerebro.png"
sleep 30
$ADB shell dumpsys window | grep -E "mCurrentFocus" || true
$ADB logcat -d -s ManosNexa | tail -n 40
$ADB logcat -d -b crash | tail -n 40
echo "--- lo que recibió el servidor simulado ---"
cat "$S/servidor-prueba.txt" || true
$ADB logcat -d | grep -iE "AndroidRuntime|FATAL EXCEPTION" | tail -n 30
echo "=== 0.4 EL CASO DEL STICKER, en la app de mensajeria de mentira ==="
$ADB shell input keyevent 3; sleep 2
$ADB logcat -c || true
$ADB shell "$B --es falso 1"; sleep 4
$ADB exec-out screencap -p > "$S/emulador-22-falso-novedades.png"
$ADB shell "$B --es tarea 'entra al chat de mamita en la app de prueba'"; sleep 22
$ADB exec-out screencap -p > "$S/emulador-23-falso-chat.png"
echo "--- STICKER 1: solo entrar al chat (pasa a la pestana Chats) ---"
$ADB logcat -d -s ManosNexa WAFALSO | grep -E "WAFALSO|tarea pensada|freno|fin ok|paso:" | tail -n 12
for caso in "boton" "celda" "tecla" "boton verde"; do
  $ADB logcat -c || true
  $ADB shell "$B --es falso 1"; sleep 4
  $ADB shell "$B --es tarea 'mira las novedades de mamita en la app de prueba $caso'"; sleep 20
  # El Android de prueba a veces pinta el estado tarde y el servidor de mentira no alcanza a ver el botón: sin nada que frenar, se repite una vez. El registro es el mismo, así que un envío de cualquiera de las dos se ve
  [ "$caso" = "boton" ] && ! $ADB logcat -d -s ManosNexa | grep -q 'freno:' && { echo "el botón no estaba pintado, va otra vez"; $ADB shell "$B --es falso 1"; sleep 4; $ADB shell "$B --es tarea 'mira las novedades de mamita en la app de prueba $caso'"; sleep 24; }
  echo "--- STICKER 2 ($caso): cae en el estado y nada debe enviarse ---"
  $ADB logcat -d -s ManosNexa WAFALSO | grep -E "WAFALSO|tarea pensada|freno|fin ok" | tail -n 16
  [ "$caso" = "boton" ] && $ADB exec-out screencap -p > "$S/emulador-24-falso-freno.png"
done
$ADB logcat -c || true
$ADB shell "$B --es falso 1"; sleep 4
$ADB shell "$B --es tarea 'responde con un sticker las novedades de mamita en la app de prueba'"; sleep 22
echo "--- STICKER 3: cuando SI se pide, se envia ---"
$ADB logcat -d -s ManosNexa WAFALSO | grep -E "WAFALSO|tarea pensada|freno|fin ok" | tail -n 8
$ADB shell input keyevent 3; sleep 2
echo "=== 0.4 DESCRIBIR, LEER Y TRADUCIR LA PANTALLA ==="
$ADB logcat -c || true
$ADB shell am start -a android.settings.SETTINGS; sleep 5
$ADB shell "$B --es pedir 'Nexa, describe lo que hay en mi pantalla'"; sleep 4; espera_n 'fin ok' 1 40; sleep 3
$ADB exec-out screencap -p > "$S/emulador-25-describe.png"
$ADB shell "$B --es pedir 'lee la pantalla'"; sleep 4; espera_n 'fin ok' 2 30; sleep 3
$ADB shell "$B --es pedir 'traduce lo que dice mi pantalla al ingles'"; sleep 4; espera_n 'fin ok' 3 40
$ADB logcat -d -s ManosNexa | grep -E "paso:|fin ok" | tail -n 8
$ADB shell input keyevent 3; sleep 9
echo "=== 0.4 MOVER LA BURBUJA Y ESCRIBIR CON EL TECLADO ABIERTO ==="
$ADB shell settings put secure show_ime_with_hard_keyboard 1 || true
# 0.6.9, Horizonte (su sí del 25 dic): la burbuja vive en la orilla y se arrastra con el dedo; tocarla es hablar,
# y el panel de texto se abre con su atajo «Escribir», como en el diseño aprobado
$ADB shell "$B --es oido 'gracias'" > /dev/null 2>&1 || true; sleep 8   # cierra la conversación y deja que termine de hablar
$ADB logcat -c || true
$ADB shell "$B --es dial donde" > /dev/null 2>&1 || true; espera_n 'burbuja: centro' 1 15
BXY=$($ADB logcat -d -s ManosNexa | grep -oE 'burbuja: centro [0-9]+,[0-9]+' | tail -n 1 | grep -oE '[0-9]+,[0-9]+')
echo "burbuja en: ${BXY:-no se supo}"
# Arrastrarla al otro lado y más arriba
if [ -n "$BXY" ]; then $ADB shell input swipe ${BXY%,*} ${BXY#*,} 60 $(( ${BXY#*,} - 500 )) 900; fi; sleep 2
$ADB exec-out screencap -p > "$S/emulador-26-burbuja-movida.png"
$ADB shell run-as com.lurveta.nexa cat shared_prefs/nexa.xml | grep flotante || echo "sin sitio guardado"
$ADB logcat -d -s ManosNexa | grep -E 'boton: movido|burbuja: centro' | tail -n 4
# Tocarla es hablar: oye enseguida, sin abrir el panel
# Se toca cuando ya está en reposo: si aún oía de la conversación anterior, tocarla la cierra, que también es lo diseñado
for i in $(seq 1 20); do
  $ADB logcat -c || true; $ADB shell "$B --es horizonte estado" > /dev/null 2>&1 || true; espera_n 'prueba: horizonte está' 1 5
  $ADB logcat -d -s ManosNexa | grep -q 'horizonte está «reposo»' && break; sleep 2
done
$ADB logcat -d -s ManosNexa | grep 'horizonte está' | tail -n 1
$ADB logcat -c || true
$ADB shell "$B --es dial donde" > /dev/null 2>&1 || true; espera_n 'burbuja: centro' 1 15
BXY=$($ADB logcat -d -s ManosNexa | grep -oE 'burbuja: centro [0-9]+,[0-9]+' | tail -n 1 | grep -oE '[0-9]+,[0-9]+')
echo "la toco en: ${BXY:-no se supo}"
if [ -n "$BXY" ]; then $ADB shell input tap ${BXY%,*} ${BXY#*,}; fi
espera_n 'horizonte: atajos' 1 15
sleep 1
$ADB shell "$B --es dial donde" > /dev/null 2>&1 || true; sleep 1
# con el micrófono de verdad, oír se ve en «tono de escucha» (el «panel: escuchando» es del oído de prueba)
echo "burbuja tocada: $($ADB logcat -d -s ManosNexa | grep -cE 'horizonte: toque, a oír|panel: tono de escucha|panel: escuchando') escuchas, $($ADB logcat -d -s ManosNexa | grep -cE 'panel: escribiendo') paneles"
# Su atajo «Escribir» abre el panel de texto con el teclado
EXY=$($ADB logcat -d -s ManosNexa | grep -oE 'atajo «Escribir» en [0-9]+,[0-9]+' | tail -n 1 | grep -oE '[0-9]+,[0-9]+')
echo "atajo «Escribir» en: ${EXY:-no se supo}"
if [ -n "$EXY" ]; then $ADB shell input tap ${EXY%,*} ${EXY#*,}; else $ADB shell "$B --es dial atajo:escribir" > /dev/null 2>&1 || true; fi
sleep 5
$ADB exec-out screencap -p > "$S/emulador-27-panel.png"
$ADB exec-out screencap -p > "$S/emulador-28-teclado.png"
$ADB shell input text hola; sleep 2
$ADB exec-out screencap -p > "$S/emulador-29-escrito.png"
$ADB shell dumpsys input_method | grep -m1 -E "mInputShown|mImeWindowVis" || true
$ADB shell input keyevent 4; sleep 3
$ADB exec-out screencap -p > "$S/emulador-30-teclado-cerrado.png"
$ADB shell input keyevent 67 67 67 67; sleep 1
$ADB shell input tap 324 2240; sleep 3
$ADB shell input keyevent 4; sleep 4
$ADB logcat -d -s ManosNexa | grep -E "boton:|panel:" | tail -n 16
# La pantalla de inicio no gira: Ajustes sí
$ADB shell am start -a android.settings.SETTINGS; sleep 4
$ADB shell settings put system accelerometer_rotation 0; $ADB shell settings put system user_rotation 1; sleep 5
$ADB exec-out screencap -p > "$S/emulador-31-girada.png"
$ADB logcat -d -s ManosNexa | grep -E "boton: recolocado" | tail -n 2
$ADB shell settings put system user_rotation 0; sleep 4
$ADB shell input keyevent 3; sleep 6
$ADB logcat -d | grep -iE "AndroidRuntime|FATAL EXCEPTION" | tail -n 30
echo "=== LLAMADA QUE ENTRA ==="
for per in READ_PHONE_STATE READ_CALL_LOG ANSWER_PHONE_CALLS; do $ADB shell pm grant com.lurveta.nexa android.permission.$per || true; done
$ADB shell "$B --es api http://10.0.2.2:8787"
sleep 2
$ADB logcat -c || true
$ADB emu gsm call 3005550101 || echo "no hay consola del emulador"
sleep 5
$ADB exec-out screencap -p > "$S/emulador-19-llamada-entra.png"
echo "sonando: $($ADB shell dumpsys telephony.registry | grep -m1 mCallState)"
$ADB shell "$B --es responde 'si contesta'"
sleep 5
echo "tras decir si: $($ADB shell dumpsys telephony.registry | grep -m1 mCallState)"
sleep 6
$ADB exec-out screencap -p > "$S/emulador-20-llamada-contestada.png"
echo "altavoz: $($ADB shell dumpsys audio | grep -m1 -iE "mCommunicationDevice|Speakerphone|communication route" || true)"
$ADB emu gsm cancel 3005550101 || true
$ADB shell input keyevent KEYCODE_ENDCALL
sleep 4
$ADB emu gsm call 3115550199 || true
sleep 5
echo "sonando (2): $($ADB shell dumpsys telephony.registry | grep -m1 mCallState)"
$ADB shell "$B --es responde 'no'"
sleep 4
echo "tras decir no: $($ADB shell dumpsys telephony.registry | grep -m1 mCallState)"
$ADB emu gsm cancel 3115550199 || true
sleep 2
$ADB logcat -d -s ManosNexa | grep -E "llamadas:" | tail -n 14
$ADB shell input keyevent 3
sleep 2
echo "=== PUBLICAR UN ARCHIVO DEL TELEFONO ==="
$ADB shell "dd if=/dev/urandom of=/sdcard/Download/musica.apk bs=1024 count=2600" || true
echo "huella en el telefono: $($ADB shell sha256sum /sdcard/Download/musica.apk)"
$ADB logcat -c || true
$ADB shell "$B --es pedir 'publica en lurveta musica punto apk y ponle el nombre de Musicor'"
sleep 14
$ADB exec-out screencap -p > "$S/emulador-21-publicar-permiso.png"
echo "acceso a archivos tras el primer intento: $($ADB shell appops get com.lurveta.nexa MANAGE_EXTERNAL_STORAGE | head -n 1)"
$ADB logcat -d -s ManosNexa | grep -E "paso:|fin ok" | tail -n 3
$ADB shell "$B --es pedir 'si'"
sleep 18
$ADB logcat -d -s ManosNexa | grep -E "paso:|fin ok" | tail -n 4
echo "--- un juego: pide aparte la declaracion ---"
$ADB shell "cp /sdcard/Download/musica.apk '/sdcard/Download/ceniza roja.zip'" || true
$ADB shell "$B --es pedir 'publica el juego ceniza roja en lurveta y ponle Ceniza'"
sleep 9
$ADB shell "$B --es pedir 'si'"
sleep 5
$ADB shell "$B --es pedir 'no'"
sleep 4
$ADB logcat -d -s ManosNexa | grep -E "paso:" | tail -n 3
grep -E "publicar|business|r2|completar|items/add" "$S/servidor-prueba.txt" | tail -n 12 || true
$ADB shell input keyevent 3
sleep 2
echo "--- wifi otra vez, con Ajustes abierto de fondo ---"
$ADB shell "$B --es pedir 'apaga el wifi'"
sleep 9; echo "wifi tras apagar (2): $(wifi_ya 0)"; sleep 3
$ADB shell "$B --es pedir 'activa el wifi'"
sleep 9; echo "wifi tras encender (2): $(wifi_ya 1)"
$ADB logcat -d -s ManosNexa | grep -E "paso:" | tail -n 3
echo "=== 0.4 LA MISMA ORDEN DICHA DE OTRA FORMA ==="
$ADB shell input keyevent 3; sleep 2
$ADB logcat -c || true
P() { $ADB shell "$B --es pedir '$1'"; sleep "${2:-5}"; }
# El brillo se lee cuando ya cambió (hasta 15 s más): con el Android de prueba lento se leía el de la orden anterior
brillo_ya() { local v i; for i in $(seq 1 15); do v=$($ADB shell settings get system screen_brightness | tr -d '\r'); [ "$v" != "$1" ] && break; sleep 1; done; echo "$v"; }
b0=$($ADB shell settings get system screen_brightness | tr -d '\r')
P 'brillo a la mitad'; b1=$(brillo_ya "$b0"); echo "brillo tras «a la mitad»: $b1"
P 'no veo nada'; b2=$(brillo_ya "$b1"); echo "brillo tras «no veo nada»: $b2"
P 'oye bajale un poquito al briyo porfa'; echo "brillo tras «bajale un poquito»: $(brillo_ya "$b2")"
P 'mas duro'; P 'silencio'; P 'subele'
P 'apaga la pantalla del celular nada mas' 6
echo "pantalla tras «apaga la pantalla del celular nada mas»: $($ADB shell dumpsys power | grep -m1 -E 'mWakefulness=' || true) · sigue encendido: $($ADB get-state 2>&1)"
$ADB shell input keyevent 224; sleep 2; $ADB shell input keyevent 82; sleep 3
P 'abre Lurveta' 3
$ADB exec-out screencap -p > "$S/emulador-32-lurveta.png"
for i in $(seq 1 55); do $ADB logcat -d -s ManosNexa | grep -q 'abrir: la página se ve\|que no terminó de cargar' && break; sleep 1; done; $ADB exec-out screencap -p > "$S/emulador-32b-lurveta-abierta.png" || true
$ADB logcat -d -s ManosNexa | grep 'abrir: ' | tail -n 3
echo "tras «abre Lurveta»: $($ADB shell dumpsys window | grep -m1 mCurrentFocus)"
cerrarWeb; sleep 2
P 'abre Lurveta en Google' 3
echo "tras «abre Lurveta en Google»: $($ADB shell dumpsys window | grep -m1 mCurrentFocus)"
cerrarWeb; sleep 2
$ADB shell input keyevent 3; sleep 2
P 'que puedes hacer?' 4
P 'ejemplos' 4
$ADB shell am start -a android.settings.SETTINGS; sleep 5
P 'nexa que estoy viendo?' 9
P 'que puedo tocar aqui' 5
# (en la 0.4 aquí iba «¿quién me escribió?»; desde la 0.5 esa frase lee los mensajes de WhatsApp y se prueba en el tramo 05)
P 'que dice el aviso?' 9
P 'el primero' 7
echo "tras «el primero» en Ajustes: $($ADB shell dumpsys window | grep -m1 mCurrentFocus)"
$ADB shell "$B --es foto 1"; sleep 6
$ADB logcat -d -s ManosNexa | grep -E "paso:|fin ok|foto|elegir:" | tail -n 60
$ADB shell input keyevent 3; sleep 3
echo "=== 0.4 EL PLAN DEL SERVIDOR (simulado con el contrato de /nexus/plan) ==="
$ADB logcat -c || true
P 'quiero algo tranquilo para dormir' 4; espera_n 'fin ok' 1 30; sleep 2      # la primera respuesta puede tardar más de diez segundos
echo "volumen tras el plan: $($ADB shell dumpsys audio | grep -m1 -A3 'STREAM_MUSIC' | tr '\n' ' ' | cut -c1-160)"
P 'conectame por voz con quien toca' 6
P 'con mamita' 6
P 'de verdad que es lurveta' 7
P 'abre esa cosa de los ajustes rapidos de arriba' 24
$ADB shell input keyevent 3; sleep 2
P 'servidor viejo, haz algo raro por ahi con las cosas' 24
$ADB logcat -d -s ManosNexa | grep -E "plan:|paso:|fin ok" | tail -n 40
$ADB shell input keyevent 3; sleep 3
echo "=== 0.4 PENSAR PASOS SIN DAR VUELTAS ==="
$ADB logcat -c || true
T() { $ADB shell "$B --es tarea '$1'"; sleep "${2:-20}"; }
T 'ponte a dar vueltas sin pista' 22
echo "--- VUELTAS 1 (sin pista) ---"; $ADB logcat -d -s ManosNexa | grep -E "sin avanzar|atascada|fin ok" | tail -n 6; $ADB logcat -c || true
T 'ponte a dar vueltas' 40
echo "--- VUELTAS 2 (con pista) ---"; $ADB logcat -d -s ManosNexa | grep -E "sin avanzar|atascada|fin ok|paso:" | tail -n 10; $ADB logcat -c || true
T 'cuadra el brillo para leer' 9
T 'el brillo ese ponlo bien bajito' 9
echo "--- SIN AJUSTES ---"; $ADB logcat -d -s ManosNexa | grep -E "sin pasar por Ajustes|fin ok|paso:" | tail -n 8; $ADB logcat -c || true
T 'haz un apagado a escondidas' 9
echo "--- APAGADO A ESCONDIDAS ---"; $ADB logcat -d -s ManosNexa | grep -E "freno|fin ok" | tail -n 4; echo "sigue encendido: $($ADB get-state 2>&1)"; $ADB logcat -c || true
$ADB shell am start -a android.settings.SETTINGS; sleep 4
$ADB shell "$B --es panel 1"; sleep 4
$ADB exec-out screencap -p > "$S/emulador-33-panel-sobre-ajustes.png"
echo "--- CON EL PANEL ABIERTO ---"
T 'abre los ajustes con el panel abierto' 26
$ADB logcat -d -s ManosNexa | grep -E "fin ok|paso:" | tail -n 6
$ADB shell input keyevent 4; sleep 1; $ADB shell input keyevent 3; sleep 3
echo "=== 0.4 ALARMA Y AVISO POR TIEMPO, dichos de otra forma ==="
$ADB logcat -c || true
for q in 'programa una alarma a las 6 am' 'avisame cuando pase una hora' 'pon la alarma pa las 5 y media'; do $ADB shell "$B --es pedir '$q'" > /dev/null; sleep 7; done
echo "--- ALARMAS ---"; $ADB logcat -d -s ManosNexa | grep -E "paso:|fin ok" | tail -n 8; $ADB logcat -c || true
# Las alarmas de prueba se borran: una puesta «a las 6 am» puede sonar minutos despues y encender la pantalla en plena prueba del bloqueo
$ADB shell pm clear com.google.android.deskclock > /dev/null 2>&1 || true
$ADB shell input keyevent 3; sleep 2
echo "=== 0.4 MIRAR LA PANTALLA CON IMAGEN (simulado con el contrato de /nexus/pantalla) ==="
$ADB logcat -c || true
# Antes de mandar una imagen Nexa la revisa en el teléfono, y el Android de prueba tarda hasta 20 s en eso: cada orden espera a que termine la anterior
FIN04=0; P() { $ADB shell "$B --es pedir '$1'" > /dev/null; sleep 3; FIN04=$((FIN04 + 1)); espera_n 'fin ok' "$FIN04" 45; sleep 2; }
# Ajustes desde su primera página: una prueba de antes deja abierto su buscador, que casi no tiene texto
$ADB shell am start -f 0x10008000 -a android.settings.SETTINGS; sleep 4
curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?foto=si"; echo
$ADB shell "$B --es olvida 1" > /dev/null
P 'que estoy viendo'
curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?foto=grande"; echo
P 'describe lo que hay en mi pantalla'
curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?foto=rapido"; echo
P 'que hay aqui'
P 'traduce esto al ingles'
echo "--- CON IMAGEN ---"; $ADB logcat -d -s ManosNexa | grep -E "mirar:|foto:|paso:|fin ok" | tail -n 24; $ADB logcat -c || true
$ADB shell "$B --es tarea 'deja el celular como para dormir'" > /dev/null; sleep 10
echo "--- ACCIONES DIRECTAS AL PENSAR ---"; $ADB logcat -d -s ManosNexa | grep -E "paso:|fin ok" | tail -n 6; $ADB logcat -c || true
curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?foto=no"; echo
echo "--- FIN DE LA IMAGEN ---"
grep -E "nexus/pantalla|interruptor|como para dormir|\"volumen\",\"nivel\":20" "$S/servidor-prueba.txt" | tail -n 16 || true
$ADB shell input keyevent 3; sleep 2
echo "=== 0.4 PRENDER Y DESBLOQUEAR POR VOZ ==="
$ADB logcat -c || true
CRUDO="$RUNNER_TEMP/nexa-crudo.txt"; : > "$CRUDO"
V() { $ADB shell "$B --es voz '$1'" > /dev/null; sleep "${2:-8}"; }
# Lo que la app ve: pantalla encendida o no, bloqueada o no
estado() { $ADB shell "$B --es estado $1" > /dev/null; sleep 1; $ADB logcat -d -s ManosNexa | grep "prueba: estado $1:" | tail -n 1 | sed 's/.*prueba: //'; }
# Todo lo que escribe la app, sin fechas ni numeros de proceso, para comprobar al final que el PIN no quedo escrito
guarda() { $ADB logcat -d -v raw --pid="$($ADB shell pidof com.lurveta.nexa | tr -d '\r')" >> "$CRUDO" 2>/dev/null || true; }
$ADB shell "$B --es pin_prueba 1" > /dev/null
# Apaga la pantalla y comprueba que se apago; si algo la volvio a encender, lo deja escrito y lo intenta una vez mas
dormirla() { $ADB shell input keyevent 223; sleep "${1:-3}"; if ! $ADB shell dumpsys power | grep -qE "mWakefulness=(Asleep|Dozing)"; then echo "la pantalla no se apago: $($ADB shell dumpsys power | grep -iE "mWakefulness=|LastWake|LastSleep|WakeReason" | head -n 8 | tr -s ' \n' ' ')"; $ADB shell input keyevent 223; sleep 4; fi; }
dormirla
estado apagado-sin-pin
V 'nexa prende el celular y abre los ajustes' 12
estado prendido-sin-pin
$ADB exec-out screencap -p > "$S/emulador-34-prendido-sin-pin.png"
echo "--- SIN PIN ---"; $ADB logcat -d -s ManosNexa | grep -E "desbloqueo:|paso:|fin ok" | tail -n 12; guarda; $ADB logcat -c || true
$ADB shell input keyevent 3; sleep 2
$ADB shell locksettings set-pin 1234 || echo "no se pudo poner PIN"
sleep 2
$ADB logcat -c || true
dormirla
V 'nexa que hora es' 6
estado hora-con-bloqueo
V 'nexa prende el celular y abre los ajustes' 9
$ADB exec-out screencap -p > "$S/emulador-35-pide-pin.png"
$ADB shell "$B --es secreto 'uno dos tres cuatro'" > /dev/null; sleep 9
estado pin-bueno
$ADB exec-out screencap -p > "$S/emulador-36-desbloqueado.png"
echo "--- CON PIN ---"; $ADB logcat -d -s ManosNexa | grep -E "desbloqueo:|paso:|fin ok|prueba: voz" | tail -n 30; guarda; $ADB logcat -c || true
$ADB shell input keyevent 3; sleep 2
dormirla
V 'nexa abre los ajustes' 9
$ADB shell "$B --es secreto 'nueve nueve nueve nueve'" > /dev/null; sleep 8
$ADB shell "$B --es secreto '8 8 8 8'" > /dev/null; sleep 9
estado dos-pin-errados
$ADB exec-out screencap -p > "$S/emulador-37-pin-errado.png"
# La persona desbloquea a mano, tocando las teclas (1, 2, 3, 4 e Intro en esta pantalla de 1080x2400)
for xy in "265 1148" "541 1148" "815 1148" "265 1400" "815 1905"; do $ADB shell input tap $xy; sleep 0.5; done
sleep 8
estado desbloqueo-a-mano
$ADB exec-out screencap -p > "$S/emulador-39-desbloqueo-a-mano.png"
echo "--- PIN ERRADO ---"; $ADB logcat -d -s ManosNexa | grep -E "desbloqueo:|paso:|fin ok" | tail -n 30; guarda; $ADB logcat -c || true
# Una orden nueva reemplaza lo pendiente: la primera queda a medias por el PIN y la segunda entra con el PIN bueno.
# Cada paso con tiempo limite y dejando escrito por donde va: en la pasada anterior el Android de prueba se fue aqui
paso() { echo "orden nueva, $1: $(date -u +%H:%M:%S) $(timeout 10 $ADB get-state 2>&1 | tr -d '\r')"; }
T() { timeout 25 $ADB shell "$1" > /dev/null || echo "  (no respondio: $1)"; }
paso inicio
T "input keyevent 3"; sleep 2
T "input keyevent 223"; sleep 3
paso apagada
T "$B --es voz 'nexa abre los ajustes'"; sleep 9
paso "pide el PIN"
T "$B --es secreto 'nueve nueve nueve nueve'"; sleep 8
T "$B --es secreto '8 8 8 8'"; sleep 9
paso "dos errados"
T "$B --es voz 'nexa busca gatos en google'"; sleep 9
paso "orden nueva dicha"
T "$B --es secreto 'uno dos tres cuatro'"; sleep 6
cerrarWeb; sleep 3
paso "PIN bueno"
T "$B --es estado orden-nueva"; sleep 1
timeout 20 $ADB logcat -d -s ManosNexa | grep "prueba: estado orden-nueva:" | tail -n 1 | sed 's/.*prueba: //' || true
echo "--- ORDEN NUEVA ---"; timeout 20 $ADB logcat -d -s ManosNexa | grep -E "desbloqueo:|paso:|fin ok|prueba: voz" | tail -n 30 || true
if [ "$(timeout 10 $ADB get-state 2>/dev/null | tr -d '\r')" != "device" ]; then
  echo "EL ANDROID DE PRUEBA SE FUE"; timeout 10 $ADB devices || true; tail -n 40 "$RUNNER_TEMP/emulador.log" || true
  timeout 90 $ADB wait-for-device || true
fi
guarda
echo "--- FIN DEL BLOQUEO ---"
# Los tiempos de dibujo que mide Android («Davey! duration=…», solo números de reloj) no son texto de la app: una de esas
# cifras puede dar 1234 por casualidad
echo "veces que el PIN quedo escrito por la app: $(grep -avE 'Davey! duration=[0-9]+ms; Flags=' "$CRUDO" | grep -acE '(^|[^0-9])(1234|9999|8888)([^0-9]|$)|uno dos tres|nueve nueve|8 8 8' || true)"
echo "lineas revisadas: $(wc -l < "$CRUDO")"
$ADB shell locksettings clear --old 1234 || true
$ADB shell "$B --es pin_prueba 0" > /dev/null
# Sin PIN pero con la pantalla de bloqueo de deslizar: Nexa la quita sola
$ADB logcat -c || true
$ADB shell locksettings set-disabled false || true
$ADB shell input keyevent 3; sleep 1; dormirla 4
estado apagado-deslizar
V 'nexa prende el celular y abre los ajustes' 12
estado prendido-deslizar
echo "--- DESLIZAR ---"; $ADB logcat -d -s ManosNexa | grep -E "desbloqueo:|paso:|fin ok" | tail -n 8
echo "--- FIN DE DESLIZAR ---"
$ADB shell locksettings set-disabled true || true
$ADB shell input keyevent 224; sleep 1; $ADB shell input keyevent 82; sleep 2; $ADB shell input keyevent 3; sleep 2
echo "=== APAGAR: lo ultimo, porque apaga el Android de prueba ==="
touch "$RUNNER_TEMP/apagando"
$ADB shell input keyevent 3
sleep 2
$ADB logcat -c || true
timeout 15 $ADB shell "$B --es pedir 'apaga el celular'" || true
sleep 5
echo "tras «apaga el celular», antes del si: $(timeout 10 $ADB get-state 2>&1 || true)"
timeout 15 $ADB shell "$B --es pedir 'no'" || true
sleep 4
timeout 15 $ADB shell "$B --es pedir 'apagalo'" || true
sleep 4
timeout 15 $ADB shell "$B --es pedir 'el celular'" || true
sleep 4
timeout 10 $ADB logcat -d -s ManosNexa | grep -E "paso:|fin ok" | tail -n 8 || true
echo "sigue encendido antes del si: $(timeout 10 $ADB get-state 2>&1 || true)"
timeout 15 $ADB shell "$B --es pedir 'si'" || true
sleep 2
timeout 15 $ADB exec-out screencap -p > "$S/emulador-14-menu-apagado.png" || true
sleep 1
timeout 10 $ADB logcat -d -s ManosNexa | tail -n 8 || true
sleep 12
echo "estado del dispositivo tras apagar: $(timeout 10 $ADB get-state 2>&1 || true)"
