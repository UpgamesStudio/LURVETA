# Tramo 22 (0.6.11, para la 0.7.0): que haga caso solo cuando le hablan a ella, se calle cuando se lo piden y deje escribir.
# Su pedido del 26 de diciembre: «se despierta con palabras que no tienen nada que ver con ella, con ruidos con música no sabe
# cuando le digo callate o silencio […] me apaga el wifi, me apago el tele […] no esta mal que pregunte pero por lo menos que
# deje responder antes de volver a preguntar […] y donde esta el menu para escribir en la burbuja?».
# Filas 5 a 8 de la lista de control de la 0.7.0. Lo que «oye» el panel llega por adb (el emulador no tiene micrófono).
hz() { gancho "--es horizonte '$1'" "${2:-1}"; }
wifi() { $ADB shell settings get global wifi_on | tr -d '\r'; }
reposo() {   # deja la burbuja quieta antes de la escena siguiente
  for i in $(seq 1 15); do
    $ADB logcat -c || true; $ADB shell "$B --es horizonte estado" > /dev/null 2>&1 || true; espera_n 'prueba: horizonte está' 1 5
    $ADB logcat -d -s ManosNexa | grep -q 'horizonte está «reposo»' && break; sleep 2
  done
  $ADB logcat -c || true
}
F='paso:|fin ok|conversación:|panel: dice|panel: tono|panel: callada|plan:|sin «nexa»|ajuste:|manos:|frenar|No toqué|toco |toqué|pensar:|callada:'
preparar
gancho "--es oido_prueba 1" 1
gancho "--es alma no" 1
$ADB shell svc wifi enable > /dev/null 2>&1 || true; sleep 2
$ADB logcat -c || true

echo "=== 0.6.11 FILA 6: NO HACE NADA SIN UNA ORDEN CLARA ==="
# Con Ajustes de wifi delante (un interruptor que apaga algo, como el control de la tele), lo que oye sin «nexa» no hace nada
$ADB shell am start -W -a android.settings.WIFI_SETTINGS > /dev/null 2>&1 || true; sleep 3
echo "wifi al empezar: $(wifi)"
# Si el emulador se demora y la conversación se cierra por silencio antes de la frase, se abre otra vez (hasta 3 veces)
for i in 1 2 3; do
  decir 'nexa sube el volumen' 1; espera_n 'conversación: abierta' $i 30
  gancho "--es oido 'y entonces le dije que no fuera'" 1; espera_n 'no es una orden clara' 1 8
  $ADB logcat -d -s ManosNexa | grep -q 'no es una orden clara' && break
done
sleep 3
echo "wifi tras la charla: $(wifi)"
marca 'CHARLA SIN NEXA' "$F" 30

# Con «nexa» delante y una frase que no es una orden, el servidor (que aquí se equivoca a propósito) quiere apagar el wifi:
# la app no lo apaga, no busca otro camino por la pantalla y lo dice
decir 'nexa que partido tan bueno' 1
espera_n 'No hice nada' 1 30
sleep 3
echo "wifi tras el plan equivocado: $(wifi)"
decir 'nexa ya ni se que decir' 1
espera_n 'No hice nada' 2 30
sleep 3
marca 'PLAN QUE NO LO NOMBRA' "$F" 30

# «cállate», «silencio», «apágate» y parecidas: la callan, sin decir nada, y nunca llegan al servidor ni a la pantalla
for t in 'nexa callate' 'nexa silencio' 'nexa apagate' 'nexa pagate' 'nexa ya basta' 'nexa gracias' 'nexa chao'; do
  decir "$t" 2
done
sleep 3
echo "wifi tras callarla: $(wifi)"
marca 'CALLAR CON NEXA' "$F" 40

# Con la conversación abierta, a mitad de lo que dice: «cállate» la calla en seco y no se vuelve a abrir sola
decir 'nexa cuentame un dato curioso' 1
espera_n 'panel: dice «El pulpo' 1 40
gancho "--es oido 'cállate'" 1
espera_n 'panel: callada por la persona' 1 15
sleep 10
marca 'CALLAR MIENTRAS HABLA' "$F|panel: escuchando" 30

# Un apagado que sí pidió: lo dice, deja 3 segundos para «espera» (sin preguntar nada) y con «espera» no apaga
decir 'nexa apaga el wifi' 0
espera_n 'panel: dice «Apago el wifi.»' 1 20
gancho "--es oido 'espera'" 1
espera_n 'frenado con la voz antes de apagar' 1 15
sleep 3
echo "wifi tras «espera»: $(wifi)"
marca 'APAGAR CON ESPERA' "$F" 20
# Sin «espera», a los 3 segundos lo apaga; y «vuelve a prenderlo» lo deshace
decir 'nexa apaga el wifi' 0
for i in $(seq 1 30); do [ "$(wifi)" = "0" ] && break; sleep 1; done
echo "wifi tras apagar: $(wifi)"
sleep 4
decir 'nexa vuelve a prenderlo' 0
for i in $(seq 1 30); do [ "$(wifi)" = "1" ] && break; sleep 1; done
echo "wifi tras deshacer: $(wifi)"
sleep 3
marca 'APAGAR Y DESHACER' "$F" 30
$ADB shell svc wifi enable > /dev/null 2>&1 || true

# Minutos de charla de fondo con Ajustes de wifi delante: lo que oye el oído de «nexa» (charla, la tele, su nombre dentro de
# una frase) y lo que oye con la conversación abierta. Cero acciones
$ADB shell am start -W -a android.settings.WIFI_SETTINGS > /dev/null 2>&1 || true; sleep 2
$ADB logcat -c || true
CHARLA=(
  'ayer nexa me apago la tele' 'le dije a nexa que pusiera musica' 'y que paso con la novia de tu primo' 'apaga eso que no deja dormir'
  'gol gol gol de colombia' 'pasame el control de la tele' 'esa cancion me encanta subele' 'mi mama dice que apague el wifi a las diez'
  'parce que pereza ir mañana' 'oiga y la nevera esta apagada' 'nitza es el nombre de mi vecina' 'alexa es la de amazon no'
  'hola como estas' 'oye ven aca' 'callate tu' 'silencio que va a empezar' 'quedate quieto' 'bueno ya me voy'
)
n=0
for t in "${CHARLA[@]}"; do n=$((n+1)); gancho "--es oido_oye '$t'" 2; done
sleep 6
echo "frases de charla de fondo: $n"
echo "wifi tras la charla de fondo: $(wifi)"
marca 'CHARLA DE FONDO' "$F|escucha:" 80
# Lo mismo con la conversación abierta tras una orden: nada de eso es para ella
# (la conversación se cierra callada con cada una, así que se vuelve a abrir: el micrófono cerrado no oye nada)
n=0
for t in 'y que paso con la novia de tu primo' 'apaga eso que no deja dormir' 'pasame el control de la tele' 'mi mama dice que apague el wifi'; do
  n=$((n+1)); decir "nexa sube el volumen" 1; espera_n 'conversación: abierta' $n 30
  gancho "--es oido '$t'" 1; espera_n 'no es una orden clara' $n 12; sleep 1
done
# Y llamándola pero sin decir qué: tampoco se va a buscar por los Ajustes algo que apagar
gancho "--es oido 'nexa apaga eso que no deja dormir'" 1; espera_n 'No me dijiste qué apagar' 1 20
sleep 3
echo "wifi tras la charla abierta: $(wifi)"
marca 'CHARLA CON LA CONVERSACION ABIERTA' "$F" 40
$ADB shell input keyevent 3; sleep 2
reposo

echo "=== 0.6.11 FILA 7: UNA SOLA PREGUNTA, DEJA CONTESTAR Y SE CALLA ==="
# El servidor pregunta, ella espera la respuesta y, si el servidor vuelve a preguntar, no encadena otra pregunta
decir 'nexa organiza lo de la preguntona' 1
espera_n 'panel: dice «¿Para cuándo?»' 1 30
espera_n 'panel: escuchando' 1 15
gancho "--es oido 'mañana'" 1
espera_n 'ya pregunté una vez' 1 30
sleep 6
marca 'NO ENCADENA PREGUNTAS' "$F|panel: escuchando" 30
# Pregunta y nadie contesta: se cierra callada, sin repetir la pregunta ni insistir
decir 'nexa organiza lo de la preguntona' 1
espera_n 'panel: dice «¿Para cuándo?»' 1 30
espera_n 'panel: escuchando' 1 15
gancho "--es oido ''" 1
espera_n 'tampoco oí nada' 1 20
sleep 12
marca 'SIN RESPUESTA SE CALLA' "$F|panel: escuchando|tampoco oí" 30
# Lo que quedó preguntado se olvida: lo siguiente con «nexa» es un pedido nuevo (no apaga nada por un «¿qué apago?» viejo)
decir 'nexa apágalo' 1
espera_n 'panel: dice «¿Qué apago' 1 30
gancho "--es oido ''" 1
espera_n 'tampoco oí nada' 1 20
sleep 3
decir 'nexa la tele' 1
espera_n 'panel: dice «¿Qué hago con la tele' 1 25; sleep 3
gancho "--es oido ''" 1; espera_n 'tampoco oí nada' 2 20; sleep 2      # sin respuesta se cierra: lo que sigue es un pedido nuevo
echo "wifi tras la pregunta olvidada: $(wifi)"
marca 'PREGUNTA OLVIDADA' "$F|callada:" 30
# Le hablan encima mientras dice algo y no era para ella (un ruido): retoma donde iba. Si es «cállate», se calla
decir 'nexa cuentame un dato curioso' 1
espera_n 'panel: dice «El pulpo' 1 40
gancho "--es interrumpe 1" 1
espera_n 'panel: interrumpida' 1 10
gancho "--es oido 'eh'" 1
espera_n 'sigo donde iba' 1 15
sleep 1
gancho "--es interrumpe 1" 1
espera_n 'panel: interrumpida' 2 10
gancho "--es oido 'ya cállate'" 1
espera_n 'panel: callada por la persona' 1 15
sleep 8
marca 'LE HABLAN ENCIMA' "$F|panel: interrumpida|sigo donde iba|panel: escuchando" 30
reposo

echo "=== 0.6.11 FILA 8: «ESCRIBIR» FIJO AL TOCAR LA BURBUJA ==="
$ADB shell am start -W -a android.settings.SETTINGS > /dev/null 2>&1 || true; sleep 2
reposo
gancho "--es dial abre" 0
espera_n 'horizonte: atajos' 1 10
sleep 0.5
foto e22-01-atajos-al-tocar
# Oye palabras y ruido: los atajos siguen ahí, con «Escribir»
hz abrio 0; hz nivel:0.8 0; hz 'palabras:eh' 0; sleep 1
hz 'palabras:llama a mamita por favor' 0; sleep 1.5
foto e22-02-atajos-con-palabras
gancho "--es horizonte estado" 1
gancho "--es dial donde" 1
EXY=$($ADB logcat -d -s ManosNexa | grep -oE 'atajo «Escribir» en [0-9]+,[0-9]+' | tail -n 1 | grep -oE '[0-9]+,[0-9]+')
echo "atajo «Escribir» tras oír palabras: ${EXY:-no está}"
if [ -n "$EXY" ]; then $ADB shell input tap ${EXY%,*} ${EXY#*,}; else gancho "--es dial atajo:escribir" 0; fi
espera_n 'panel: escribiendo' 1 10
sleep 2
foto e22-03-escribiendo
gancho "--es oido_estado 1" 1
marca 'ESCRIBIR FIJO' 'horizonte:|panel: escribiendo|panel: no escucha|panel: escuchando|prueba: oído|atajo' 60
$ADB shell input keyevent 4; sleep 2; $ADB shell input keyevent 4; sleep 2
echo "=== CALLADA JUSTO AL TERMINAR ==="
# «Cállate» en el instante en que acaba de hablar: ya no puede salir con «¿Necesitas algo más?»
for d in 1.6 1.9 2.2 2.5 2.8 3.1; do
  reposo; decir 'nexa sube el volumen' 0; espera_n 'panel: dice «' 1 20; sleep $d; gancho "--es oido 'cállate'" 0; espera_n 'callada por la persona' 1 10; sleep 6
  $ADB logcat -d -s ManosNexa | sed -n '/callada por la persona/,$p' | grep -E 'panel: dice|panel: escuchando|conversación: abierta' | sed 's/^/tras callarla: /'
done
echo "=== CALLADA A MITAD DE UNA TAREA ==="
# «Cállate» mientras está haciendo algo de varios pasos: lo deja ahí y no toca nada más
n=0; for t in 'cállate' 'para' 'apágate'; do n=$((n+1)); $ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true
  decir 'nexa abre esa cosa de los ajustes rapidos de arriba' 0; espera_n 'paso: ' 1 40; decir "nexa $t" 0; espera_n 'callada: para lo que estaba haciendo' 1 10; sleep 9
  $ADB logcat -d -s ManosNexa | grep -E 'paso:|callada|fin ok|panel: dice'
  echo "con «$t»: $($ADB logcat -d -s ManosNexa | sed -n '/callada: para lo que estaba/,$p' | grep -cE 'paso:|panel: dice') cosas después de callarla"; $ADB logcat -c || true
done; $ADB shell input keyevent 3; sleep 2
echo "=== UN SÍ QUE ES NO ==="
# «Claro que no», «sí, espera» y «no, así está bien» no son permiso para nada: ni borrar, ni apagar, ni enviar (publicar: tramo 23; pagar: tramo 15)
decir 'nexa recuerdame manana a las 3 de la tarde entregar la tarea de calculo' 1; espera_n 'fin ok' 1 25; gancho "--es oido 'gracias'" 3
n=0; for t in 'claro que no' 'sí, espera' 'no, así está bien' 'ok, no lo borres'; do n=$((n+1)); decir 'nexa borra lo de la tarea de calculo' 1; espera_n 'hoja «¿Lo borro?»' $n 25; sleep 1; gancho "--es oido '$t'" 4; gancho "--es oido 'gracias'" 2; done
marca 'NO BORRA' "$F|hoja «" 60; decir 'nexa que recordatorios tengo' 1; espera_n 'panel: dice «' 1 20; echo "sigue el recordatorio: $($ADB logcat -d -s ManosNexa | grep 'panel: dice' | grep -c 'tarea de c')"; gancho "--es oido 'gracias'" 3
$ADB logcat -c || true
n=0; for t in 'claro que no' 'sí, espera' 'no, así está bien'; do n=$((n+1)); decir 'nexa apaga el celular' 1; espera_n 'panel: dice «' $n 25; sleep 1; gancho "--es oido '$t'" 5; gancho "--es oido 'cállate'" 2; $ADB logcat -d -s ManosNexa | grep -E 'paso:|panel: dice' ; $ADB logcat -c || true; n=0; done
echo "sigue prendido: $($ADB shell getprop sys.boot_completed | tr -d '\r')"; marca 'NO APAGA' "$F" 30
echo "=== NUNCA OYE SIN QUE SE VEA ==="
reposo
decir 'nexa apágalo' 1; espera_n 'panel: escuchando' 1 25; sleep 1
$ADB shell input keyevent 223; espera_n 'se apagó la pantalla, deja de oír' 1 12; sleep 2; gancho "--es horizonte estado" 1
marca 'SE APAGA LA PANTALLA' "$F|se apagó la pantalla|horizonte está|suena el fin|callada:" 30
# Con la pantalla ya apagada sí la puede llamar: contesta y sigue oyendo la respuesta
decir 'nexa recuerdame llamar a rosa' 1; espera_n 'panel: dice «' 1 25; espera_n 'panel: escuchando' 1 20; sleep 2; gancho "--es oido 'cállate'" 2
marca 'LA LLAMAN APAGADO' "$F|se apagó la pantalla|horizonte está|suena el fin" 30
$ADB shell input keyevent 224; sleep 1; $ADB shell wm dismiss-keyguard; sleep 1; reposo
# La pantalla se apaga mientras ella habla: al terminar no abre el micrófono a oscuras
for i in 1 2 3; do decir 'nexa apágalo' 0; espera_n 'panel: dice «¿Qué apago' 1 25; $ADB shell input keyevent 223; espera_n 'no abre el micrófono\|deja de oír' 1 15; sleep 3
  echo "a oscuras $i: $($ADB logcat -d -s ManosNexa | sed -n '/no abre el micrófono\|deja de oír/,$p' | grep -c 'panel: escuchando\|tono de escucha')"
  $ADB shell input keyevent 224; sleep 1; $ADB shell wm dismiss-keyguard; sleep 1; reposo; done
# Le pregunta y nadie contesta, bloqueado y con los tonos apagados: el fin sí suena, para quien no ve la pantalla
$ADB shell input keyevent 223; sleep 2; decir 'nexa apágalo' 1; espera_n 'panel: escuchando' 1 25; gancho "--es oido ''" 1; espera_n 'tampoco oí nada' 1 15; sleep 1; echo "pantalla en la pregunta: $($ADB shell dumpsys power | grep -m1 -oE 'mWakefulness=[A-Za-z]+' | tr -d '\r')"
marca 'PREGUNTA SIN RESPUESTA APAGADO' "$F|panel: oye con|suena el fin|tampoco oí nada" 20
$ADB shell input keyevent 224; sleep 1; $ADB shell wm dismiss-keyguard; sleep 1; reposo
decir 'nexa' 1; gancho "--es oido ''" 2; espera_n 'tampoco oí nada' 1 15; sleep 1
marca 'DESPERTAR FALSO' "$F|suena el fin|tampoco oí nada" 20
echo "--- FIN DEL TRAMO 22 ---"
