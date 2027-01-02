# Tramo 248 (pruebas independientes de la 0.7.2): una rutina, con textos largos. Contactos inventados y todo simulado.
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
oye() { timeout 60 $ADB logcat -d -s ManosNexa > /dev/null; oye_ya "$1" && echo "  oye: sí" || echo "  oye: NO"; }
todo() { echo "--- $1"; R | sed -E 's/^(.{18}).*ManosNexa: /  \1 /' | cut -c1-260 | tail -45; }
# guarda ID 'cuándo' letras : la deja, oye la pregunta entera y responde que sí
guarda() {
  gancho '--es auto_borrar 1' 1; limpia; decir "nexa $2 escríbele a Nati $(corta $3)" 1; espera_n 'panel: dice «' 1 25; sleep 3; oye 100
  if R | grep 'panel: dice' | tail -1 | grep -qi 'sigue'; then gancho "--es oido 'sigue'" 3; oye 100; echo "$1 partida: sí"; fi
  gancho "--es oido 'sí'" 1; espera_n 'dice «Listo, la guardé' 1 15; todo "$1 guardar"
  gancho '--es auto_estado 1' 1; echo "$1 guardada: $(hay 'dice «Listo, la guardé') · quedan $(R | grep -o 'automáticas=.*' | tail -1)"; oye 30; gancho "--es oido 'no, gracias'" 2
}
# corre ID 'dicho' cuándo esperado tope : ya llegó el momento; una rutina que escribe pregunta antes
corre() {
  espera_n 'automáticas: toca' 1 "$5" && espera_n 'panel: dice «' 1 25; if [ $3 = leyendo ]; then sleep 2.5; else oye 100; fi
  [ -n "$2" ] && gancho "--es oido '$2'" 1; sleep 24; todo "$1 a su momento"; echo "$1 cuenta: «$2» $3 · esperado $4 · tocó $(hay 'automáticas: toca') · salió $(hay "$SALIO")"; echo "@@ fin $1"
}
if [ "${NT:-248}" = 248 ]; then
  h() { local z; z=$($ADB shell 'echo $(date +%s)' | tr -d '\r'); z=$($ADB shell "date -d @$((z+$5)) +%H:%M" | tr -d '\r'); echo "@@ $1 rutina a su hora ($z), $2 letras «$3» $4"; guarda $1 "todos los días a las $(hora $z)" $2; $ADB logcat -c; corre $1 "$3" $4 $6 170; }
  h h1 120 'sí' contando 130 1; h h2 420 '' contando 170 0; h h3 420 'sí' contando 170 1
else
  a() { echo "@@ $1 rutina al conectar los audífonos, $2 letras «$3» $4"; guarda $1 'cuando conecte los audífonos' $2; sleep 66; limpia; gancho "--es auto_audio 'cable|Audifonos|1'" 1; corre $1 "$3" $4 $5 30; }
  a a1 420 '' contando 0; a a2 420 no leyendo 0; a a3 420 'sí' contando 1; a a4 1300 'sí' contando 1; a a5 1300 no contando 0
fi
gancho "--es oido 'nexa borra todas mis rutinas'" 2
echo "--- FIN DEL 248 ---"
$ADB shell dumpsys activity exit-info $QUIEN | grep -E "reason=" | sed "s/^ */CIERRE /" | cut -c1-260 | head -40; echo "CIERRES de más: $($ADB shell dumpsys activity exit-info $QUIEN | grep "process=$QUIEN reason=" | grep -vcE "USER REQUESTED|PACKAGE UPDATED")"
