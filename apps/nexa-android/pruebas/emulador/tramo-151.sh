# Tramo 151 (pruebas independientes): el APK público que se reparte, tal cual, en un Android limpio y con la red puesta, sin entrar con ninguna cuenta. Se instala, abre y no se cierra. No se toca nada más.
Q=com.lurveta.nexa.app; F="$S/Nexa-prueba.apk"
echo "@ sola: $($ADB install "$F" 2>&1 | tail -n 1 | tr -d '\r')"; echo "@ versión: $($ADB shell dumpsys package $Q | grep -m2 -E 'versionName|versionCode' | tr -s ' \r\n' ' ')"
mira() {
  $ADB logcat -c || true; $ADB shell am start -W -n $Q/com.lurveta.nexa.MainActivity 2>&1 | grep -E 'Status|LaunchState|TotalTime' | tr '\r\n' '  ' | sed "s/^/@ $1 /"; echo; a=0
  for t in 8 20 45; do sleep $((t-a)); a=$t; $ADB exec-out screencap -p > "$S/e151-$1-$t.png"
    $ADB shell uiautomator dump /sdcard/u.xml > /dev/null 2>&1; echo "@ $1 a los $t s: proceso=$([ -n "$($ADB shell pidof $Q | tr -d '\r')" ] && echo si || echo no) delante=$($ADB shell dumpsys window | grep -m1 mCurrentFocus | grep -c "$Q/") cierres=$($ADB logcat -d -b crash | grep -A3 'FATAL EXCEPTION' | grep -c "$Q") textos: $($ADB shell cat /sdcard/u.xml | grep -oE '(text|content-desc)="[^"]{2,60}"' | cut -d'"' -f2 | awk '!v[$0]++' | head -9 | tr '\n' '|')"; done; }
mira primera
echo "@ quitar: $($ADB uninstall $Q | tr -d '\r')"; echo "@ la probada: $($ADB install "$RUNNER_TEMP/probada.apk" 2>&1 | tail -n 1 | tr -d '\r')"; $ADB shell am start -W -n $Q/com.lurveta.nexa.MainActivity > /dev/null 2>&1; sleep 20
echo "@ la publicada encima: $($ADB install -r "$F" 2>&1 | tail -n 1 | tr -d '\r')"; $ADB shell input keyevent 3; mira segunda
