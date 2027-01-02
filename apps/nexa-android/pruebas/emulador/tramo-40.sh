# Tramo 40 (0.7, láminas 12 y 14): «Lo que hago sola» y los encargos dentro de la app. Era el final del tramo 21; va en su propio Android,
# recién encendido, para no llevarse por delante lo demás. El tramo 45 lo repite en la versión pública.
preparar
P='paso:|fin ok|panel: dice|panel: página|encargos:|privado:'
casa() { curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?$1" > /dev/null; }
casa 'casa=si'
$ADB logcat -c || true
echo "--- BORRAR ---"

# 8. Dentro de la app. La página habla con Lurveta de verdad y esta sesión es de mentira: sin nombres de internet no la alcanza, y el
# servidor de la prueba, que va por número, sí
$ADB shell settings put global private_dns_mode hostname; $ADB shell settings put global private_dns_specifier sin-nombres.invalid; sleep 3
PUB=""; [ "$QUIEN" = com.lurveta.nexa ] || PUB="-publica"      # para que las fotos de las dos versiones no se pisen
webfoto() { gancho "--es web_foto $1" 4; $ADB pull "/sdcard/Android/data/$QUIEN/files/$1.png" "$S/$1$PUB.png" > /dev/null 2>&1 || echo "sin foto de la página: $1$PUB"; }
en_la_app() { gancho "--es web 'escribe:$1'" 6; }
# espera_web 'texto' [veces]: mira la página de verdad hasta que lo diga. La lista de encargos le pregunta al servidor cada 15 segundos
espera_web() {
  local i
  for i in $(seq 1 "${2:-20}"); do
    gancho "--es web pantalla" 1; timeout 10 $ADB logcat -d -s ManosNexa | grep 'prueba: web dio' | tail -n 1 | grep -q "$1" && return 0; sleep 1
  done
  echo "NO LLEGÓ A TIEMPO: en la página, «$1»"
  echo "  accesibilidad: $($ADB shell settings get secure enabled_accessibility_services | tr -d '\r'), $($ADB shell dumpsys accessibility | grep -m1 -o 'Bound services:{[^,]*' | tr -d '\r')"; $ADB logcat -d -s ManosNexa | grep 'estado: no se pudo' | tail -n 2
  # Dos veces (26 dic y 1 ene) dijo «sin internet» con el servidor de la prueba andando: qué red tenía el celular y si el servidor contesta
  echo "  servidor: $(curl -s -m 5 -o /dev/null -w '%{http_code}' -H 'Authorization: Bearer prueba' http://localhost:8787/nexus/app/plan), desde el celular: $($ADB shell 'echo | nc -w 3 10.0.2.2 8787 > /dev/null 2>&1; echo $?' | tr -d '\r')"
  $ADB shell dumpsys connectivity | tr -d '\r' | grep -i 'Active default\|NetworkAgentInfo{' | cut -c1-260 | head -n 4
}
# La tarjeta gráfica simulada del emulador se cae (falla de segmento de su proceso, no de Nexa) mientras pinta esta página: seis veces, siempre
# aquí. Apenas hay página se le pide a Android que la pinte por programa: es la misma página, y no pasa por esa pieza
sin_tarjeta() { local i; for i in $(seq 1 20); do gancho "--es web suave" 1; $ADB logcat -d -s ManosNexa | grep -q 'web, pintada sin la tarjeta' && return 0; done; echo "la página sigue con la tarjeta gráfica del emulador"; }
# Tras un force-stop, Android a veces da el servicio por caído y no lo vuelve a unir si el ajuste no cambia: se apaga, se enciende y se mira que quedó
manos_otra_vez() {
  local i; for i in 1 2 3; do
    $ADB shell settings put secure enabled_accessibility_services '""'; sleep 1; encender_manos
    $ADB shell dumpsys accessibility | grep -q 'Bound services:{Service\[label=Nexa' && return 0
  done; echo "las manos de Nexa no quedaron unidas"
}
# Al forzar el cierre, Android apaga él mismo la accesibilidad de esa app, y en este emulador lento puede hacerlo segundos después: si se enciende antes,
# la apaga con la app ya abierta y la página dice, con razón, que le falta. Se espera a que la apague
sin_manos() { local i; for i in $(seq 1 15); do sleep 1; $ADB shell settings get secure enabled_accessibility_services | grep -q nexa || { echo "Android apagó la accesibilidad a los $i s del cierre"; return 0; }; done; echo "Android no la apagó en 15 s"; }
abre_app() {
  $ADB shell am force-stop $QUIEN > /dev/null 2>&1; sin_manos; manos_otra_vez; $ADB shell "$B --es api http://10.0.2.2:8787 --es token prueba --es usuario prueba" > /dev/null 2>&1; sleep 2; gancho "--es oido_prueba 1" 1
  $ADB logcat -c || true; $ADB shell am start -W -n $QUIEN/com.lurveta.nexa.MainActivity > /dev/null 2>&1; sin_tarjeta; sleep 10
}
abre_app
# La pública pregunta primero cuándo te oye (lámina 7-1): se elige como lo haría la persona
if [ -n "$PUB" ]; then espera_web 'Cuándo quieres que te oiga' 10; webfoto e40-01-micro; gancho "--es web 'toca:Solo si toco'" 1; gancho "--es web 'toca:Seguir'" 4; fi
# Primero «Lo que hago sola»: crear una, guardarla y verla en la lista (láminas 12-1 y 12-2)
en_la_app 'cuando conecte los audífonos pon mi música y léeme los mensajes'; espera_web 'La guardo'; webfoto e19-15-app-nueva
gancho "--es web 'toca:Guárdala'" 4; espera_web 'Lo que hago sola'; webfoto e19-16-app-lista
marca 'LO QUE HAGO SOLA' "$P|web" 120; $ADB logcat -c || true
# Los encargos, con la app recién abierta en su inicio. El que va se actualiza solo en la página, sin tocar nada
abre_app
en_la_app 'búscame tres portátiles de menos de dos millones y medio y me avisas'; espera_web 'Lo empiezo'; gancho "--es web todo" 1; webfoto e21-11-app-encarga
gancho "--es web 'toca:Sí, empieza'" 5; casa 'encargo=avanza'; espera_web 'Sigo con tu encargo'; webfoto e21-12-app-voy
marca 'EL QUE VA' "$P|web" 120
# Termina con la app cerrada; al abrirla y pedirlos, ahí está lo que trajo
$ADB shell am force-stop $QUIEN > /dev/null 2>&1; casa 'encargo=termina'; abre_app
en_la_app 'muéstrame mis encargos'; espera_web 'Tu tabla está lista'; webfoto e21-13-app-listo
gancho "--es web 'toca:Abrir'" 3; espera_web 'Terminé a la'; webfoto e21-14-app-abierto
marca 'EN LA APP' "$P|web" 120
# Si el servidor no dice cuántos encargos trae el mes, la hoja no inventa la cuenta
casa 'mes=no'; abre_app
en_la_app 'búscame dos bicicletas de menos de un millón y me avisas'; espera_web 'Lo empiezo'; gancho "--es web todo" 1; webfoto e21-15-app-sin-mes
$ADB shell settings put global private_dns_mode off
marca 'SIN CUENTA DEL MES' "$P|web" 60
