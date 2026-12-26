# Tramo 75 (pruebas independientes, fila 11, versión de Jhonatan). Sale del de «pruebas-2» (18f35332). Lo que cambia: exige un solo aviso y lo
# cuenta de verdad (registros de Android, no líneas), prueba que terminó apagado, mira que nadie abrió la app, y suma tres casos: sin encargo,
# abrir la app después y encenderlo una segunda vez. La casa es de mentira: esto prueba que la app lo cuente, no que el servidor lo haga.
preparar
. "$DIR/creaciones.sh"
P='paso:|fin ok|panel: dice|panel: página|panel: hoja|panel: callada|conversación: cerrada|encargos:|privado:|desbloqueo:'
casa() { curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?$1" > /dev/null; }
servidor() { curl -s -H 'Authorization: Bearer prueba' http://localhost:8787/casa/encargos | grep -oE '"(id|estado)":"[a-z0-9_]+"' | tr '\n' ' '; }
hora75() { $ADB shell cmd alarm set-timezone America/Bogota > /dev/null 2>&1; echo "hora del celular: $($ADB shell date | tr -d '\r')"; }
# Los avisos que están puestos ahora: un registro de Android por aviso, no las líneas que repiten el texto
avisos() { $ADB shell dumpsys notification --noredact 2>/dev/null | tr -d '\r' | awk '/NotificationRecord\(/{k=""; if(index($0,"pkg=com.lurveta.nexa ")){match($0,/id=[0-9]+/); k=substr($0,RSTART,RLENGTH)}} k!=""&&/android.title=/&&/Terminé un encargo/{v[k]=1} END{c=0; for(x in v)c++; print c}'; }
veces() { $ADB logcat -d -s ManosNexa | grep -c "$1"; }
cuenta75() { echo "$1: avisos puestos $(avisos) · la app avisó $(veces 'encargos: listo, se avisa') · lo dijo $(veces 'panel: dice «Terminé un encargo') · delante $($ADB shell dumpsys activity activities | grep -m1 -E 'topResumedActivity' | grep -oE '[a-z.]+/[A-Za-z.]+' | tr -d '\r')"; }
persiana() { $ADB shell cmd statusbar expand-notifications; sleep 3; foto "$1"; $ADB shell cmd statusbar collapse; sleep 1; }
gancho "--es oido_prueba 1" 1; $ADB shell pm grant com.lurveta.nexa android.permission.POST_NOTIFICATIONS > /dev/null 2>&1 || true
hora75; $ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true

echo "=== SIN ENCARGO ==="; casa 'casa=si'; echo "servidor: [$(servidor)]"
apagado 'sleep 5; echo "servidor con el celular apagado: [$(servidor)]"'
sleep 45; hora75; cuenta75 'sin encargo, 45 segundos después'; persiana e75-00-sin-encargo; marca 'SIN ENCARGO' "$P" 20

echo "=== SE PIDE ==="; $ADB logcat -c || true
decir 'nexa buscame tres portatiles de menos de tres millones y me avisas' 1; espera_n 'panel: dice «Te busco tres portatiles' 1 25; oye_ya 24; foto e75-01-pide
gancho "--es oido 'sí, empieza'" 1; espera_n 'panel: dice «Listo, ya lo empecé' 1 25; sleep 1; foto e75-02-empezo; gancho "--es oido 'gracias'" 3
casa 'encargo=avanza'; decir 'nexa como vas con el encargo' 1; espera_n 'panel: dice «Sigo con el de' 1 25; sleep 1; foto e75-03-voy; gancho "--es oido 'gracias'" 3
echo "servidor antes de apagar: $(servidor)"; echo "trabajo programado: $($ADB shell dumpsys jobscheduler | grep -c 'com.lurveta.nexa/.EncargosNexa')"; cuenta75 'antes de apagar'
marca 'SE PIDE' "$P" 40

echo "=== TERMINA APAGADO ==="
apagado 'echo "servidor recién apagado: $(servidor)"; sleep 20; casa encargo=termina; echo "servidor 20 s después, aún apagado ($(pgrep -f -- "-avd nexa" > /dev/null && echo encendido || echo apagado)): $(servidor)"; sleep 5'
# Nadie toca nada: solo se espera a que lo cuente
espera_n 'panel: dice «Terminé un encargo' 1 90; foto e75-04-lo-cuenta; cuenta75 'al encender, sin tocar nada'; persiana e75-05-aviso; sleep 40; hora75; cuenta75 '40 segundos después'
marca 'SE ENCIENDE' "$P" 40

echo "=== ABRE LA APP ==="
gancho "--es oido 'gracias'" 2; $ADB shell input keyevent 3; $ADB shell am start -W -n com.lurveta.nexa/.MainActivity > /dev/null 2>&1; sleep 20; foto e75-06-app; cuenta75 'con la app abierta'
$ADB shell input keyevent 3; sleep 2; decir 'nexa muestrame mis encargos' 1; espera_n 'panel: página «tus encargos»' 1 25; sleep 3; foto e75-07-tabla; gancho "--es oido 'gracias'" 3
decir 'nexa leeme el encargo' 1; espera_n 'encargo leído' 1 30; sleep 3; foto e75-08-leido; gancho "--es oido 'gracias'" 3
cuenta75 'después de verlo y oírlo'; marca 'LO QUE TRAJO 75' "$P" 40

echo "=== SEGUNDA VEZ ==="
apagado 'echo "servidor: $(servidor)"'
sleep 60; hora75; cuenta75 'encendido otra vez, 60 segundos después'; persiana e75-09-segunda; marca 'SEGUNDA VEZ' "$P" 20
decir 'nexa muestrame mis encargos' 1; espera_n 'panel: página «tus encargos»' 1 25; sleep 3; foto e75-10-sigue; gancho "--es oido 'gracias'" 2
marca 'FIN 75' "$P" 40
