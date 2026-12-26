# Tramo 82 (pruebas independientes, fila 4): cuando Nexa dice «Abrí…», eso está de verdad en la pantalla. Lo dice Android
# (qué app quedó delante y, en una página, qué dirección muestra el navegador), no el registro de Nexa.
preparar
P='paso:|fin ok|panel: dice|abrir:|lurveta:'
$ADB shell 'echo "chrome --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line; am set-debug-app --persistent com.android.chrome' || true
gancho "--es oido_prueba 1" 1
delante82() { $ADB shell dumpsys activity activities | grep -m1 -oE '(topResumedActivity|ResumedActivity).*' | grep -oE '[a-zA-Z0-9_.]+/[a-zA-Z0-9_.$]+' | head -1 | cut -d/ -f1; }
direccion82() { $ADB shell uiautomator dump /sdcard/u.xml > /dev/null 2>&1; $ADB shell cat /sdcard/u.xml | grep -oE 'text="[^"]*"[^>]*resource-id="com.android.chrome:id/url_bar"' | head -1 | cut -d'"' -f2; }
# abre82 id 'frase' ['lo que se contesta después']
abre82() {
  $ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true; echo "@@ $1 «$2»"; echo "antes: $(delante82)"
  decir "nexa $2" 1; espera_n 'fin ok' 1 35
  [ -n "$3" ] && { gancho "--es oido '$3'" 1; espera_n 'fin ok' 2 35; }
  sleep 3; $ADB logcat -d -s ManosNexa | grep -E "$P" | sed -E 's/^.*ManosNexa: /  /' | cut -c1-240 | head -14
  echo "delante: $(delante82)"; case "$1" in p*) echo "dirección: $(direccion82)";; esac; foto "e82-$1"; gancho "--es oido 'gracias'" 2; echo "@@ fin $1"
}
echo "=== ABRIR DE VERDAD ==="
echo "instaladas: $($ADB shell pm list packages | tr -d '\r' | grep -cE 'settings$|deskclock|chrome|calendar|contacts$|youtube|maps$|camera2')"
abre82 a01 'abra los ajustes'
abre82 a02 'ábrame el calendario'
abre82 a03 'abra youtube'
abre82 a04 'abre los contactos'
abre82 a05 'ábreme el reloj'
abre82 a06 'abra la cámara'
abre82 n01 'abre netflix'
abre82 n02 'ábrame la app del banco'
abre82 p01 'busca juegos de carros en lurveta' 'ábreme la segunda'
$ADB shell "svc wifi disable; svc data disable" > /dev/null 2>&1; sleep 4; $ADB shell am force-stop com.android.chrome
echo "sin internet: wifi=$($ADB shell settings get global wifi_on | tr -d '\r')"
abre82 p02 'abre lurveta.com'
$ADB shell "svc wifi enable; svc data enable" > /dev/null 2>&1; sleep 8
# la app está pero Android no la deja abrir
$ADB shell pm disable-user --user 0 com.google.android.youtube > /dev/null 2>&1; abre82 n03 'abra youtube'; $ADB shell pm enable com.google.android.youtube > /dev/null 2>&1
echo "=== fin del tramo 82 ==="
