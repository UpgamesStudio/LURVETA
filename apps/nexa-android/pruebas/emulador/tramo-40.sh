# Tramo 40 (0.7, láminas 12 y 14): «Lo que hago sola» y los encargos dentro de la app. Era el final del tramo 21; al ir en su propio Android,
# recién encendido, no se lleva por delante lo demás cuando el de prueba se cae pintando la página (pasó dos veces, siempre ahí).
preparar
P='paso:|fin ok|panel: dice|panel: página|encargos:|privado:'
casa() { curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?$1" > /dev/null; }
casa 'casa=si'
$ADB logcat -c || true
echo "--- BORRAR ---"

# 8. Dentro de la app. La página habla con Lurveta de verdad y esta sesión es de mentira: sin nombres de internet no la alcanza, y el
# servidor de la prueba, que va por número, sí
$ADB shell settings put global private_dns_mode hostname; $ADB shell settings put global private_dns_specifier sin-nombres.invalid; sleep 3
webfoto() { gancho "--es web_foto $1" 4; $ADB pull "/sdcard/Android/data/com.lurveta.nexa/files/$1.png" "$S/$1.png" > /dev/null 2>&1 || echo "sin foto de la página: $1"; }
en_la_app() { gancho "--es web 'escribe:$1'" 8; gancho "--es web pantalla" 1; }
$ADB shell am force-stop com.lurveta.nexa > /dev/null 2>&1; sleep 2; encender_manos; $ADB shell "$B --es api http://10.0.2.2:8787 --es token prueba --es usuario prueba" > /dev/null 2>&1; sleep 2; gancho "--es oido_prueba 1" 1
$ADB shell am start -W -n com.lurveta.nexa/.MainActivity > /dev/null 2>&1; sleep 15
# Primero «Lo que hago sola»: crear una, guardarla y verla en la lista (láminas 12-1 y 12-2)
en_la_app 'cuando conecte los audifonos pon mi musica y leeme los mensajes'; webfoto e19-15-app-nueva
gancho "--es web 'toca:Guárdala'" 6; gancho "--es web pantalla" 1; webfoto e19-16-app-lista
marca 'LO QUE HAGO SOLA' "$P|web" 40; $ADB logcat -c || true
# La lista de rutinas no tiene «Escribir»: se vuelve al inicio. El primer «atrás» puede irse en cerrar el teclado
# (el cambio de pantalla tarda en este Android: se mira varias veces antes de volver a oprimir, porque un segundo «atrás» guarda la app)
en_solas() { $ADB logcat -c || true; gancho "--es web pantalla" 1; espera_n 'web dio' 1 10 > /dev/null; $ADB logcat -d -s ManosNexa | grep 'web dio' | grep -q 'Lo que hago sola'; }
for i in 1 2 3; do
  $ADB shell input keyevent 4; sleep 2; echo "atrás $i: $($ADB logcat -d -s ManosNexa | grep -oE 'app: atrás.*' | tail -1)"
  for j in $(seq 1 8); do en_solas || break 2; sleep 1; done
done
en_la_app 'buscame tres portatiles de menos de dos millones y medio y me avisas'; webfoto e21-11-app-encarga
gancho "--es web 'toca:Sí, empieza'" 7; casa 'encargo=avanza'; en_la_app 'como va el encargo'; webfoto e21-12-app-voy
casa 'encargo=termina'; en_la_app 'muestrame mis encargos'; webfoto e21-13-app-listo
gancho "--es web 'toca:Abrir'" 4; gancho "--es web pantalla" 1; webfoto e21-14-app-abierto
$ADB shell settings put global private_dns_mode off
marca 'EN LA APP' "$P|web" 60
