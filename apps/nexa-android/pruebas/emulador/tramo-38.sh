# Tramo 38 (0.7.0): con la pantalla apagada y sin un motivo vigente, el micrófono se cierra solo. Un solo candado (PanelNexa, «Oír a
# oscuras») decide para todos los caminos. Veinte vueltas apagando la pantalla en momentos distintos, desde el inicio y desde otra app,
# con y sin una llamada cortada antes; y cada excepción (llamarla ya apagada, una llamada, la emergencia) se acaba.
# El tramo 39 lo repite en la versión pública.
F='panel: se apagó|panel: a oscuras|panel: oye con|panel: escuchando|panel: dice|no abre el micrófono|horizonte está|llamadas:|emergencia:'
prende() { $ADB shell input keyevent 224; sleep 1; $ADB shell wm dismiss-keyguard; sleep 1; gancho "--es oido 'cállate'" 1; $ADB logcat -c || true; }
# ¿Quedó oyendo? Lo dice el estado de la burbuja, pedido con la pantalla apagada
oye_ahora() { gancho "--es horizonte estado" 1; $ADB logcat -d -s ManosNexa | grep -oE 'horizonte está «[a-z]+»' | tail -1; }
# Apaga y se asegura: a veces el Android de prueba se queda prendido
apaga() { local i; for i in 1 2 3; do $ADB shell input keyevent 223; sleep 2; case "$(apagada_ya)" in *Asleep|*Dozing) return ;; esac; done; echo "no se apagó"; }
apagada_ya() { $ADB shell dumpsys power | grep -m1 -oE 'mWakefulness=[A-Za-z]+' | tr -d '\r'; }
vuelta() {   # vuelta N momento lugar
  local cual; if [ "$3" = otra ]; then $ADB shell am start -W -a android.settings.SETTINGS > /dev/null 2>&1 || true; else $ADB shell input keyevent 3; fi; sleep 1
  $ADB logcat -c || true; decir 'nexa apágalo' 0
  case "$2" in ya) ;; medio) sleep 0.7 ;; dice) espera_n 'panel: dice «' 1 20 ;; oye) espera_n 'panel: escuchando' 1 25 ;; oyetarde) espera_n 'panel: escuchando' 1 25; sleep 4 ;; esac
  $ADB shell input keyevent 223; sleep 2; echo "a los 2 segundos $1: $(oye_ahora)"; sleep 6
  echo "vuelta $1 ($3, $2, ${4:-sin llamada}): $(apagada_ya) $(oye_ahora) · motivo: $($ADB logcat -d -s ManosNexa | grep -oE 'oye con la pantalla apagada: .*' | tail -1 | tr -d '\r')"
  prende
}
preparar
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es sos_prueba 1" 1
$ADB shell settings put system screen_off_timeout 600000 || true
$ADB shell locksettings set-disabled true || true
echo "=== EL CANDADO DE OÍR A OSCURAS ==="
prende; n=0
for m in medio dice oye oyetarde; do for l in inicio otra; do n=$((n+1)); vuelta $n $m $l; done; done
# Una llamada que se corta sin contestar, y otra contestada y colgada: nada de eso deja permiso para seguir oyendo después
$ADB emu gsm call 3005550101 || true; sleep 5; $ADB emu gsm cancel 3005550101 || true; sleep 3; prende
for m in medio dice oye; do for l in otra inicio; do n=$((n+1)); vuelta $n $m $l "tras llamada sin contestar"; done; done
$ADB emu gsm call 3005550101 || true; sleep 4; $ADB shell input keyevent KEYCODE_CALL || true; sleep 4; $ADB emu gsm cancel 3005550101 || true; sleep 3; prende
for m in medio dice oye; do for l in otra inicio; do n=$((n+1)); vuelta $n $m $l "tras llamada contestada"; done; done
echo "vueltas: $n"; echo "--- LAS VUELTAS ---"
# Lo que se alcance a decir ya a oscuras se bota: ni se hace ni se envía (con la pregunta abierta, y con un mensaje por salir)
$ADB logcat -c || true; decir 'nexa apágalo' 0; espera_n 'panel: escuchando' 1 25; $ADB shell input keyevent 223; gancho "--es oido 'la música'" 6
marca 'DICHO A OSCURAS' "$F|paso:|fin ok|se descarta" 30; prende
# La llaman con la pantalla ya apagada: ahí sí oye. Si después se enciende y se vuelve a apagar, se acaba
apaga; sleep 1; echo "antes de llamarla: $(apagada_ya)"; $ADB logcat -c || true; decir 'nexa apágalo' 0; espera_n 'panel: escuchando' 1 25; sleep 4
echo "la llaman apagada: $(apagada_ya) $(oye_ahora)"
$ADB shell input keyevent 224; sleep 4; $ADB shell input keyevent 223; sleep 5
echo "la encendió y la apagó: $(apagada_ya) $(oye_ahora)"; marca 'LLAMADA A OSCURAS' "$F" 30; prende
# La emergencia espera el «sí» 45 segundos a oscuras; sin respuesta, el candado cierra el micrófono
gancho "--es sos_contactos ''" 1; $ADB logcat -c || true; decir 'nexa ayuda' 0; espera_n 'panel: escuchando' 1 30; $ADB shell input keyevent 223; sleep 6
echo "la línea, a los 6 segundos: $(apagada_ya) $(oye_ahora)"; sleep 50
echo "la línea, vencida: $(apagada_ya) $(oye_ahora)"; marca 'LA LINEA VENCE' "$F" 30; prende
# Y cerrar la burbuja también borra esa espera: la pregunta que sigue ya no oye a oscuras
decir 'nexa ayuda' 0; espera_n 'panel: escuchando' 1 30; $ADB shell input keyevent 4; sleep 1; gancho "--es oido 'cállate'" 2
decir 'nexa apágalo' 0; espera_n 'panel: dice «¿Qué apago' 1 25; $ADB shell input keyevent 223; sleep 8
echo "tras cerrar la pregunta de ayuda: $(apagada_ya) $(oye_ahora)"; marca 'CERRADA LA BURBUJA' "$F" 30; prende
# La ayuda que se mueve no vence: con el plazo en 6 segundos, una llamada de más de 15 sigue contando, y la pregunta de después oye a oscuras.
# Quieta (nadie contesta esa pregunta y no hay llamada), sí vence: se cierra el micrófono y sigue con lo que toca, no se queda callada
motivo() { gancho "--es motivo 1" 1; $ADB logcat -d -s ManosNexa | grep -oE 'a oscuras: apagada=.*' | tail -1 | tr -d '\r'; }
gancho "--es sos_contactos 'Mamita=3005550101'" 1; gancho "--es sos_duracion 6" 1; gancho "--es sos_vence 6000" 1; $ADB logcat -c || true
decir 'nexa ayuda' 0; espera_n 'emergencia: llamando a Mamita' 1 25; sleep 5; $ADB shell input keyevent 223; sleep 12
echo "ayuda en llamada, a los 17 segundos con plazo de 6: $(apagada_ya) $(motivo)"
$ADB emu gsm cancel 3005550101 || true; $ADB shell input keyevent KEYCODE_ENDCALL || true
espera_n 'panel: escuchando (una respuesta)' 1 25; $ADB shell input keyevent 223; sleep 1
echo "ayuda, pregunta si pudo hablar: $(apagada_ya) $(oye_ahora) $(motivo)"; sleep 9
marca 'LA AYUDA NO VENCE' "$F|a oscuras: " 40
gancho "--es sos_vence 600000" 1; gancho "--es sos_duracion -2" 1; gancho "--es sos_contactos ''" 1; prende
# Sostener la burbuja: oye mientras la sostienen, también a oscuras; al soltarla se cierra, prendida o apagada, haya dicho algo o no
$ADB logcat -c || true; gancho "--es dial sostener" 2; echo "sosteniéndola: $(oye_ahora)"; gancho "--es dial soltar" 5; echo "la soltó sin hablar, prendida: $(apagada_ya) $(oye_ahora)"
gancho "--es dial sostener" 2; apaga; echo "sosteniéndola a oscuras: $(apagada_ya) $(oye_ahora)"; gancho "--es dial soltar" 5; echo "la soltó sin hablar, apagada: $(apagada_ya) $(oye_ahora)"; prende
gancho "--es dial sostener" 2; apaga; gancho "--es dial soltar" 0; gancho "--es oido 'sube el volumen'" 6; echo "lo que dijo sosteniéndola a oscuras: $(apagada_ya) $($ADB logcat -d -s ManosNexa | grep -c 'paso: Subí el volumen') vez"
sleep 12; echo "y después: $(apagada_ya) $(oye_ahora)"; marca 'SOSTENIDA Y SUELTA' "$F|burbuja:|paso:|fin ok" 60; prende
# Una llamada que entra y nadie le contesta a Nexa: pregunta dos veces, dice «La dejo sonando», no la contesta ni la rechaza, y no vuelve a oír
$ADB logcat -c || true; $ADB emu gsm call 3005550101 || true; espera_n 'panel: escuchando (una respuesta)' 1 25; gancho "--es oido ''" 0
espera_n 'panel: escuchando (una respuesta)' 2 25; gancho "--es oido ''" 0; espera_n 'La dejo sonando' 1 15; sleep 9
echo "llamada sin respuesta: $($ADB shell dumpsys telephony.registry | grep -m1 mCallState | tr -d ' \r') $(oye_ahora) · oyó $($ADB logcat -d -s ManosNexa | grep -c 'panel: escuchando') veces"
$ADB emu gsm cancel 3005550101 || true; marca 'LA DEJA SONANDO' "$F" 30
