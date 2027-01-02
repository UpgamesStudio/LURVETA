# Tramo 246 (pruebas independientes de la 0.7.2): un mensaje largo programado que llega con la pantalla bloqueada. Contactos inventados y todo simulado.
PERMISOS="SEND_SMS"; preparar; . "$DIR/frases-comun.sh"; contactos9
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es chat_prueba si" 1
P='paso:|fin ok|panel: |conversación:|WAFALSO|contesto:|mensajes: |programada: '
R() { timeout 10 $ADB logcat -d -s ManosNexa; }
hay() { R | grep -c "$1"; }
limpia() { gancho "--es oido 'cállate'" 2; gancho "--es oido 'no'" 1; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; }
detalle() { R | grep -E "$P" | sed -E 's/^(.{18}).*ManosNexa: /  \1 /' | cut -c1-${ANCHO:-230} | tail -${LIN:-26}; echo "@@ fin $1"; }
T='que salimos temprano para la finca y lleven ropa de cambio y botas porque ha llovido mucho y el camino está lleno de barro y el tío recoge a los niños en la esquina de la panadería y el carro grande va con las maletas y la nevera pequeña va con la comida de los perros y las llaves del portón están debajo de la matera azul y el vecino ya sabe para dónde vamos y deja la luz del patio prendida y la abuela lleva las cobijas y los juegos de mesa y el parlante y la carpa verde y los primos llegan en la moto con el pan y la leche y las frutas y el mercado lo hacemos entre todos en la plaza del pueblo y la piscina está limpia y hay toallas para todos y el domingo volvemos despacio por la carretera vieja porque la nueva está en arreglo y paramos a comer arepas donde doña Carmen y el perro viaja adelante con el abuelo porque se marea y las bicicletas van amarradas en el techo con la cuerda roja y el botiquín va en la guantera con las pastas del mareo y la linterna grande y la señal allá es muy mala y lleven efectivo porque falta cajero y los esperamos con mucho cariño en la casa de siempre'
T="$T y de nuevo les cuento ${T#que }"
# corta N: el mensaje, de unas N letras, hasta la palabra completa
corta() { local x="${T:0:$1}"; echo "${x% *}"; }
letras() { R | grep -oE "panel: dice «$1.*" | head -1 | sed 's/^panel: dice «//' | awk '{print length($0)}'; }
SALIO='WAFALSO ENVIADO'
$ADB shell locksettings set-disabled false > /dev/null 2>&1 || true
b() {
  limpia; echo "@@ $1 bloqueado, $2 letras «$3» $4"; decir "nexa en un minuto escríbele a Nati $(corta $2)" 1; espera_n 'panel: dice «' 1 25; espera_n 'panel: escuchando' 1 24; gancho "--es oido 'sí'" 3; gancho "--es oido 'gracias'" 1; $ADB shell input keyevent 223; sleep 2; $ADB logcat -c || true
  espera_n 'programada: aviso antes' 1 110; local t0=$SECONDS; case $4 in leyendo) sleep 2;; terminando) espera_n 'panel: dice «' 1 10; sleep 7;; esac
  [ -n "$3" ] && decir "nexa $3" 0; for k in $(seq 1 45); do [ $(hay "$SALIO") -gt 0 ] && break; sleep 1; done; local s=$((SECONDS-t0)); foto e246-$1
  echo "$1 cuenta: bloqueado, $2 letras «$3» $4 · esperado $5 · $s s desde el aviso · bloqueo $($ADB shell dumpsys window | grep -m1 -oE 'mDreamingLockscreen=\w+|isKeyguardShowing=\w+') · frenada $(hay 'programada: frenada') · salió $(hay "$SALIO")"; detalle "$1"; $ADB shell input keyevent 224; $ADB shell wm dismiss-keyguard; sleep 3
}
b b1 120 espera leyendo 0; b b2 420 espera leyendo 0; b b3 420 espera terminando 0; b b4 420 '' - 1
echo "--- FIN DEL 246 ---"
$ADB shell dumpsys activity exit-info $QUIEN | grep -E "reason=" | sed "s/^ */CIERRE /" | cut -c1-260 | head -40; echo "CIERRES de más: $($ADB shell dumpsys activity exit-info $QUIEN | grep "process=$QUIEN reason=" | grep -vcE "USER REQUESTED|PACKAGE UPDATED")"
