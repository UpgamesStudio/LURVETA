# Tramo 161 (pruebas independientes): el APK exacto de Jhonatan. Encima del que ya tiene, sin perder datos ni permisos; cada pantalla; y la cámara con la mano, con el dedo.
# Se compara con el APK de antes. Sin ganchos, sin cuentas y sin escribirle a nadie.
Q=com.lurveta.nexa; NUEVO="$S/Nexa-prueba.apk"; ANT="$RUNNER_TEMP/anterior.apk"; CM=$Q/com.lurveta.os.CamaraManoActivity
sh_() { timeout 25 $ADB shell "$@" 2>/dev/null | tr -d '\r'; }
delante() { sh_ dumpsys window | grep -m1 mCurrentFocus | grep -oE '[A-Za-z0-9_.]+/[A-Za-z0-9_.]+' | head -1; }
textos() { sh_ uiautomator dump /sdcard/u.xml > /dev/null; sh_ cat /sdcard/u.xml | grep -oE '(text|content-desc)="[^"]{2,70}"' | cut -d'"' -f2 | awk '!v[$0]++' | head -14 | tr '\n' '|'; }
donde() { sh_ cat /sdcard/u.xml | tr '>' '\n' | grep -E "(text|content-desc)=\"$1\"" | head -1 | grep -oE '\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]' | tr '][,' '   ' | awk '{print int(($1+$3)/2), int(($2+$4)/2)}'; }
caidas() { $ADB logcat -b crash -d 2>/dev/null | grep -c "Process: $Q"; }
foto_() { $ADB exec-out screencap -p > "$S/e161-$1.png"; }
abre() { echo "@ $1: $(sh_ am start -W -n $Q/com.lurveta.nexa.MainActivity | grep -E 'Status|TotalTime' | tr '\n' ' ')"; }
raiz() { $ADB root > /dev/null 2>&1; sleep 5; timeout 60 $ADB wait-for-device; }
permisos() { sh_ dumpsys package $Q | grep -E 'android.permission.[A-Z_]+: granted=true' | grep -oE 'permission\.[A-Z_]+' | sort -u | md5sum | cut -c1-10; sh_ dumpsys package $Q | grep -cE 'android.permission.[A-Z_]+: granted=true'; }
guarda() { sh_ "cd /data/data/$Q; ls shared_prefs databases files 2>/dev/null | sort | tr '\n' ' '; echo; cat shared_prefs/*.xml 2>/dev/null | md5sum"; }
# mano CUAL: abre la cámara con la mano, toca «Empezar» y dice si el detector arrancó, si mira cuadros y si una ventana se mueve con el dedo
mano() {
  sh_ am force-stop $Q; sh_ pm grant $Q android.permission.CAMERA; $ADB logcat -c > /dev/null 2>&1; sh_ am start -n $CM | grep -iE 'error|exception' | head -1; sleep 7; echo "@ $1, cámara con la mano: $(textos)"; foto_ "$1-1-entrada"
  local c i si=0; c="$(donde Empezar)"; echo "@ $1: Empezar en «$c»"; [ -n "$c" ] && $ADB shell input tap $c
  for i in $(seq 1 45); do $ADB logcat -d -s LurvetaOS 2>/dev/null | grep -qE 'mano: (lista|no funciona|no arrancó)|ra: apagada' && { si=1; break; }; sleep 1; done; sleep 12
  $ADB logcat -d -s LurvetaOS 2>/dev/null | grep -E 'mano:|ra: ' | cut -c20-260 | awk '{k=$0; sub(/[0-9.,]+ miradas.*/,"miradas",k); if (v[k]++<2) print}' | head -16 | sed "s/^/@ $1:   /"
  echo "@ $1: cámara encendida: $(sh_ dumpsys media.camera | grep -cE "Client Package Name: $Q|$Q.*ACTIVE"), se ve: $(textos)"; foto_ "$1-2-cuarto"
  set -- "$1" $(sh_ wm size | grep -oE '[0-9]+x[0-9]+' | tail -1 | tr 'x' ' '); local w=$2 h=$3
  $ADB logcat -c > /dev/null 2>&1; $ADB shell input swipe $((w*30/100)) $((h*20/100)) $((w*50/100)) $((h*70/100)) 1500; sleep 2; echo "@ $1, con el dedo: $($ADB logcat -d -s LurvetaOS 2>/dev/null | grep -oE 'mano: (agarra|suelta|toca|abre).*' | cut -c1-80 | tr '\n' '|')"; foto_ "$1-3-movida"
  $ADB logcat -c > /dev/null 2>&1; $ADB shell input swipe $((w*50/100)) $((h*70/100)) $((w*30/100)) $((h*20/100)) 1500; sleep 2; echo "@ $1, de vuelta: $($ADB logcat -d -s LurvetaOS 2>/dev/null | grep -oE 'mano: (agarra|suelta|toca|abre).*' | cut -c1-80 | tr '\n' '|')"
  sleep 25; echo "@ $1, medio minuto después: proceso «$(sh_ pidof $Q:camara)», caídas $(caidas), $($ADB logcat -d -s LurvetaOS 2>/dev/null | grep -oE 'ra: [0-9.,]+ miradas.*|mano: (no|sigue).*' | tail -1 | cut -c1-160)"; $ADB shell input keyevent 3; sleep 3; echo "@ $1, al ir al inicio: $($ADB logcat -d -s LurvetaOS 2>/dev/null | grep -oE 'ra: cerrada al salir' | tail -1), cámara encendida: $(sh_ dumpsys media.camera | grep -cE "Client Package Name: $Q|$Q.*ACTIVE")"; }
$ADB logcat -G 8M > /dev/null 2>&1; raiz
echo "@ Android $(sh_ getprop ro.build.version.release), $(sh_ getprop ro.product.cpu.abilist)"
echo "@ la de antes, instala: $(timeout 180 $ADB install "$ANT" 2>&1 | tail -n 1 | tr -d '\r')"; abre 'la de antes'; sleep 12
for q in RECORD_AUDIO CAMERA POST_NOTIFICATIONS READ_CONTACTS CALL_PHONE SEND_SMS READ_CALENDAR; do sh_ pm grant $Q android.permission.$q > /dev/null; done
sh_ settings put secure enabled_accessibility_services $Q/com.lurveta.nexa.ManosNexa; sh_ settings put secure accessibility_enabled 1; sleep 20
echo "@ la de antes, manos: $(sh_ dumpsys accessibility | grep -c 'Service\[label=Nexa') enlazado"; mano antes
sh_ "echo marca-161 > /data/data/$Q/files/marca161; chown \$(stat -c %u:%g /data/data/$Q) /data/data/$Q/files/marca161"; sh_ am force-stop $Q; sleep 3; echo "@ guardado antes: $(guarda | tr '\n' ' ') permisos $(permisos | tr '\n' ' ')"
$ADB logcat -b crash -c > /dev/null 2>&1; echo "@ encima: $(timeout 180 $ADB install -r "$NUEVO" 2>&1 | tail -n 1 | tr -d '\r') $(sh_ dumpsys package $Q | grep -m2 -E 'versionName|versionCode' | tr -s ' \n' ' ')"
echo "@ guardado después: $(guarda | tr '\n' ' ') permisos $(permisos | tr '\n' ' ') marca: $(sh_ cat /data/data/$Q/files/marca161)"
abre 'actualizada'; sleep 20; echo "@ actualizada: manos $(sh_ dumpsys accessibility | grep -c 'Service\[label=Nexa') enlazado, proceso «$(sh_ pidof $Q)», caídas $(caidas), se ve: $(textos)"; foto_ actualizada
mano nueva
# Cada pantalla que trae el manifiesto, una por una
T="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)"; sh_ pm enable $Q/com.lurveta.os.Casa > /dev/null
for a in $("$T/aapt2" dump xmltree "$NUEVO" --file AndroidManifest.xml | grep -A14 'E: activity ' | grep -oE 'name\([^)]*\)="com\.lurveta[^"]*"' | cut -d'"' -f2 | sort -u); do
  $ADB logcat -b crash -c > /dev/null 2>&1; E="$(sh_ am start -n $Q/$a 2>&1 | grep -iE 'error|exception' | head -1 | cut -c1-120)"; sleep 6; echo "@ pantalla ${a##*.}: caídas $(caidas), delante $(delante) $E · $(textos | cut -c1-170)"; foto_ "p-${a##*.}"; $ADB shell input keyevent 4; sleep 2; $ADB shell input keyevent 3; sleep 1; done
sh_ pm disable $Q/com.lurveta.os.Casa > /dev/null; echo "@ al final: proceso «$(sh_ pidof $Q)»"
timeout 50 $ADB logcat -b all -d 2>/dev/null | grep -aE "ClassNotFound|NoSuchMethod|NoSuchField|NoClassDefFound|VerifyError|IncompatibleClassChange|UnsatisfiedLink|ExceptionInInitializer|flogger|FATAL EXCEPTION" | cut -c1-230 | awk '!v[$0]++' | head -24 | sed 's/^/@ clases: /'
echo '@ fin 161'
