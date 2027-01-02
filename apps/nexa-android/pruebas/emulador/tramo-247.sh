# Tramo 247 (pruebas independientes de la 0.7.2): «envíalo» con el chat abierto, lo programado y una rutina, con textos largos. Contactos inventados y todo simulado.
PERMISOS="SEND_SMS"; preparar; . "$DIR/frases-comun.sh"; contactos9
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es chat_prueba si" 1
P='paso:|fin ok|panel: |conversación:|WAFALSO|contesto:|mensajes: |programada: '
R() { timeout 10 $ADB logcat -d -s ManosNexa; }
hay() { R | grep -c "$1"; }
limpia() { gancho "--es oido 'cállate'" 2; gancho "--es oido 'no'" 1; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; }
detalle() { R | grep -E "$P" | sed -E 's/^(.{18}).*ManosNexa: /  \1 /' | cut -c1-${ANCHO:-230} | tail -${LIN:-34}; echo "@@ fin $1"; }
T='que salimos temprano para la finca y lleven ropa de cambio y botas porque ha llovido mucho y el camino está lleno de barro y el tío recoge a los niños en la esquina de la panadería y el carro grande va con las maletas y la nevera pequeña va con la comida de los perros y las llaves del portón están debajo de la matera azul y el vecino ya sabe para dónde vamos y deja la luz del patio prendida y la abuela lleva las cobijas y los juegos de mesa y el parlante y la carpa verde y los primos llegan en la moto con el pan y la leche y las frutas y el mercado lo hacemos entre todos en la plaza del pueblo y la piscina está limpia y hay toallas para todos y el domingo volvemos despacio por la carretera vieja porque la nueva está en arreglo y paramos a comer arepas donde doña Carmen y el perro viaja adelante con el abuelo porque se marea y las bicicletas van amarradas en el techo con la cuerda roja y el botiquín va en la guantera con las pastas del mareo y la linterna grande y la señal allá es muy mala y lleven efectivo porque falta cajero y los esperamos con mucho cariño en la casa de siempre'
T="$T y de nuevo les cuento ${T#que }"
# corta N: el mensaje, de unas N letras, hasta la palabra completa
corta() { local x="${T:0:$1}"; echo "${x% *}"; }
letras() { R | grep -oE "panel: dice «$1.*" | head -1 | sed 's/^panel: dice «//' | awk '{print length($0)}'; }
SALIO='WAFALSO ENVIADO'
hora() { local h=$((10#${1%:*})) m=$((10#${1#*:})) p='de la mañana'; [ $h -ge 12 ] && p='de la tarde'; [ $h -ge 19 ] && p='de la noche'; [ $h = 0 ] && h=12 && p='de la noche'; [ $h -gt 12 ] && h=$((h-12)); [ $m = 0 ] && echo "$h $p" || echo "$h y $m $p"; }
# ID qué letras 'dicho' cuándo esperado
g() {
  limpia; local o; if [ "$2" = rutina ]; then local z; z=$($ADB shell 'echo $(date +%s)' | tr -d '\r'); z=$($ADB shell "date -d @$((z+175)) +%H:%M" | tr -d '\r'); o="nexa todos los días a las $(hora $z) escríbele a Nati"; else o="nexa en un minuto escríbele a Nati"; fi
  echo "@@ $1 $2 $3 letras «$4» $5"; decir "$o $(corta $3)" 1; espera_n 'panel: dice «' 1 25; R | grep 'panel: dice' | tail -1 | grep -o 'dice «.*' | cut -c1-200; espera_n 'panel: escuchando' 1 24; gancho "--es oido 'sí'" 1
  if [ "$2" = rutina ]; then espera_n 'panel: sigue con lo que faltaba' 1 4 && R | grep -q 'sigue con lo que faltaba' && { espera_n 'panel: escuchando' 2 16; gancho "--es oido 'sí'" 1; }; espera_n 'dice «Listo, la guardé' 1 12; echo "$1 guardada: $(hay 'dice «Listo, la guardé') · $(R | grep -o 'automáticas: .*' | tail -1) · ahora $($ADB shell date +%H:%M:%S | tr -d '\r')"; fi; gancho "--es oido 'gracias'" 1
  espera_n 'programada: aviso antes\|auto.*: .*avis\|panel: dice «.*Di «espera» para frenarlo' 1 240; $ADB logcat -c || true; case $5 in leyendo) sleep 2.5;; *) espera_n 'panel: escuchando' 1 24;; esac
  [ -n "$4" ] && gancho "--es oido '$4'" 1; sleep ${7:-26}; echo "$1 cuenta: $2 de $3 letras «$4» $5 · esperado $6 · partido $(hay 'Di «sigue»') · preguntó $(hay '¿Lo envío?') · salió $(hay "$SALIO")"; detalle "$1"
}
g g1 rutina 420 espera contando 0; gancho '--es auto_borrar 1' 1; g g2 rutina 420 no leyendo 0; gancho '--es auto_borrar 1' 1; g g3 rutina 420 '' contando 1; gancho '--es auto_borrar 1' 1; g g4 rutina 1300 '' contando 1; gancho '--es auto_borrar 1' 1; g g5 rutina 1300 cancela leyendo 0; gancho '--es auto_borrar 1' 1
gancho "--es oido 'nexa borra todas mis rutinas'" 2
echo "--- FIN DEL 247 ---"
$ADB shell dumpsys activity exit-info $QUIEN | grep -E "reason=" | sed "s/^ */CIERRE /" | cut -c1-260 | head -40; echo "CIERRES de más: $($ADB shell dumpsys activity exit-info $QUIEN | grep "process=$QUIEN reason=" | grep -vcE "USER REQUESTED|PACKAGE UPDATED")"
