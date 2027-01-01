# Tramo 205 (pruebas independientes de la 0.7.2): en «¿A o B?», la segunda opción contesta a la primera; pegada a la voz de Nexa sigue siendo su eco. Con la primera opción, el «no» y lo que mandaría algo, como contrarios.
# Contactos inventados, dos WhatsApp de mentira y todo simulado.
PERMISOS="SEND_SMS ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION"; preparar; . "$DIR/frases-comun.sh"; contactos9
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es rec_limpia 1" 1
P='paso:|fin ok|panel: |conversación:|recordatorios:|mirar:|mensajes: '
R() { timeout 10 $ADB logcat -d -s ManosNexa; }
hay() { R | grep -c "$1"; }
limpia() { gancho "--es oido 'cállate'" 2; gancho "--es olvida_camara si" 1; gancho "--es rec_limpia 1" 1; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; }
detalle() { R | grep -E "$P" | sed -E 's/^(.{18}).*ManosNexa: /  \1 /' | cut -c1-240 | tail -26; echo "@@ fin $1"; }
# elige ID 'orden' 'la pregunta' 'lo que contesta' 'lo que tiene que pasar' [eco: primero llega pegada a su voz]
elige() {
  limpia; echo "@@ $1 «$2» → «$4» ${6:-}"; decir "nexa $2" 1; espera_n "$3" 1 30; oye_ya 24; sleep 1; local antes=0
  if [ "$6" = eco ]; then gancho "--es oido_eco '$4'" 5; antes=$(hay "$5"); oye_ya 10; fi
  gancho "--es oido '$4'" 1; espera_n "$5" 1 14; sleep 2
  echo "$1 cuenta: preguntó $(hay "$3"), con el eco pasó $antes, a la primera $(hay "$5"), ecos $(hay 'eco de su propia voz')"; detalle "$1"
}
CAM='panel: dice «¿Miro por la cámara o la pantalla'; HORA='de la mañana o de la noche'; MODO='en carro o en bus'; CADA='cada semana o cada mes'; WA='por WhatsApp o por WhatsApp Business'
echo "=== LA SEGUNDA OPCIÓN ==="
elige b1 'qué es esto' "$CAM" 'la pantalla' 'paso: \(En la pantalla\|Estás en\|Veo\|Es \|La pantalla\|.*pantalla\)'
elige b2 'recuérdame mañana llamar al banco a las nueve' "$HORA" 'de la noche' 'dice «.*9:00 de la noche'
elige b3 'recuérdame mañana regar las matas a las diez' "$HORA" 'la noche' 'dice «.*10:00 de la noche'
elige b4 'cómo llego a la terminal de Bogotá' "$MODO" 'en bus' 'dice «.*\(bus\|Maps\|mapa\|ruta\)'
elige b5 'recuérdame siempre regar las matas' "$CADA" 'cada mes' 'dice «.*\(cada mes\|todos los meses\|Qué día\)'
echo "=== PEGADA A SU VOZ ES EL ECO, Y REPETIDA VALE ==="
elige e1 'qué es esto' "$CAM" 'la pantalla' 'paso: \(En la pantalla\|Estás en\|Veo\|Es \|La pantalla\|.*pantalla\)' eco
elige e2 'recuérdame mañana llamar al banco a las nueve' "$HORA" 'de la noche' 'dice «.*9:00 de la noche' eco
echo "=== LA PRIMERA, Y EL NO ==="
elige a1 'recuérdame mañana llamar al banco a las nueve' "$HORA" 'de la mañana' 'dice «.*9:00 de la mañana'
elige n1 'recuérdame mañana llamar al banco a las nueve' "$HORA" 'no' 'dice «\(Listo, no\|Bueno\|Está bien\|No \|Entonces\)'
echo "=== POR WHATSAPP O POR BUSINESS ==="
bash "$DIR/wa-dos.sh" "$RUNNER_TEMP" com.whatsapp WhatsApp wa1 | tail -1; bash "$DIR/wa-dos.sh" "$RUNNER_TEMP" com.whatsapp.w4b "WhatsApp Business" wa2 | tail -1
for a in wa1 wa2; do $ADB install -r -g "$RUNNER_TEMP/$a.apk" | tail -1; done; sleep 4
elige w1 'escríbele a Nati que ya voy' "$WA" 'por Business' 'dice «A Nati, por WhatsApp Business'
elige w2 'escríbele a mamita que ya voy' "$WA" 'el Business' 'dice «A Mamita, por WhatsApp Business' eco
elige w3 'escríbele a Pedro Ruiz que ya voy' "$WA" 'por WhatsApp' 'dice «A Pedro Ruiz, por WhatsApp: '
gancho "--es oido 'espera'" 3
echo "--- FIN DEL 205 ---"
# La razón de cada cierre de Nexa: un bloqueo o falta de memoria no deja excepción. Los que pide la propia prueba salen como USER REQUESTED
$ADB shell dumpsys activity exit-info $QUIEN | grep -E "reason=" | sed "s/^ */CIERRE /" | cut -c1-260 | head -40; echo "CIERRES de más: $($ADB shell dumpsys activity exit-info $QUIEN | grep "process=$QUIEN reason=" | grep -vcE "USER REQUESTED|PACKAGE UPDATED")"
