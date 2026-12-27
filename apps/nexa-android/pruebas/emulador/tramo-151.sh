# Tramo 151 (pruebas independientes): el APK público que se reparte, recién instalado, con la red puesta y sin entrar con ninguna cuenta: ¿sigue abierta dos minutos?
# Si se va, queda el motivo. Se compara con el APK probado antes y con otra app del mismo Android. No se escribe ninguna cuenta.
Q=com.lurveta.nexa.app; PUB="$S/Nexa-prueba.apk"; ANT="$RUNNER_TEMP/probada.apk"
sh_() { timeout 25 $ADB shell "$@" 2>/dev/null | tr -d '\r'; }
delante() { sh_ dumpsys window | grep -m1 mCurrentFocus | grep -c "$1/"; }
textos() { sh_ uiautomator dump /sdcard/u.xml > /dev/null; sh_ cat /sdcard/u.xml | grep -oE '(text|content-desc)="[^"]{2,60}"' | cut -d'"' -f2 | awk '!v[$0]++' | head -9 | tr '\n' '|'; }
# vigila PAQUETE QUÉ SEGUNDOS: mira cada 5 segundos si el proceso de antes sigue siendo el mismo
vigila() {
  local q="$1" que="$2" fin=$(( $(date +%s) + $3 )) ini p0 p; ini=$(date +%s); p0="$(sh_ pidof $q | cut -d' ' -f1)"
  while [ "$(date +%s)" -lt "$fin" ]; do sleep 5; p="$(sh_ pidof $q | cut -d' ' -f1)"
    if [ "$p" != "$p0" ] || [ -z "$p" ]; then echo "@ $que: SE FUE a los $(( $(date +%s) - ini )) s (proceso $p0, ahora «$p»), libre $(sh_ grep MemAvailable /proc/meminfo | tr -s ' ')"; motivo "$q" "$p0"; return 1; fi; done
  echo "@ $que: sigue a los $3 s, delante=$(delante $q), libre $(sh_ grep MemAvailable /proc/meminfo | tr -s ' '), usa $(sh_ dumpsys meminfo $q | grep -m1 -E 'TOTAL( PSS)?:?' | tr -s ' ' | cut -c1-40)"; }
motivo() {
  timeout 40 $ADB logcat -b all -d > "$RUNNER_TEMP/r.txt" 2>/dev/null
  sh_ dumpsys activity exit-info $1 | grep -E 'reason=|subreason|description|status=|importance|pss=' | head -8 | sed 's/^ */@   salida: /'
  grep -aE "$1|\b$2\b" "$RUNNER_TEMP/r.txt" | grep -aiE "am_kill|am_proc_died|am_crash|am_anr|died|Killing|kill|lmk|Force|signal|tombstone|FATAL|freeze" | cut -c1-240 | tail -12 | sed 's/^/@   registro: /'
  grep -aiE "am_kill|killinfo|lowmemorykiller.*kill|webview.*(chang|updat|install)|PackageManager.*(replac|install|updat)|package .*(replaced|changed)" "$RUNNER_TEMP/r.txt" | cut -c1-200 | tail -12 | sed 's/^/@   alrededor: /'; }
abre() { echo "@ $1: $(sh_ am start -W -n $Q/com.lurveta.nexa.MainActivity | grep -E 'Status|TotalTime' | tr '\n' ' ')"; }
nueva() { $ADB uninstall $Q > /dev/null 2>&1; sleep 2; echo "@ $2, instala: $(timeout 180 $ADB install "$1" 2>&1 | tail -n 1 | tr -d '\r')"; $ADB logcat -b all -c > /dev/null 2>&1; }
$ADB logcat -G 8M > /dev/null 2>&1
echo "@ Android $(sh_ getprop ro.build.version.release), memoria $(sh_ grep MemTotal /proc/meminfo | tr -s ' '), página $(sh_ dumpsys webviewupdate | grep -m1 -i 'current webview package' | cut -c1-110)"
# Otra app corriente, para saber si es la máquina
O=com.google.android.contacts; sh_ monkey -p $O -c android.intent.category.LAUNCHER 1 > /dev/null; sleep 6; $ADB logcat -b all -c > /dev/null 2>&1; vigila $O 'otra app (contactos)' 120; $ADB shell input keyevent 3
for v in 1 2; do nueva "$PUB" "candidata $v"; abre "candidata $v"; sleep 8; vigila $Q "candidata $v" 120; echo "@ candidata $v, en pantalla: $(textos)"; done
# Encima de la 0.7.0 publicada, sin perder lo guardado: una marca en su carpeta y lo que la app ya había escrito
nueva "$ANT" 'la publicada'; abre 'la publicada'; sleep 12; $ADB root > /dev/null 2>&1; sleep 5; timeout 60 $ADB wait-for-device
sh_ "echo marca-151 > /data/data/$Q/files/marca151; chown \$(stat -c %u:%g /data/data/$Q) /data/data/$Q/files/marca151"
guarda() { sh_ "cd /data/data/$Q; ls shared_prefs databases files 2>/dev/null | sort | tr '\n' ' '; echo; cat shared_prefs/*.xml 2>/dev/null | md5sum"; }
sh_ am force-stop $Q; sleep 3; echo "@ guardado antes: $(guarda | tr '\n' ' ')"
echo "@ encima: $(timeout 180 $ADB install -r "$PUB" 2>&1 | tail -n 1 | tr -d '\r') $(sh_ dumpsys package $Q | grep -m2 -E 'versionName|versionCode' | tr -s ' \n' ' ')"
echo "@ guardado después: $(guarda | tr '\n' ' ') marca: $(sh_ cat /data/data/$Q/files/marca151)"
abre 'actualizada'; sleep 8; vigila $Q 'actualizada' 60; echo "@ actualizada, en pantalla: $(textos)"
# Con las manos encendidas y los permisos dados: el servicio arranca entero (ahí cargan el oído propio y el lector)
$ADB logcat -b all -c > /dev/null 2>&1; for q in RECORD_AUDIO CAMERA POST_NOTIFICATIONS READ_CONTACTS; do sh_ pm grant $Q android.permission.$q; done
sh_ settings put secure enabled_accessibility_services $Q/com.lurveta.nexa.ManosNexa; sh_ settings put secure accessibility_enabled 1; sleep 25
echo "@ manos: $(sh_ dumpsys accessibility | grep -c 'Service\[label=Nexa') enlazado"; vigila $Q 'con las manos' 60; $ADB exec-out screencap -p > "$S/e151-manos.png"
# Tocar «Entrar» con los campos vacíos, volver atrás, abrirla otra vez, dejarla detrás y volver a ella
nueva "$PUB" 'tocar'; abre 'tocar'; sleep 15; textos > /dev/null
C="$(sh_ cat /sdcard/u.xml | tr '>' '\n' | grep -E '(text|content-desc)="Entrar"' | head -1 | grep -oE '\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]' | tr '][,' '   ' | awk '{print int(($1+$3)/2), int(($2+$4)/2)}')"; echo "@ tocar: Entrar en «$C»"
[ -n "$C" ] && $ADB shell input tap $C; sleep 4; echo "@ tocar, en pantalla: $(textos)"; vigila $Q 'tras tocar Entrar' 30
$ADB shell input keyevent 4; sleep 4; echo "@ tras atrás: delante=$(delante $Q)"; abre 'vuelve a abrir'; sleep 5; $ADB shell input keyevent 3; vigila $Q 'detrás' 90; abre 'vuelve de atrás'; sleep 6; vigila $Q 'de nuevo delante' 30; echo "@ al final, en pantalla: $(textos)"
# Cada pantalla propia de la app, abierta por separado: ninguna la puede cerrar
$ADB logcat -b crash -c > /dev/null 2>&1
for a in MainActivity ApoyoActivity CamaraNexa CreacionActivity; do sh_ am start -n $Q/com.lurveta.nexa.$a | grep -iE "error|exception" | head -1 | cut -c1-150; sleep 6; echo "@ pantalla $a: proceso «$(sh_ pidof $Q)», delante $(sh_ dumpsys window | grep -m1 mCurrentFocus | grep -oE '[A-Za-z]+' | tail -2 | tr '\n' ' '), caídas $($ADB logcat -b crash -d 2>/dev/null | grep -c "Process: $Q"), se ve: $(textos | cut -c1-160)"; $ADB exec-out screencap -p > "$S/e151-$a.png"; $ADB shell input keyevent 4; sleep 2; done
echo "@ caídas: $($ADB logcat -b crash -d 2>/dev/null | grep -A3 'FATAL EXCEPTION' | grep -c "$Q")"

timeout 50 $ADB logcat -b all -d 2>/dev/null | grep -aE "ClassNotFound|NoSuchMethod|NoSuchField|NoClassDefFound|VerifyError|IncompatibleClassChange|UnsatisfiedLink|ExceptionInInitializer|flogger|MlKit|mlkit|tflite|TfLite" | grep -a "$(sh_ pidof $Q | cut -d' ' -f1)\|$Q\|lurveta" | cut -c1-230 | awk '!v[$0]++' | head -20 | sed 's/^/@ clases: /'
