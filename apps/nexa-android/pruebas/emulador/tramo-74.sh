# Tramo 74 (pruebas de la pública, cuenta Gratis): «Ver Premium» y «Ver Avanzado» muestran de verdad los planes, dicho y con el dedo. Va como
# «74g». La página de la app sale negra en las capturas de este Android (falla del dibujo del emulador): se dibuja desde adentro, como en el 15.
preparar
P='panel: dice|panel: hoja|prueba: web'
# sin nombres de internet: la página no alcanza al Lurveta de verdad, que sacaría la sesión de prueba, y el servidor de mentira sí contesta
$ADB shell settings put global private_dns_mode hostname; $ADB shell settings put global private_dns_specifier sin-nombres.invalid; sleep 3
webfoto() { gancho "--es web_foto $1" 4; $ADB pull "/sdcard/Android/data/com.lurveta.nexa/files/$1.png" "$S/$1.png" > /dev/null 2>&1 || echo "sin foto de la página: $1"; }
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; $ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true
# La página pide los precios al Lurveta de verdad, que aquí no existe: se los da el gancho «tienda» (los mismos datos del tramo 15), con la app abierta
$ADB shell am start -W -n com.lurveta.nexa/.MainActivity > /dev/null 2>&1; sleep 8; gancho "--es web tienda" 2; $ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true
echo "=== VER LOS PLANES ==="
ve() { sleep 12; echo "$2, delante: $($ADB shell dumpsys window | grep -m1 -o 'mCurrentFocus.*' | tr -d '\r')"; gancho "--es web pantalla" 2; webfoto "$1"; foto "$1-captura"; }
decir 'nexa cual va mejor focus timer o mapa de notas' 1; espera_n 'panel: dice «.*viene con Premium' 1 25; sleep 1; gancho "--es oido 'ver premium'" 1; espera_n 'Te muestro los planes' 1 20; ve e74-01-dicho 'dicho'; gancho "--es oido 'gracias'" 2; marca 'DICHO' "$P" 30
# con el dedo, en el botón de la hoja
$ADB shell input keyevent 3; sleep 2; decir 'nexa como me organizo hoy' 1; espera_n 'panel: dice «Armarte el día viene con' 1 25; sleep 3; foto e74-02-antes-de-tocar
$ADB shell input tap 290 2230; ve e74-03-tocado 'tocado'; gancho "--es oido 'gracias'" 2; marca 'TOCADO' "$P" 30
