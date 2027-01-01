#!/usr/bin/env bash
# Prueba la APK que se reparte (release, sin ganchos de prueba) en un Android de verdad: bash probar.sh <caso> <prueba|publica>
# Como no hay ganchos ni registro detallado, todo se mira desde fuera: lo que Android anota de quién abre el micrófono (dumpsys audio),
# las ventanas que hay y las fotos de la pantalla.
CASO="$1"; APP="$2"; S="$RUNNER_TEMP/salida"; mkdir -p "$S"; SDK="$ANDROID_HOME"; ADB="$SDK/platform-tools/adb"; IMG="system-images;android-34;google_apis;x86_64"
case "$CASO" in enciende26) IMG="system-images;android-26;google_apis;x86_64" ;; enciende16k|web16k) IMG="system-images;android-35;google_apis_ps16k;x86_64" ;; enciende36) IMG="system-images;android-36;google_apis;x86_64" ;; esac
R="$S/resumen-$CASO-$APP.txt"; : > "$R"
case "$APP" in prueba) Q=com.lurveta.nexa; APK="$RUNNER_TEMP/apk/Nexa.apk" ;; *) Q=com.lurveta.nexa.app; APK="$RUNNER_TEMP/apk/Nexa-publica.apk" ;; esac
dice() { echo "$*" | tee -a "$R"; }
v() { if [ "$1" = 1 ]; then dice "✓ $2"; else dice "✗ $2"; fi; }
foto() { $ADB exec-out screencap -p > "$S/$CASO-$APP-$1.png" 2>/dev/null; }

# ── Un cuarto con sonido de mentira: lo que se ponga en «cuarto» es lo que oye el micrófono del celular ──
CU="$RUNNER_TEMP/cuarto"; VZ="$RUNNER_TEMP/voces"; mkdir -p "$CU" "$VZ"
if [ "$CASO" = oye ] || [ "$CASO" = charla ]; then
  sudo apt-get update -qq > /dev/null 2>&1; sudo apt-get install -y -qq espeak-ng ffmpeg > /dev/null 2>&1
  python3 -m venv "$RUNNER_TEMP/py"; PY="$RUNNER_TEMP/py/bin/python"; "$PY" -m pip install -q piper-tts huggingface_hub 2>&1 | tail -2
  "$PY" - "$VZ" <<'P'
import shutil, sys
from huggingface_hub import hf_hub_download
for r in ("es/es_MX/claude/high/es_MX-claude-high", "es/es_AR/daniela/high/es_AR-daniela-high", "es/es_MX/ald/medium/es_MX-ald-medium", "es/es_ES/davefx/medium/es_ES-davefx-medium"):
    for x in (".onnx", ".onnx.json"):
        shutil.copy(hf_hub_download("rhasspy/piper-voices", r + x), sys.argv[1] + "/" + r.split("/")[-1] + x)
P
  ls -l "$VZ"
fi

export ANDROID_AVD_HOME="$HOME/.android/avd"; mkdir -p "$ANDROID_AVD_HOME"
for k in 1 2 3; do yes | "$SDK/cmdline-tools/latest/bin/sdkmanager" --install emulator platform-tools "$IMG" "build-tools;36.0.0" > /dev/null 2>&1 || true; [ -x "$SDK/emulator/emulator" ] && [ -d "$SDK/system-images" ] && break; sleep 15; done
echo no | "$SDK/cmdline-tools/latest/bin/avdmanager" create avd --force -n nexa --package "$IMG" --device pixel_6 > /dev/null 2>&1
nohup "$SDK/emulator/emulator" -port 5554 -avd nexa -no-window -gpu swiftshader_indirect -no-boot-anim -no-snapshot -no-metrics -memory 4096 -cores 4 -camera-back none -accel on $(grep -qxE "oye|charla" <<< "$CASO" && echo "-qemu -cpu host") > "$S/emulador-$CASO-$APP.log" 2>&1 &
timeout 120 $ADB wait-for-device; timeout 420 bash -c 'until [ "$("$0" shell getprop sys.boot_completed 2>/dev/null | tr -d "\r")" = 1 ]; do sleep 4; done' "$ADB" || { dice "✗ Android no arrancó"; exit 0; }
$ADB shell settings put global hide_error_dialogs 1; $ADB root > /dev/null; sleep 5; timeout 60 $ADB wait-for-device

poner() {    # paquete apk
  local q="$1"
  $ADB install -r -g "$2" 2>&1 | tail -1
  for p in POST_NOTIFICATIONS READ_CONTACTS RECORD_AUDIO CALL_PHONE READ_PHONE_STATE ANSWER_PHONE_CALLS READ_CALL_LOG; do $ADB shell pm grant "$q" android.permission.$p > /dev/null 2>&1 || true; done
  local u; u="$($ADB shell stat -c %u /data/data/$q | tr -d '\r')"
  $ADB shell "mkdir -p /data/data/$q/shared_prefs; echo '<?xml version=\"1.0\" encoding=\"utf-8\" standalone=\"yes\" ?><map><boolean name=\"escucha\" value=\"$ESCUCHA\" /><boolean name=\"llamadas\" value=\"true\" /></map>' > /data/data/$q/shared_prefs/nexa.xml; echo '<?xml version=\"1.0\" encoding=\"utf-8\" standalone=\"yes\" ?><map><boolean name=\"apagado\" value=\"true\" /></map>' > /data/data/$q/shared_prefs/nexa_mensaje_dia.xml; chown -R $u:$u /data/data/$q/shared_prefs; chmod 771 /data/data/$q/shared_prefs; chmod 660 /data/data/$q/shared_prefs/*.xml; restorecon -R /data/data/$q/shared_prefs"
}
manos() { $ADB shell settings put secure enabled_accessibility_services "$1"; $ADB shell settings put secure accessibility_enabled 1; }
sin_manos() { $ADB shell settings delete secure enabled_accessibility_services > /dev/null; $ADB shell settings put secure accessibility_enabled 0; }
M="com.lurveta.nexa.ManosNexa"
ESCUCHA=true
# El oído propio no corre en un emulador; con este ajuste del sistema (solo por adb) sí, para probar la misma APK que se reparte
$ADB shell settings put global nexa_prueba_microfono 1

# Cada apertura del micrófono, como la anota Android
echo > "$S/rec.txt"
( while :; do $ADB shell dumpsys audio 2>/dev/null | grep -aE 'rec (start|stop|release|update)' >> "$S/rec.txt"; sleep 1; done ) & VIGIA=$!
recs() { tr -d '\r' < "$S/rec.txt" | grep -a "rec start" | sort -u; }
aperturas() { recs | grep -c "pack:com.lurveta\|pack:${1:-com.lurveta}"; }
# ¿Alguien de Nexa tiene el micrófono en este momento?
abierto() { $ADB shell dumpsys audio | tr -d '\r' | sed -n '/RecordActivityMonitor dump/,/vents log/p' | grep -av 'vents log' | grep -ac 'com.lurveta'; }
en() { local a b; a=$(aperturas); sleep "$1"; b=$(aperturas); echo $((b - a)); }
abrir_app() { $ADB shell monkey -p "$Q" -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1; sleep 8; }

case "$CASO" in
enciende*)
  dice "Android $($ADB shell getprop ro.build.version.release | tr -d '\r'), páginas de memoria de $($ADB shell getconf PAGE_SIZE 2>/dev/null | tr -d '\r') bytes"
  # El servicio queda unido y el micrófono abierto, según Android (en Android 8 no hay lista de quién graba: lo dice el permiso en uso)
  unido() { $ADB shell dumpsys accessibility | tr -d '\r' | grep -iE -A3 'bound services|services:\{' | grep -c "label=Nexa"; }
  usa() { [ "$(abierto)" -ge 1 ] && { echo 1; return; }; $ADB shell dumpsys media.audio_flinger | tr -d '\r' | grep -A40 'Input thread' | grep -cE '^ +(yes|\*)|[0-9]+ Active|Active record client' ; }
  poner "$Q" "$APK"; abrir_app; P0="$($ADB shell pidof $Q | tr -d '\r')"; v "$([ -n "$P0" ] && echo 1)" "abre y sigue abierta"
  for k in 1 2 3; do
    manos "$Q/$M"; sleep 30; P="$($ADB shell pidof $Q | tr -d '\r')"; foto "enciende-$k"
    v "$([ -n "$P" ] && [ "$P" = "$P0" ] && echo 1)" "al dar la accesibilidad ($k de 3) no se cierra (proceso $P0 → $P)"; v "$([ "$(unido)" -ge 1 ] && echo 1)" "el servicio queda unido ($k)"
    [ $k = 3 ] || { sin_manos; sleep 6; P0="$($ADB shell pidof $Q | tr -d '\r')"; }
  done
  dice "  razones de cada cierre de Nexa, según Android:"; $ADB shell dumpsys activity exit-info $Q | tr -d '\r' | grep -E "timestamp|reason|description" | cut -c1-200 | tee -a "$R"
  $ADB logcat -b events -d | tr -d '\r' | grep -E 'am_(anr|kill|proc_died|crash|proc_start)|boot_progress_system_run' | grep -a "lurveta\|boot_progress" | cut -c1-240 | sed 's/^/    /' | tee -a "$R"
  dice "  arranques del sistema de este Android: $($ADB logcat -b events -d | grep -c boot_progress_system_run), sus propias caídas: $($ADB logcat -b crash -d | grep -c 'FATAL EXCEPTION IN SYSTEM PROCESS')"
  for k in $(seq 1 30); do [ "$(usa)" -ge 1 ] && break; sleep 2; done; v "$([ "$(usa)" -ge 1 ] && echo 1)" "y oye: el micrófono queda abierto"
  $ADB shell cat /data/data/$Q/shared_prefs/nexa_oido.xml 2>/dev/null | tr -d '\r' | sed 's/&#10;/\n/g' | tail -12 | sed 's/^/  /' | cut -c1-200 | tee -a "$R" ;;
web16k)
  # Control: el mismo Android de 16 KB, sin Nexa, con una app mínima que solo tiene el visor web del sistema
  J="$(ls -d "$SDK"/platforms/android-3* | sort -V | tail -1)/android.jar"; B="$(ls -d "$SDK"/build-tools/3* | sort -V | tail -1)"; W="$RUNNER_TEMP/visor"; mkdir -p "$W/j" "$W/d"; V=.github/nexa-release/visor
  javac -nowarn -source 8 -target 8 -cp "$J" -d "$W/j" $V/Visor.java 2>&1 | grep -v warning
  "$B/d8" --lib "$J" --min-api 26 --output "$W/d" "$W"/j/control/visor/*.class && "$B/aapt2" link -I "$J" --manifest $V/AndroidManifest.xml -o "$W/a.apk" && (cd "$W/d" && zip -q ../a.apk classes.dex) && "$B/zipalign" -f -P 16 4 "$W/a.apk" "$W/b.apk"
  keytool -genkeypair -keystore "$W/k.jks" -storepass android -keypass android -alias k -keyalg RSA -validity 30 -dname CN=control > /dev/null 2>&1
  "$B/apksigner" sign --ks "$W/k.jks" --ks-pass pass:android --out "$W/c.apk" "$W/b.apk"; $ADB install -r "$W/c.apk" 2>&1 | tail -1
  for k in 1 2 3 4; do
    $ADB shell am start -n control.visor/.Visor > /dev/null 2>&1; sleep 3; P0="$($ADB shell pidof control.visor | tr -d '\r')"; sleep 85; P="$($ADB shell pidof control.visor | tr -d '\r')"; foto "visor-$k"
    dice "  visor abierto 88 s ($k de 4): proceso $P0 → $P"; $ADB shell am force-stop control.visor; sleep 2
  done
  dice "  razones de cada cierre, según Android:"; $ADB shell dumpsys activity exit-info control.visor | tr -d '\r' | grep -E "process=" | cut -c1-200 | tee -a "$R"
  $ADB shell dumpsys webviewupdate | grep -i 'current webview' | tee -a "$R"
  v 1 "control con el visor web" ;;
reabre)
  poner "$Q" "$APK"; abrir_app; manos "$Q/$M"; sleep 25
  dice "al encender: $(aperturas) aperturas, abierto ahora: $(abierto)"
  n=$(en 30); v "$([ "$n" -le 1 ] && [ "$(abierto)" -ge 1 ] && echo 1)" "oye con el micrófono quieto: $n aperturas en 30 s"
  P="$($ADB shell pidof $Q | tr -d '\r')"
  sin_manos; sleep 6; a=$(abierto); v "$([ "$a" = 0 ] && echo 1)" "con la accesibilidad apagada suelta el micrófono (abierto: $a)"; foto sin-accesibilidad
  n=$(en 20); v "$([ "$n" = 0 ] && echo 1)" "y no lo vuelve a abrir: $n aperturas en 20 s"
  for k in 1 2 3; do manos "$Q/$M"; sleep 9; [ $k = 3 ] || { sin_manos; sleep 4; }; done
  dice "misma app viva todo el rato: $([ "$P" = "$($ADB shell pidof $Q | tr -d '\r')" ] && echo sí || echo no)"
  sleep 8; n=$(en 60); foto despues; v "$([ "$n" -le 2 ] && echo 1)" "tras cerrar y abrir tres veces el servicio, el micrófono no parpadea: $n aperturas en 60 s"
  a=$(abierto); v "$([ "$a" -ge 1 ] && echo 1)" "y sigue oyendo (abierto: $a)"
  # Una llamada hace que todos suelten el micrófono a la vez: ahí es donde dos oídos vivos se lo empiezan a pelear
  max=0; for k in 1 2 3 4 5 6; do
    $ADB emu gsm call 300555020$k > /dev/null; sleep 4; $ADB emu gsm cancel 300555020$k > /dev/null; n=$(en 15); dice "  llamada perdida $k: $n aperturas en los 15 s siguientes"; [ "$n" -gt "$max" ] && max=$n
  done; n=$(en 30); v "$([ "$max" -le 2 ] && [ "$n" -le 1 ] && echo 1)" "tras seis llamadas perdidas, el micrófono vuelve una vez y se queda (lo más: $max en 15 s; después, $n en 30 s)"
  a=$(abierto); v "$([ "$a" = 1 ] && echo 1)" "un solo oído con el micrófono (abiertos: $a)" ;;
dos)
  poner com.lurveta.nexa "$RUNNER_TEMP/apk/Nexa.apk"; poner com.lurveta.nexa.app "$RUNNER_TEMP/apk/Nexa-publica.apk"
  for q in com.lurveta.nexa com.lurveta.nexa.app; do $ADB shell monkey -p $q -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1; sleep 7; done
  manos "com.lurveta.nexa/$M:com.lurveta.nexa.app/$M"; sleep 30
  n=$(en 120); a=$(abierto); foto dos; v "$([ "$n" -le 6 ] && echo 1)" "con las dos Nexa instaladas y oyendo, el micrófono no parpadea: $n aperturas en 2 minutos"
  v "$([ "$a" -ge 1 ] && echo 1)" "una de las dos sí oye (abierto: $a)"
  for q in com.lurveta.nexa com.lurveta.nexa.app; do dice "  $q: $(recs | grep -c "pack:$q\$") aperturas en total"; done ;;
sinmanos)
  poner "$Q" "$APK"; abrir_app; sleep 15; foto app
  n=$(en 60); t=$(recs | wc -l); foto despues; v "$([ "$n" = 0 ] && echo 1)" "sin la accesibilidad, el micrófono ni se abre: $n aperturas en 60 s (de cualquier app: $t en total)"
  a=$($ADB shell dumpsys notification --noredact | grep -c 'android.title=.*Nexa te escucha'); v "$([ "$a" = 0 ] && echo 1)" "y no queda el aviso «Nexa te escucha» (avisos: $a)"
  manos "$Q/$M"; a=0; for k in $(seq 1 45); do sleep 1; a=$(abierto); [ "$a" -ge 1 ] && [ "$k" -ge 20 ] && break; done; v "$([ "$a" -ge 1 ] && echo 1)" "al encenderla, oye sin tocar nada más (abierto: $a)" ;;
llamada)
  ESCUCHA=false; poner "$Q" "$APK"; abrir_app; manos "$Q/$M"; sleep 15; $ADB shell input keyevent 3; sleep 2
  despierta() { $ADB shell input keyevent 224; sleep 1; }
  libre() { despierta; $ADB shell wm dismiss-keyguard; sleep 1; $ADB shell input text 1234; $ADB shell input keyevent 66; sleep 2; $ADB shell input keyevent 3; sleep 2; }
  ventanas() { $ADB shell dumpsys window windows | tr -d '\r' | grep -c "Window{.* $Q}"; }
  antes=$(ventanas); $ADB shell locksettings set-pin 1234 > /dev/null
  for L in bloqueado bloqueado-b desbloqueado; do
    case $L in bloqueado*) true ;; *) false ;; esac && { $ADB shell input keyevent 223; sleep 2; despierta; }
    dice "$L: el celular está $($ADB shell dumpsys window | grep -q 'mDreamingLockscreen=true\|isKeyguardShowing=true\|mInputRestricted=true' && echo 'con la pantalla de bloqueo' || echo 'abierto')"
    $ADB emu gsm call 3005550101 > /dev/null; sleep 2; foto "$L-0-entra"; sleep 1; foto "$L-1-suena"
    # La hoja de la llamada puede tardar en salir: se pulsa «Rechazar» hasta que Android diga que ya no timbra
    for k in $(seq 1 20); do $ADB shell input tap 786 2226; sleep .4; $ADB shell dumpsys telephony.registry | grep -m1 mCallState | grep -q '=0' && break; sleep .8; foto "$L-1-suena-$k"; done
    for k in 1 2 3 4; do sleep .7; foto "$L-2-rechazada-$k"; done
    e=$($ADB shell dumpsys telephony.registry | grep -m1 mCallState | tr -d ' \r'); [ "$e" = mCallState=0 ] || $ADB emu gsm cancel 3005550101 > /dev/null
    sleep 14; despierta; foto "$L-3-a-los-18-s"; libre; foto "$L-4-inicio"; d=$(ventanas)
    v "$([ "$e" = mCallState=0 ] && echo 1)" "$L: con «Rechazar», la llamada quedó rechazada ($e)"
    v "$([ "$d" -le "$antes" ] && echo 1)" "$L: después no queda nada de Nexa pegado en la pantalla (ventanas antes $antes, después $d)"
  done
  # La llamada que se acaba antes de que Nexa alcance a preguntar: con el celular cargado, los avisos de Android llegan tarde
  for C in 0 14; do for D in 1 2 4 7; do
    [ $C = 0 ] || $ADB shell "for i in \$(seq 1 $C); do (timeout $((D+6)) sh -c 'while :; do :; done' &) ; done" > /dev/null 2>&1 &
    [ $C = 0 ] || sleep 2
    $ADB emu gsm call 3005550102 > /dev/null; sleep $D; $ADB emu gsm cancel 3005550102 > /dev/null; sleep 3; foto "corta-$C-$D-a"; sleep 16; foto "corta-$C-$D-b"; wait $! 2>/dev/null
    d=$(ventanas); v "$([ "$d" -le "$antes" ] && echo 1)" "llamada de $D s ($([ $C = 0 ] && echo 'celular libre' || echo 'celular cargado')): después no queda nada de Nexa en la pantalla (ventanas antes $antes, después $d)"; $ADB shell input keyevent 3; sleep 2
  done; done ;;
contesta)
  # Contestar con el botón apenas sale la hoja. En frío: Nexa y la voz del celular recién arrancadas, como la primera llamada del día
  poner "$Q" "$APK"; abrir_app; manos "$Q/$M"; $ADB shell input keyevent 3; sleep 45; $ADB logcat -G 8M; dice "abierto: $(abierto) · procesador: $(grep -m1 'model name' /proc/cpuinfo | cut -d: -f2)"
  ventanas() { $ADB shell dumpsys window windows | tr -d '\r' | grep -c "Window{.* $Q}"; }
  llama() { $ADB shell dumpsys telephony.registry 2>/dev/null | tr -d '\r' | grep -m1 -o 'mCallState=[0-9]'; }
  antes=$(ventanas); ahora() { date +%s%3N; }
  for k in 1 2 3 4 5 6 7 8; do
    case $k in 1) t='primera' ;; 2|4|6) t='seguida' ;; *) t='en frío'; $ADB shell am force-stop com.google.android.tts; $ADB shell "kill -9 \$(pidof $Q)"; sleep 30 ;; esac
    $ADB logcat -b all -c; P="$($ADB shell pidof $Q | tr -d '\r')"; n=300555030$k; a=$(ahora); $ADB emu gsm call $n > /dev/null
    for i in $(seq 1 60); do [ "$(ventanas)" -gt "$antes" ] && break; done; b=$(ahora); sleep .3
    for i in $(seq 1 60); do [ "$(llama)" = mCallState=1 ] || break; [ $(( $(ahora) - b )) -gt 20000 ] && break; $ADB shell input tap 294 2226; sleep .3; done; c=$(ahora); e="$(llama)"; foto "contesta-$k-tras"; sleep 9; foto "contesta-$k-a-los-9"
    D="$($ADB shell pidof $Q | tr -d '\r')"; dice "  $k ($t): la hoja a los $((b-a)) ms, contestada $((c-b)) ms después, $e, proceso $P → $D, ventanas $antes → $(ventanas)"
    v "$([ "$e" = mCallState=2 ] && [ $((c-b)) -lt 5000 ] && echo 1)" "llamada $k ($t): «Contestar» contesta"; v "$([ -n "$P" ] && [ "$P" = "$D" ] && echo 1)" "llamada $k ($t): Nexa sigue abierta"
    $ADB logcat -b events -d | tr -d '\r' | grep -E 'am_anr|am_kill|am_proc_died|am_crash|am_proc_start' | grep -a "lurveta\|tts" | cut -c1-330 | sed 's/^/    /' | tee -a "$R"
    $ADB logcat -b all -d > "$S/contesta-$k.log"; [ "$P" = "$D" ] || { $ADB shell dumpsys activity exit-info $Q | tr -d '\r' | head -30 | sed 's/^/    /' | tee -a "$R"; }
    $ADB emu gsm cancel $n > /dev/null; sleep 7
    # Android no vuelve a unir un servicio de accesibilidad que se le cayó dos veces: se enciende otra vez, para medir cada llamada
    [ -n "$($ADB shell pidof $Q | tr -d '\r')" ] || { dice "    (Nexa quedó apagada: se enciende otra vez la accesibilidad)"; sin_manos; sleep 2; manos "$Q/$M"; sleep 20; }
  done
  mkdir -p "$S/anr"; $ADB pull /data/anr "$S/" > /dev/null 2>&1; ls "$S/anr"
  for f in "$S"/anr/anr_*; do [ -f "$f" ] && grep -q "Cmd line: $Q" "$f" && { echo "== $(basename $f)"; grep -m3 -E 'Subject|Cmd line' "$f"; sed -n '/^"main"/,/^$/p' "$f" | head -70; grep -A14 -E '^"(nexa|Thread)[^"]*"' "$f" | head -150; }; done | cut -c1-200 ;;
oye|charla)
  A="$VZ"; n=0
  J="$(ls -d "$SDK"/platforms/android-3* | sort -V | tail -1)/android.jar"; B="$(ls -d "$SDK"/build-tools/3* | sort -V | tail -1)"; mkdir -p "$CU/j"
  javac -nowarn -source 8 -target 8 -cp "$J" -d "$CU/j" .github/nexa-release/Cuarto.java 2>&1 | grep -v warning; "$B/d8" --lib "$J" --min-api 30 --output "$CU/cuarto.jar" "$CU"/j/*.class && $ADB push "$CU/cuarto.jar" /data/local/tmp/ > /dev/null
  K=/data/local/tmp/cuarto; $ADB shell mkdir -p $K; $ADB shell "CLASSPATH=/data/local/tmp/cuarto.jar app_process / Cuarto $K" > "$S/cuarto-$APP.txt" 2>&1 & CUARTO=$!
  sleep 6; cat "$S/cuarto-$APP.txt"
  # Suena un archivo en el cuarto y espera a que termine
  suena() { ffmpeg -v error -y -i "$1" -ar 16000 -ac 1 -f s16le "$CU/s.pcm"; $ADB push "$CU/s.pcm" $K/s.parte > /dev/null; $ADB shell "rm -f $K/listo; mv $K/s.parte $K/suena.pcm; for q in \$(seq 1 900); do [ -f $K/listo ] && break; sleep 0.1; done"; }
  dile() { case "$1" in es_*) echo "$2" | "$PY" -m piper -m "$A/$1.onnx" -f "$A/t.wav" > /dev/null 2>&1 ;; *) espeak-ng -v "$1" -s 155 -w "$A/t.wav" "$2" ;; esac; suena "$A/t.wav"; }
  poner "$Q" "$APK"; abrir_app; manos "$Q/$M"; $ADB shell input keyevent 3; sleep 45
  dice "Android ve: $($ADB shell cat /proc/cpuinfo | grep -m1 flags | tr " " "\n" | grep -xE "avx2|fma|f16c|bmi2" | tr "\n" " ")"; dice "abierto: $(abierto) · procesador: $(grep -m1 'model name' /proc/cpuinfo | cut -d: -f2)"
  # Cada vez que despertó, según el registro corto que la propia app guarda (solo la hora; nada de lo que oye)
  desperto() { $ADB shell cat /data/data/$Q/shared_prefs/nexa_oido.xml 2>/dev/null | tr -d '\r' | sed 's/&#10;/\n/g' | grep -a 'oyó nexa' | grep -oE '[0-9]+:[0-9]+:[0-9]+'; }
  nuevos() { desperto | sort > "$CU/b"; comm -13 "$CU/a" "$CU/b" | wc -l; }
  marca() { desperto | sort > "$CU/a"; }
  lista_ya() { for i in $(seq 1 25); do [ "$(abierto)" -ge 1 ] && break; sleep 1; done; }
  # Sonido de una casa sin llamarla: charla (con palabras parecidas a propósito) y una música hecha con números, fuerte
  ffmpeg -v error -y -f lavfi -i "sine=f=262:d=60" -f lavfi -i "sine=f=330:d=60" -f lavfi -i "sine=f=392:d=60" -filter_complex "[0][1][2]amix=3,tremolo=f=4:d=0.8,volume=1.2" "$A/musica.wav"
  if [ $CASO = charla ]; then
  charla() { dile $1 "$2"; sleep .6; n=$((${n:-0}+1)); echo "## $(date +%s%3N) $1 «$2»"; [ "$(nuevos)" -gt 0 ] && { dice "  despertó con $1 «$2»"; marca; fallas=$((${fallas:-0}+1)); }; return 0; }
  n=0; marca; for t in "ayer fuimos al mercado y compramos frutas" "el partido de esta noche va a estar muy bueno" "la conexión del anexo quedó lista" "mañana tengo que madrugar para el trabajo" "dicen que va a llover toda la semana" "en las noticias hablaron del tráfico de la ciudad" "el examen es la próxima semana" "le mandé el anexo por correo" "se me cayó la conexión" "me sacaron un examen de sangre" "la mesa nueva quedó en la cocina"; do for w in es_MX-claude-high es_AR-daniela-high es_MX-ald-medium es_ES-davefx-medium es-419+m7; do charla $w "$t"; done; done
  # Las que empiezan igual que su nombre, varias veces: lo que oye cambia según el instante en que cae cada trozo
  for i in 1 2 3; do for t in "el examen es la próxima semana" "me sacaron un examen de sangre" "el anexo" "un examen"; do for w in es_MX-claude-high es_AR-daniela-high es_MX-ald-medium es_ES-davefx-medium; do sleep .$((i * 3)); charla $w "$t"; done; done; done
  v "$([ "${fallas:-0}" = 0 ] && echo 1)" "$n frases de charla: se despertó sola ${fallas:-0} veces"
  lista_ya; marca; suena "$A/musica.wav"; sleep 3; n=$(nuevos); v "$([ "$n" = 0 ] && echo 1)" "un minuto de música fuerte: se despertó sola $n veces"
  else
  # Dos vueltas: la misma voz puede caer distinto en los trozos que oye el detector
  lista_ya; bien=0; tot=0; : > "$S/esperas.txt"
  for vuelta in 1 2; do for t in "nexa" "oye nexa" "hola nexa" "nexa, abre youtube" "hey nexa" "oye, nexa, qué hora es"; do for w in es_MX-claude-high es_AR-daniela-high es_MX-ald-medium es_ES-davefx-medium; do
    tot=$((tot+1)); marca; dile $w "$t"; echo "## $(date +%s%3N) $w «$t»"; ok=0; t0=$(date +%s%3N)
    for i in $(seq 1 16); do [ "$(nuevos)" -gt 0 ] && { ok=1; break; }; sleep .1; done; ms=$(( $(date +%s%3N) - t0 ))
    [ $ok = 1 ] && { bien=$((bien+1)); [ $bien -le 2 ] && { sleep .5; foto "despierta-$bien"; }; }
    echo "$w «$t»: $([ $ok = 1 ] && echo "despertó, menos de $ms ms después de terminar" || echo no)" | tee -a "$S/esperas.txt"; sleep 14; $ADB shell input keyevent 3; sleep 2; lista_ya; sleep 2.$((vuelta * 3))
  done; done; done
  cat "$S/esperas.txt" >> "$R"; v "$([ $bien -ge $((tot * 7 / 10)) ] && echo 1)" "la llaman $tot veces, con cuatro voces: despierta $bien"
  fi ;;
esac
kill $VIGIA $CUARTO 2>/dev/null
recs > "$S/aperturas-$CASO-$APP.txt"; $ADB logcat -d -b crash > "$S/caidas-$CASO-$APP.txt" 2>/dev/null; rm -f "$S/rec.txt"
# El registro corto de la escucha que la propia app guarda (sin nada de lo que oye), para entender una falla
$ADB shell "ls /data/data/$Q/files /data/data/$Q/shared_prefs" > "$S/archivos-$CASO-$APP.txt" 2>/dev/null; for f in $(grep -i 'diario\|oido' "$S/archivos-$CASO-$APP.txt" | tr -d '\r'); do $ADB shell "cat /data/data/$Q/files/$f /data/data/$Q/shared_prefs/$f 2>/dev/null" > "$S/registro-$CASO-$APP-$f.txt"; done
v "$(grep -q "$Q" "$S/caidas-$CASO-$APP.txt" && echo 0 || echo 1)" "sin caídas"
dice "  procesador: $(grep -m1 'model name' /proc/cpuinfo | cut -d: -f2) · caídas del propio sistema: $(grep -c 'FATAL EXCEPTION IN SYSTEM PROCESS' "$S/caidas-$CASO-$APP.txt") · programas que se cayeron: $(grep -oE '(Cmdline|Process): [^, ]+' "$S/caidas-$CASO-$APP.txt" | sed 's/.*: //' | sort | uniq -c | tr -s ' ' | tr '\n' ',') · dentro de las bibliotecas de Nexa: $(grep -cE '#[0-9]+ pc .*(libtensorflowlite|liboido_texto|libmlkit|libmediapipe|lurveta)' "$S/caidas-$CASO-$APP.txt")"
$ADB emu kill > /dev/null 2>&1; exit 0
