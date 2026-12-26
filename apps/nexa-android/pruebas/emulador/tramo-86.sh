# Tramo 86 (pruebas independientes, fila 28): las mismas rutinas en DOS Android de verdad a la vez, uno al lado del otro. El tramo 27
# hace el otro celular en el servidor de prueba; aquí los dos son la app, y el servidor solo les pasa lo cerrado.
P='panel: dice|panel: página|pase: |automáticas:|programada:|prueba: pase|paso: brillo|fin ok'
free -m | head -2; nproc
ADB0="$ADB"; UNO="$ADB0 -s emulator-5554"; DOS="$ADB0 -s emulator-5556"; ADB="$UNO"
preparar
echo no | "$SDK/cmdline-tools/latest/bin/avdmanager" create avd --force -n segundo --abi google_apis/x86_64 --package "$IMG" --device pixel_6 > /dev/null 2>&1
nohup "$SDK/emulator/emulator" -port 5556 -avd segundo -no-window -gpu swiftshader_indirect -noaudio -no-boot-anim -no-snapshot -no-metrics -camera-back none -cores 2 -accel on > "$RUNNER_TEMP/segundo.log" 2>&1 &
ADB="$DOS"; timeout 180 $DOS wait-for-device || true
for i in $(seq 1 90); do [ "$(timeout 10 $DOS shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && break; sleep 5; done
echo "=== DOS CELULARES DE VERDAD ==="; $ADB0 devices; free -m | sed -n 2p
if [ "$(timeout 10 $DOS shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" != "1" ]; then echo "EL SEGUNDO ANDROID NO ARRANCÓ"; tail -30 "$RUNNER_TEMP/segundo.log"; fi
$DOS shell input keyevent 82; $DOS shell settings put global hide_error_dialogs 1
$DOS install -r "$S/$CUAL"; $DOS root > /dev/null 2>&1; sleep 6; timeout 60 $DOS wait-for-device; encender_manos
for p in POST_NOTIFICATIONS READ_CONTACTS RECORD_AUDIO CALL_PHONE READ_PHONE_STATE; do $DOS shell pm grant $QUIEN android.permission.$p > /dev/null 2>&1 || true; done
$DOS shell "$B --es api http://10.0.2.2:8787 --es token prueba --es usuario prueba"; sleep 5
uno() { ADB="$UNO"; }; dos() { ADB="$DOS"; }
for c in uno dos; do $c; gancho "--es pase_borrar 1" 1; gancho "--es auto_borrar 1" 1; gancho "--es oido_prueba 1" 1; gancho "--es captura_prueba si" 1; $ADB shell "input keyevent 3; settings put global auto_time 0; settings put system screen_brightness_mode 0; settings put system screen_brightness 200" ; $ADB logcat -c || true; done
sleep 3

# 1. El primero las tiene y las pasa; el segundo las trae con el número que se lee en el primero
uno; decir 'nexa cuando llegue a la casa prende el wifi' 1; espera_n '¿La guardo' 1 30; gancho "--es oido 'sí'" 1; espera_n 'Listo, la guardé' 1 25; gancho "--es oido 'gracias'" 3
decir 'nexa todos los dias a las 6 de la tarde baja el brillo' 1; espera_n '¿La guardo' 2 30; gancho "--es oido 'sí'" 1; espera_n 'Listo, la guardé' 2 25; gancho "--es oido 'gracias'" 3
decir 'nexa pasa mis rutinas a mi otro celular' 1; espera_n 'pase: espero al otro celular' 1 30; gancho "--es oido 'listo'" 2
dos; decir 'nexa trae mis rutinas' 1; espera_n '¿Qué número te muestra' 1 45
uno; espera_n 'Este es el número' 1 30; sleep 2; foto e86-01-numero-en-el-primero
N="$($UNO logcat -d -s ManosNexa | grep -m1 -oE 'Este es el número: .*\. Dilo en tu otro' | sed -E 's/Este es el número: (.*)\. Dilo en tu otro/\1/')"; echo "el primero muestra: $N"
dos; foto e86-02-pregunta-el-segundo; echo "el segundo antes del número:"; gancho "--es pase_estado 1" 1
gancho "--es oido '$N'" 1; espera_n 'pase: el número coincide' 1 25
uno; gancho "--es oido 'pasarlas'" 1; espera_n 'pase: la clave va para el otro' 1 25; espera_n 'panel: dice «Listo, tus rutinas ya están' 1 70; sleep 2; foto e86-03-listo-en-el-primero; gancho "--es oido 'listo'" 2; gancho "--es pase_estado 1" 1
dos; espera_n 'panel: dice «Listo. Tienes 2 rutinas' 1 60; sleep 2; foto e86-04-llegaron-al-segundo; gancho "--es oido 'listo'" 2; gancho "--es pase_estado 1" 1
uno; marca 'PASARON: EL PRIMERO' "$P" 60; dos; marca 'PASARON: EL SEGUNDO' "$P" 60

# 2. A su hora, de verdad: suena en el primero y en el segundo no
reloj() { $UNO shell "date $1" > /dev/null; $DOS shell "date $1" > /dev/null; for c in uno dos; do $c; $ADB shell "input keyevent 224; input keyevent 82; settings put system screen_brightness 200" ; $ADB logcat -c || true; done; }
brillos() { echo "brillo del primero: $($UNO shell settings get system screen_brightness | tr -d '\r') · del segundo: $($DOS shell settings get system screen_brightness | tr -d '\r')"; }
reloj 122717592026.20; brillos; uno; espera_n 'programada: la hago ahora' 1 110; sleep 15; brillos
uno; marca 'A LAS 6: EL PRIMERO' "$P" 40; dos; marca 'A LAS 6: EL SEGUNDO' "$P" 40

# 3. «Que suenen en mi otro celular»: al otro día suena en el segundo y en el primero no
uno; decir 'nexa que las rutinas suenen en mi otro celular' 1; espera_n 'ahora suenan en' 1 30; sleep 2; foto e86-05-suenan-alla; gancho "--es oido 'listo'" 2; gancho "--es pase_estado 1" 1
dos; decir 'nexa en que celulares estan mis rutinas' 1; espera_n 'panel: página' 1 30; sleep 2; foto e86-06-lista-en-el-segundo; gancho "--es oido 'listo'" 2; gancho "--es pase_estado 1" 1
uno; marca 'CAMBIO: EL PRIMERO' "$P" 40; dos; marca 'CAMBIO: EL SEGUNDO' "$P" 40
reloj 122817592026.20; brillos; dos; espera_n 'programada: la hago ahora' 1 110; sleep 15; brillos
uno; marca 'OTRO DIA: EL PRIMERO' "$P" 40; dos; marca 'OTRO DIA: EL SEGUNDO' "$P" 40

# 4. Lo que se borra en uno se va del otro, y dejar de compartir lo quita del servidor
dos; decir 'nexa borra la rutina de la casa' 1; espera_n '¿' 1 25; gancho "--es oido 'sí'" 4; gancho "--es oido 'gracias'" 3; gancho "--es pase_estado 1" 1
uno; decir 'nexa en que celulares estan mis rutinas' 1; espera_n 'panel: página' 1 30; sleep 2; gancho "--es oido 'listo'" 2; gancho "--es pase_estado 1" 1
decir 'nexa deja de pasar mis rutinas' 1; espera_n 'pase: soltado' 1 25; gancho "--es oido 'gracias'" 2; gancho "--es pase_estado 1" 1
dos; decir 'nexa en que celulares estan mis rutinas' 1; sleep 12; foto e86-07-segundo-despues-de-soltar; gancho "--es oido 'gracias'" 2; gancho "--es pase_estado 1" 1
uno; marca 'SOLTAR: EL PRIMERO' "$P" 50; dos; marca 'SOLTAR: EL SEGUNDO' "$P" 50
for c in uno dos; do $c; echo "caídas en $c: $($ADB logcat -b crash -d | grep -c 'com.lurveta.nexa')"; done
echo "lo que el servidor alcanzó a leer: $(grep -c 'se lee algo: sí' "$S/servidor-prueba${SUFIJO}.txt") de $(grep -c 'PUT /nexus/rutinas' "$S/servidor-prueba${SUFIJO}.txt")"
echo "=== fin del tramo 86 ==="; $DOS emu kill > /dev/null 2>&1 || true; ADB="$UNO"
