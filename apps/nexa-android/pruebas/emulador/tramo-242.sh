# Tramo 242 (pruebas independientes de la 0.7.2): responder una notificación y escribir en Lurveta con textos largos, alrededor de las 900 letras. Contactos inventados y todo simulado.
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
$ADB shell cmd notification allow_listener $QUIEN/com.lurveta.nexa.MensajesNexa; gancho "--es wa_prueba 1" 1; gancho "--es api http://10.0.2.2:8787 --es token prueba --es usuario prueba" 2
# ID letras 'dicho' cuándo esperado
q() {
  limpia; echo "@@ $1 $2 letras «$3» $4"; decir "$ORDEN $(corta $2)" 1; espera_n "$EMPIEZA" 1 30
  case $4 in leyendo) sleep 2.5;; *) espera_n 'panel: escuchando' 1 24;; esac
  [ -n "$3" ] && gancho "--es oido '$3'" 1; sleep ${6:-20}
  echo "$1 cuenta: $QUE de $2 letras «$3» $4 · esperado $5 · muy largo $(hay 'muy largo para la cuenta') · partido $(hay 'Di «sigue»') · preguntó $(hay '¿Lo envío?') · salió $(hay "$SALIO")"; detalle "$1"
}
echo "=== RESPONDER UNA NOTIFICACIÓN ==="
gancho "--es wa_aviso 'id=91;app=whatsapp;chat=Nati;textos=a qué hora salimos'" 2
QUE='respuesta'; ORDEN='nexa respóndele a Nati'; EMPIEZA='panel: dice «\(A \|Le \|Respondo\).*Nati'; SALIO='WAFALSO RESPUESTA'
q r1 850 espera contando 0; q r2 850 no leyendo 0; q r3 940 '' preguntando 0 40; q r4 940 no preguntando 0; q r5 940 'sí' preguntando 1
gancho "--es wa_aviso 'id=92;app=whatsapp;chat=Nati;textos=me cuentas'" 2; q r6 850 '' contando 1
echo "=== UN MENSAJE EN LURVETA ==="
QUE='mensaje de Lurveta'; ORDEN='nexa escríbele a @mama en Lurveta'; EMPIEZA='panel: dice «A @mama'; SALIO='paso: Enviado a @mama'
q u1 850 espera contando 0; q u2 850 no leyendo 0; q u3 940 '' preguntando 0 40; q u4 940 no preguntando 0; q u5 940 'sí' preguntando 1; q u6 850 '' contando 1
echo "--- FIN DEL 242 ---"
$ADB shell dumpsys activity exit-info $QUIEN | grep -E "reason=" | sed "s/^ */CIERRE /" | cut -c1-260 | head -40; echo "CIERRES de más: $($ADB shell dumpsys activity exit-info $QUIEN | grep "process=$QUIEN reason=" | grep -vcE "USER REQUESTED|PACKAGE UPDATED")"
