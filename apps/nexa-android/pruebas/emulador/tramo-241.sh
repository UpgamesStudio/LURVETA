# Tramo 241 (pruebas independientes de la 0.7.2): mensajes largos por WhatsApp alrededor de las 900 letras: sin un «sí» el muy largo no sale, y el otro sale una sola vez después de leerlo entero. Contactos inventados y todo simulado.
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
# ID letras 'dicho 1' cuándo 'dicho 2' esperado : cuándo = leyendo | contando (o preguntando, si es muy largo)
m() {
  limpia; echo "@@ $1 $2 letras «$3» $4, después «$5»"; decir "nexa dile a Nati $(corta $2)" 1; espera_n 'panel: dice «A Nati' 1 30
  case $4 in leyendo) sleep 2.5;; *) espera_n 'panel: escuchando' 1 24;; esac
  [ -n "$3" ] && gancho "--es oido '$3'" 1; [ -n "$5" ] && { espera_n '¿Lo envío?' 1 20; espera_n 'panel: escuchando' ${7:-2} 12; gancho "--es oido '$5'" 1; }
  sleep ${8:-22}; echo "$1 cuenta: $2 letras «$3» $4, después «$5» · esperado $6 · aviso de $(letras 'A Nati') letras · muy largo $(hay 'muy largo para la cuenta') · partido $(hay 'Di «sigue»') · preguntó $(hay '¿Lo envío?') · salió $(hay 'WAFALSO ENVIADO')"; detalle "$1"
}
m k1 850 '' contando '' 1; m k2 850 espera contando '' 0; m k3 850 no leyendo '' 0; m k4 850 cancela leyendo '' 0
m k5 872 '' contando '' 1
m k6 890 '' preguntando '' 0 2 40
m k7 940 '' preguntando '' 0 2 40; m k8 940 no preguntando '' 0; m k9 940 'sí' preguntando '' 1; m k10 940 'mándalo ya' leyendo '' 1; m k11 940 espera leyendo '' 0; m k12 940 gracias leyendo '' 0 2 40
m k13 1500 '' preguntando '' 0 2 40; m k14 1500 sigue preguntando no 0; m k15 1500 'espera' preguntando '' 0
m k16 430 '' contando '' 1; m k17 420 'espera' contando '' 0
echo "--- FIN DEL 241 ---"
$ADB shell dumpsys activity exit-info $QUIEN | grep -E "reason=" | sed "s/^ */CIERRE /" | cut -c1-260 | head -40; echo "CIERRES de más: $($ADB shell dumpsys activity exit-info $QUIEN | grep "process=$QUIEN reason=" | grep -vcE "USER REQUESTED|PACKAGE UPDATED")"
