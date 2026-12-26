# Tramo 27 (0.7, lámina 15-4): las mismas rutinas en dos celulares de la misma persona. El 51 lo repite en la versión pública. El otro celular lo hace el servidor de prueba, con la
# criptografía de Node. Primero este las tiene y las pasa; después este es el nuevo y las trae. En el servidor nunca hay nada que leer.
preparar
P='panel: dice|panel: página|panel: hoja|pase: |automáticas:|prueba: pase|fin ok'
otro() { curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba/otro?haz=$1"; echo; }
num() { for i in $(seq 1 20); do N=$(otro numero | sed -E 's/.*"numero":"([0-9]*)".*/\1/'); [ ${#N} -eq 6 ] && break; sleep 1; done; echo "$N"; }
gancho "--es pase_borrar 1" 1; gancho "--es auto_borrar 1" 1; gancho "--es oido_prueba 1" 1; gancho "--es captura_prueba si" 1; $ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true
echo "=== 0.7 RUTINAS EN VARIOS CELULARES ==="

# 1. Este las tiene: sin rutinas no hay qué pasar; con dos, espera al otro, muestra el número y pasa solo con «pasarlas»
decir 'nexa pasa mis rutinas a mi otro celular' 1; espera_n 'Todavía no tienes rutinas' 1 25; gancho "--es oido 'gracias'" 3
decir 'nexa cuando llegue a la casa prende el wifi' 1; espera_n '¿La guardo' 1 25; gancho "--es oido 'sí'" 1; espera_n 'Listo, la guardé' 1 20; gancho "--es oido 'gracias'" 3
decir 'nexa todos los dias a las 6 de la tarde escribele a nati ya voy' 1; espera_n '¿La guardo' 2 25; gancho "--es oido 'sí'" 1; espera_n 'Listo, la guardé' 2 20; gancho "--es oido 'gracias'" 3
decir 'nexa pasa mis rutinas a mi otro celular' 1; espera_n 'pase: espero al otro celular' 1 25; sleep 2; foto e27-01-espera; gancho "--es oido 'listo'" 2
otro traer; espera_n 'pase: el otro celular llegó' 1 30; sleep 3; foto e27-02-numero
N=$(num); echo "los dos muestran el mismo: $($ADB logcat -d -s ManosNexa | grep -c "Este es el número: $(echo "$N" | sed -E 's/(.)/\1.*/g')")"
echo "antes de «pasarlas»: $(otro ver)"
oye_ya 40; gancho "--es oido 'pasarlas'" 1; espera_n 'pase: la clave va para el otro' 1 20; espera_n 'panel: dice «Listo, tus rutinas ya están' 1 60; sleep 2; foto e27-03-dos-celulares; gancho "--es oido 'listo'" 2
echo "en el otro: $(otro ver)"; gancho "--es pase_estado 1" 1
marca 'LAS PASA' "$P" 60

# 2. Lo que cambia en uno llega al otro, y suenan en uno solo
otro cambia; decir 'nexa en que celulares estan mis rutinas' 1; espera_n 'panel: página «también en tu otro celular»' 2 25; sleep 1; gancho "--es oido 'listo'" 2
echo "apagadas desde el otro: $($ADB logcat -d -s ManosNexa | grep -c 'pase: llegaron cambios')"
decir 'nexa que las rutinas suenen en mi otro celular' 1; espera_n 'ahora suenan en' 1 25; sleep 2; foto e27-04-alla; gancho "--es oido 'listo'" 2; gancho "--es pase_estado 1" 1; echo "quién suena: $(otro ver)"
decir 'nexa deja de pasar mis rutinas' 1; espera_n 'pase: soltado' 1 25; gancho "--es oido 'gracias'" 2; gancho "--es pase_estado 1" 1
marca 'AL DIA' "$P" 60

# 3. Este es el nuevo. Un número que no coincide no trae nada; el bueno sí, en pausa, y dice qué falta
gancho "--es pase_borrar 1" 1; gancho "--es auto_borrar 1" 1
decir 'nexa trae mis rutinas' 1; espera_n 'Primero, en el celular que las tiene' 1 25; gancho "--es oido 'gracias'" 3
curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba/otro?haz=tiene&tramposo=1" > /dev/null; decir 'nexa trae mis rutinas' 1; espera_n 'Algo no cuadra' 1 40; gancho "--es oido 'gracias'" 3
# Se queda sin dar el número y lo pide otra vez, con el otro celular quieto y después empezando de nuevo en los dos: vuelve a preguntarlo
otro tiene > /dev/null; decir 'nexa trae mis rutinas' 1; espera_n '¿Qué número te muestra' 1 40; gancho "--es oido ''" 4; gancho "--es oido 'gracias'" 2
decir 'nexa trae mis rutinas' 1; espera_n '¿Qué número te muestra' 2 40; echo "dos veces seguidas: lo pide $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «¿Qué número te muestra')"; gancho "--es oido ''" 4; gancho "--es oido 'gracias'" 2
otro tiene > /dev/null; decir 'nexa trae mis rutinas' 1; espera_n '¿Qué número te muestra' 3 40; echo "la segunda vez: lo pide $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «¿Qué número te muestra'), no pudo $($ADB logcat -d -s ManosNexa | grep -c 'No pude conectarme con tu otro celular')"; sleep 1; foto e27-06-otra-vez; gancho "--es oido 'gracias'" 2
marca 'OTRA VEZ' "$P" 60
otro tiene > /dev/null; decir 'nexa trae mis rutinas' 1; espera_n '¿Qué número te muestra' 1 40; oye_ya 20; gancho "--es oido 'uno uno uno uno uno uno'" 1; espera_n 'Ese no es. Mira' 1 15; oye_ya 24; gancho "--es oido 'dos dos dos dos dos dos'" 3; gancho "--es pase_estado 1" 1; gancho "--es oido 'gracias'" 2
otro tiene > /dev/null; decir 'nexa trae mis rutinas' 1; espera_n '¿Qué número te muestra' 2 40; oye_ya 20; N=$(num); gancho "--es oido '$N'" 1; espera_n 'pase: el número coincide' 1 20; otro pasarlas > /dev/null
espera_n 'panel: dice «Listo. Tienes 2 rutinas' 1 60; sleep 3; foto e27-05-nuevo; gancho "--es pase_estado 1" 1; gancho "--es oido 'listo'" 2
marca 'LAS TRAE' "$P" 60
echo "lo que el servidor alcanzó a leer: $(grep -c 'se lee algo: sí' "$S/servidor-prueba${SUFIJO}.txt") de $(grep -c 'PUT /nexus/rutinas' "$S/servidor-prueba${SUFIJO}.txt")"; echo "en el registro: $($ADB logcat -d -s ManosNexa | grep 'pase:' | grep -ciE "nati|casa|$N")"
echo "--- LO QUE VE EL SERVIDOR ---"
gancho "--es pase_borrar 1" 1; gancho "--es auto_borrar 1" 1; gancho "--es captura_prueba no" 1
