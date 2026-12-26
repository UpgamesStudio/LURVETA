# Tramo 75 (pruebas de la pública, fila 11): un encargo pedido, el celular apagado de verdad (no reiniciado) mientras la casa lo termina, y
# al encenderlo Nexa lo cuenta sola, sin tocar nada. El tramo 21 solo lo mira con la pantalla apagada y bloqueado.
preparar
. "$DIR/creaciones.sh"
P='paso:|fin ok|panel: dice|panel: página|panel: hoja|panel: callada|conversación: cerrada|encargos:|privado:|desbloqueo:'
casa() { curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?$1" > /dev/null; }
servidor() { curl -s -H 'Authorization: Bearer prueba' http://localhost:8787/casa/encargos | grep -oE '"(id|estado)":"[a-z0-9_]+"' | tr '\n' ' '; }
# por registro y no por líneas: el título va también en la versión para la pantalla bloqueada (función de «pruebas»)
avisos() { $ADB shell dumpsys notification --noredact 2>/dev/null | tr -d '\r' | awk '/NotificationRecord\(/{k=""; if(index($0,"pkg=com.lurveta.nexa ")){match($0,/id=[0-9]+/); k=substr($0,RSTART,RLENGTH)}} k!=""&&/android.title=/&&/Terminé un encargo/{v[k]=1} END{c=0; for(x in v)c++; print c}'; }
gancho "--es oido_prueba 1" 1; $ADB shell pm grant com.lurveta.nexa android.permission.POST_NOTIFICATIONS > /dev/null 2>&1 || true
$ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true
echo "=== 0.7 ENCARGO CON EL CELULAR APAGADO ==="
casa 'casa=si'
decir 'nexa buscame tres portatiles de menos de tres millones y me avisas' 1; espera_n 'panel: dice «Te busco tres portatiles' 1 25; oye_ya 24; foto e75-01-pide
gancho "--es oido 'sí, empieza'" 1; espera_n 'panel: dice «Listo, ya lo empecé' 1 25; sleep 1; foto e75-02-empezo; gancho "--es oido 'gracias'" 3
casa 'encargo=avanza'; echo "servidor antes de apagar: $(servidor)"; echo "trabajo programado: $($ADB shell dumpsys jobscheduler | grep -c 'com.lurveta.nexa/.EncargosNexa')"
marca 'SE PIDE' "$P" 40
apagado 'sleep 5; casa encargo=avanza; casa encargo=termina; echo "servidor con el celular apagado: $(servidor)"'
# Nadie toca nada: solo se espera a que lo cuente
espera_n 'panel: dice «Terminé un encargo' 1 60; foto e75-03-lo-cuenta; echo "avisos tras encender: $(avisos)"; echo "veces que lo contó: $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «Terminé un encargo')"
sleep 8; marca 'SE ENCIENDE' "$P" 40
decir 'nexa leeme el encargo' 1; espera_n 'encargo leído' 1 30; sleep 3; foto e75-04-leido; gancho "--es oido 'gracias'" 3
decir 'nexa muestrame mis encargos' 1; espera_n 'panel: página «tus encargos»' 1 25; sleep 2; foto e75-05-tabla; gancho "--es oido 'gracias'" 3
marca 'LO QUE TRAJO 75' "$P" 40
