# Tramo 21 (0.7, lámina 14): los encargos largos que siguen con el celular apagado. La casa es simulada (servidor-prueba.cjs).
preparar
P='paso:|fin ok|panel: dice|panel: página|panel: hoja|conversación: cerrada|encargos:|privado:'
casa() { curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?$1" > /dev/null; }
mira() { $ADB shell cmd jobscheduler run -f com.lurveta.nexa 7321 > /dev/null 2>&1 || true; sleep "${1:-3}"; }
gancho "--es oido_prueba 1" 1
$ADB shell pm grant com.lurveta.nexa android.permission.POST_NOTIFICATIONS > /dev/null 2>&1 || true
$ADB shell input keyevent 3; sleep 2
$ADB logcat -c || true
echo "=== 0.7 TUS ENCARGOS ==="

# 1. Sin la casa encendida no se promete nada: ofrece buscarlo en el momento
casa 'casa=no'
decir 'nexa buscame tres portatiles baratos y me avisas' 1
espera_n 'panel: dice «Todavía no puedo seguir con el celular apagado' 1 25
gancho "--es oido 'sí'" 1; espera_n 'panel: dice «Lurveta es una plataforma' 1 25; gancho "--es oido 'gracias'" 4
marca 'SIN LA CASA' "$P" 30; $ADB logcat -c || true

# 2. Con un plan que no los trae: lo dice una vez y lo busca ya, gratis
casa 'casa=gratis'
decir 'nexa buscame tres portatiles baratos y me avisas' 1
espera_n 'panel: dice «Eso es un encargo largo' 1 25; sleep 1; foto e21-05-plan
gancho "--es oido 'búscalo ahora'" 1; espera_n 'panel: dice «Lurveta es una plataforma' 1 25; gancho "--es oido 'gracias'" 4
marca 'SIN PLAN' "$P" 30; $ADB logcat -c || true

# 3. Con Avanzado: lo repite, lo corrige hablando y lo empieza. Un «no» no deja nada
casa 'casa=si'
decir 'nexa averigua que papeles piden para el pasaporte y me avisas' 1
espera_n 'panel: dice «Averiguo qué papeles' 1 25; gancho "--es oido 'mejor no'" 3; gancho "--es oido 'gracias'" 3
decir 'nexa buscame tres portatiles de menos de tres millones y me avisas' 1
espera_n 'panel: dice «Te busco tres portatiles de menos de \$3.000.000' 1 25
gancho "--es oido 'cambiar algo'" 1; espera_n 'panel: dice «¿Qué le cambio' 1 25
gancho "--es oido 'de menos de dos millones y medio'" 1
espera_n 'panel: dice «Te busco tres portatiles de menos de \$2.500.000' 1 25; sleep 1; foto e21-01-encarga
gancho "--es oido 'sí, empieza'" 1
espera_n 'panel: dice «Listo, ya lo empecé' 1 25; gancho "--es oido 'gracias'" 3
echo "encargos en el servidor: $(curl -s -H 'Authorization: Bearer prueba' http://localhost:8787/casa/encargos | grep -o '"id"' | wc -l)"
echo "trabajo programado: $($ADB shell dumpsys jobscheduler | grep -c 'com.lurveta.nexa/.EncargosNexa')"
marca 'SE ENCARGA' "$P" 60; $ADB logcat -c || true

# 4. ¿Cómo va? El paso, lo que lleva y el tope. Pausar y seguir
casa 'encargo=avanza'
decir 'nexa como vas con el encargo' 1
espera_n 'panel: dice «Sigo con el de tres portatiles. Voy en mirar precios en seis tiendas: voy por la cuarta' 1 25; sleep 1; foto e21-02-voy
gancho "--es oido 'pausa el encargo'" 1; espera_n 'panel: dice «Listo, dejé en pausa' 1 25
gancho "--es oido 'sigue con el encargo'" 1; espera_n 'panel: dice «Listo, sigo con el de' 1 25; gancho "--es oido 'gracias'" 3
marca 'COMO VA' "$P" 40; $ADB logcat -c || true

# 5. Termina con el celular bloqueado: el aviso no dice de qué trata, y lo cuenta al desbloquear
$ADB shell locksettings set-pin 1234 > /dev/null 2>&1; $ADB shell input keyevent 223; sleep 3
casa 'encargo=avanza'; casa 'encargo=termina'; casa 'encargo=otros'
mira 5
$ADB shell dumpsys notification --noredact > "$RUNNER_TEMP/notas.txt" 2>/dev/null || true
echo "avisos del encargo: $(grep -c 'Terminé un encargo' "$RUNNER_TEMP/notas.txt")"
echo "versión para la pantalla bloqueada: $(grep -c 'Desbloquea para verlo\|publicNotification' "$RUNNER_TEMP/notas.txt")"
echo "dicho con el celular bloqueado: $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «Terminé un encargo')"
decir 'nexa leeme el encargo' 5
$ADB shell input keyevent 224; sleep 1; $ADB shell input keyevent 82; sleep 1; $ADB shell input text 1234; $ADB shell input keyevent 66; sleep 3
espera_n 'panel: dice «Terminé un encargo' 1 30; sleep 2
$ADB shell locksettings clear --old 1234 > /dev/null 2>&1; sleep 1; $ADB shell input keyevent 3; sleep 1
marca 'TERMINA BLOQUEADO' "$P" 40; $ADB logcat -c || true

# 6. Lo que trajo: la tabla, leída en voz alta, y los demás
decir 'nexa muestrame mis encargos' 1
espera_n 'panel: dice «Ya está el de tres portatiles' 1 25; sleep 1; foto e21-03-listo
gancho "--es oido 'léemela'" 1; sleep 6
gancho "--es oido 'gracias'" 3
marca 'LO QUE TRAJO' "$P" 40; $ADB logcat -c || true

# 7. Borrar pregunta antes; con un «no» no borra
decir 'nexa borra el encargo' 1; espera_n 'panel: dice «¿Borro el de' 1 25; gancho "--es oido 'no'" 3
echo "después del no: $(curl -s -H 'Authorization: Bearer prueba' http://localhost:8787/casa/encargos | grep -o '"id"' | wc -l)"
decir 'nexa borra el encargo' 1; espera_n 'panel: dice «¿Borro el de' 2 25; gancho "--es oido 'sí'" 1; espera_n 'panel: dice «Listo, lo borré' 1 25; gancho "--es oido 'gracias'" 3
echo "después del sí: $(curl -s -H 'Authorization: Bearer prueba' http://localhost:8787/casa/encargos | grep -o '"id"' | wc -l)"
decir 'nexa buscame un portatil y lo compras y me avisas' 1; espera_n 'mover plata lo haces tú' 1 25; gancho "--es oido 'gracias'" 3
marca 'BORRAR' "$P" 60; $ADB logcat -c || true

# 8. Dentro de la app
webfoto() { gancho "--es web_foto $1" 4; $ADB pull "/sdcard/Android/data/com.lurveta.nexa/files/$1.png" "$S/$1.png" > /dev/null 2>&1 || echo "sin foto de la página: $1"; }
en_la_app() { gancho "--es web 'escribe:$1'" 8; gancho "--es web pantalla" 1; }
$ADB shell am start -W -n com.lurveta.nexa/.MainActivity > /dev/null 2>&1; sleep 15
en_la_app 'buscame tres portatiles de menos de dos millones y medio y me avisas'; webfoto e21-11-app-encarga
gancho "--es web 'toca:Sí, empieza'" 7; casa 'encargo=avanza'; en_la_app 'como va el encargo'; webfoto e21-12-app-voy
casa 'encargo=termina'; en_la_app 'muestrame mis encargos'; webfoto e21-13-app-listo
gancho "--es web 'toca:Abrir'" 4; gancho "--es web pantalla" 1; webfoto e21-14-app-abierto
marca 'EN LA APP' "$P|web" 60
