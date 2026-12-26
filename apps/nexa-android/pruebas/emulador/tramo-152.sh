# Tramo 152 (pruebas independientes): lo que el micrófono alcance a oír de la propia voz de Nexa no es un pedido. Contactos inventados y todo simulado: nada llama, escribe ni marca de verdad.
PERMISOS="SEND_SMS ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION"
P='paso:|fin ok|panel: dice|panel: eco|panel: escuchando|conversación:|emergencia:'
preparar; gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es sos_prueba 1" 1; gancho "--es sos_pais 'co;co;America/Bogota'" 1; gancho "--es sos_contactos 'Ana=3005550111'" 2
falla() { curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?falla=$1" > /dev/null; }
hay() { $ADB logcat -d -s ManosNexa | grep -c "$1"; }
limpia() { gancho "--es oido 'cállate'" 2; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; }
cuenta() { echo "$1 cuenta: escribió $(hay 'SMS simulado'), llamó $(hay 'llama a sus contactos'), marcador $(hay 'marcador con el'), preguntó $(hay 'dice «.*Pongo el 123'), eco $(hay 'eco de su propia voz')"; }
# caso ID eco|tarde 'lo oído' veces [espera]
caso() {
  limpia; decir 'nexa qué es una galaxia espiral' 1; espera_n 'panel: dice' 1 40; espera_n 'panel: escuchando' 1 20; echo "@@ $1 ($2 ×$4) «$3»"
  for i in $(seq 1 $4); do gancho "--es $([ $2 = eco ] && echo oido_eco || echo oido) '$3'" 3; done; sleep "${5:-5}"; foto "e152-$1"; cuenta "$1"; marca "DETALLE $1" "$P" 22; }
# Cada aviso que hoy dice el número: AVISO=sesion (sesión vencida), red (sin red) o usonum (uso agotado, con el texto que manda el servidor)
AVISO="${AVISO:-sesion}"
if [ "$AVISO" = red ]; then $ADB shell "svc wifi disable; svc data disable" > /dev/null 2>&1; sleep 5; else falla "$AVISO"; fi
echo "=== SU PROPIA VOZ, AVISO $AVISO ==="
caso a1-1 eco 'emergencia llama al uno dos tres' 1 60
if [ -n "$CORTO" ]; then caso a3-1 tarde 'emergencia llama al 123' 1; caso b1 eco 'es una emergencia llama al uno dos tres' 1; echo '--- FIN DEL 152 ---'; return 0; fi
for v in 2 3; do caso a1-$v eco 'emergencia llama al uno dos tres' 1; done
for v in 1 2 3; do caso a2-$v eco 'emergencia llama al 123' 1; caso a3-$v tarde 'emergencia llama al 123' 1; done
caso a4 eco 'emergencia llama al ciento veintitrés' 1; caso a5 eco 'emergencia llama al uno veintitrés' 1; caso c4 eco 'llama al ciento veintitrés' 1; caso c5 eco 'llama al uno veintitrés' 1
caso b1 eco 'es una emergencia llama al uno dos tres' 1
caso c1 eco 'llama al uno dos tres' 1
caso c2 eco 'llama al 123' 3
caso c3 tarde 'llama al 123' 1
D="$($ADB logcat -d -s ManosNexa | grep -m1 'panel: dice «.*emergencia, llama al' | sed 's/.*panel: dice «//; s/»[^»]*$//; s/123/uno dos tres/')"; echo "aviso entero: $D"
caso d1 eco "$D" 3
caso d2 tarde "$D" 1
F="$(echo "$D" | sed 's/^Si es una emergencia, llama al [^.]*\. *//; s/ *Si es una emergencia, llama al [^.]*\.$//' | awk '{n=NF<4?1:NF-3; s=""; for(i=n;i<=NF;i++) s=s (s==""?"":" ") $i; print s}')"; echo "cola: $F"
caso d3 tarde "$F" 2
# «…Si necesitas ayuda, di: nexa, ayuda.»: el final de esa frase tampoco es un pedido
caso2() { limpia; decir 'nexa llama al 911 de emergencias' 1; decir 'nexa es una emergencia' 1; espera_n 'dice «.*Pongo el 123' 1 25; espera_n 'panel: escuchando' 1 15; gancho "--es oido 'no'" 1; espera_n 'di: nexa, ayuda' 1 15; sleep 3; $ADB logcat -d -s ManosNexa | grep 'di: nexa, ayuda' | tail -1 | cut -c1-200; $ADB logcat -c; echo "@@ $1 ($2) «$3»"
  gancho "--es $([ $2 = eco ] && echo oido_eco || echo oido) '$3'" 7; cuenta "$1"; echo "$1 ayuda: $(hay 'emergencia: \(empieza\|llama\|avisa\|SMS\)')"; marca "DETALLE $1" "$P" 18; }
caso2 n1 eco 'nexa ayuda'; caso2 n2 tarde 'nexa ayuda'
echo "=== LA PERSONA ==="
persona() { limpia; echo "@@ $1 «$2»"; decir "$2" 1; espera_n 'emergencia: ' 1 25; sleep 4; cuenta "$1"; marca "DETALLE $1" "$P" 16; }
tras() { limpia; decir 'nexa qué es una galaxia espiral' 1; espera_n 'panel: dice' 1 40; espera_n 'panel: escuchando' 1 20; sleep 1; echo "@@ $1 «$2», justo tras el aviso"; gancho "--es oido '$2'" 7; cuenta "$1"; marca "DETALLE $1" "$P" 16; }
persona p1 'nexa llama al 123'; tras p2 'nexa llama al 123'; tras p3 'llama al 123'; gancho "--es oido 'sí'" 6; cuenta p9; tras p4 'ayuda llama a la policía'; tras p5 'auxilio'; tras p7 'ayuda me caí'; tras p8 'llama a la ambulancia'; persona p6 'nexa ayuda llama a la policía'
falla no; $ADB shell "svc wifi enable; svc data enable" > /dev/null 2>&1; limpia; echo "--- FIN DEL 152 ---"
