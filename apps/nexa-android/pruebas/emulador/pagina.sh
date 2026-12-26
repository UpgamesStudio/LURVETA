# Ayudas para los tramos que miran la página de la app (la carga cada tramo). Son las mismas del tramo 40.
# La página habla con Lurveta de verdad y la sesión es de mentira: sin nombres de internet no la alcanza; el servidor de la prueba, que va por número, sí
sin_internet() { $ADB shell settings put global private_dns_mode hostname; $ADB shell settings put global private_dns_specifier sin-nombres.invalid; sleep 3; }
webfoto() { gancho "--es web_foto $1" 4; $ADB pull "/sdcard/Android/data/$QUIEN/files/$1.png" "$S/$1.png" > /dev/null 2>&1 || echo "sin foto de la página: $1"; }
en_la_app() { gancho "--es web 'escribe:$1'" 6; }
# espera_web 'texto' [veces]: mira la página de verdad hasta que lo diga
espera_web() {
  local i
  for i in $(seq 1 "${2:-20}"); do
    gancho "--es web pantalla" 1; timeout 10 $ADB logcat -d -s ManosNexa | grep 'prueba: web dio' | tail -n 1 | grep -q "$1" && return 0; sleep 1
  done
  echo "NO LLEGÓ A TIEMPO: en la página, «$1»"
}
# La tarjeta gráfica simulada del emulador se cae pintando la página: se le pide a Android que la pinte por programa
sin_tarjeta() { local i; for i in $(seq 1 20); do gancho "--es web suave" 1; $ADB logcat -d -s ManosNexa | grep -q 'web, pintada sin la tarjeta' && return 0; done; echo "la página sigue con la tarjeta gráfica del emulador"; }
# Tras un force-stop, Android a veces da el servicio por caído y no lo vuelve a unir si el ajuste no cambia: se apaga, se enciende y se mira que quedó
manos_otra_vez() {
  local i; for i in 1 2 3; do
    $ADB shell settings put secure enabled_accessibility_services '""'; sleep 1; encender_manos
    $ADB shell dumpsys accessibility | grep -q 'Bound services:{Service\[label=Nexa' && return 0
  done; echo "las manos de Nexa no quedaron unidas"
}
abre_app() {
  $ADB shell am force-stop $QUIEN > /dev/null 2>&1; sleep 2; manos_otra_vez; $ADB shell "$B --es api http://10.0.2.2:8787 --es token prueba --es usuario prueba" > /dev/null 2>&1; sleep 2; gancho "--es oido_prueba 1" 1
  $ADB logcat -c || true; $ADB shell am start -W -n $QUIEN/com.lurveta.nexa.MainActivity > /dev/null 2>&1; sin_tarjeta; sleep 8
}
