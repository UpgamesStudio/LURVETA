# Tramo 13 (0.6.8): el mensaje del día. Su pedido del 25 de diciembre: «al despertar te encuentres un mensaje especial!
# "nunca te rindas" "tu puedes" "el mundo es tuyo" etc. frases reconocidas, profundas, psicologicas, filosofas, etc. que
# aparezca un baner tipo gitget», y «Sí, en voz alta». Se finge la hora y el desbloqueo con el gancho de prueba.
md() { gancho "--es mensaje_dia '$1'" "${2:-1}"; }
preparar
gancho "--es oido_prueba 1" 1
$ADB shell cmd uimode night no > /dev/null 2>&1 || true
$ADB shell am start -W -a android.settings.SETTINGS > /dev/null 2>&1 || true; sleep 3
$ADB logcat -c || true
echo "=== 0.6.8 MENSAJE DEL DIA ==="

# 1. Primer desbloqueo de la mañana (7 a. m.): sale arriba, sobre la app abierta, y lo dice en voz alta
md reiniciar; md hora:7
md desbloqueo 2
espera_n 'mensaje del día: banner arriba' 1 20
espera_n 'panel: dice «Tu mensaje de hoy' 1 20
sleep 2                                         # que termine de aparecer (entra con un fundido)
foto e13-01-mensaje-del-dia-oscuro              # para ponerla junto a la lámina 5
md estado
marca 'AL DESBLOQUEAR' 'mensaje del día|panel:|prueba:|conversación' 30

# 2. Se cierra con un toque en la X: se calla y no abre «Te escucho»
md cerrar 2
md estado
marca 'CERRADO' 'mensaje del día|panel:|prueba:|conversación|escucha' 30

# 3. Otro desbloqueo el mismo día: no sale otra vez
md desbloqueo 4
md estado
marca 'MISMO DIA' 'mensaje del día|panel: dice|prueba:' 30

# 4. Por la tarde (3 p. m.) o de madrugada (3 a. m.) no sale
md reiniciar; md hora:15; md desbloqueo 4
md hora:3; md desbloqueo 4
md estado
marca 'FUERA DE LA MANANA' 'mensaje del día|panel: dice|prueba:' 30

# 5. En «no molestar»: solo se ve, no lo dice. Y se cierra deslizándolo hacia un lado
$ADB shell cmd uimode night yes > /dev/null 2>&1 || true; sleep 2
$ADB shell cmd notification set_dnd on > /dev/null 2>&1 || true; sleep 1
md reiniciar; md hora:8; md desbloqueo 2
espera_n 'mensaje del día: banner arriba' 1 20
sleep 2
foto e13-02-mensaje-del-dia-claro
W=$($ADB shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1); AN=${W%x*}; AL=${W#*x}
$ADB shell input swipe $((AN/3)) $((AL*230/844)) $((AN-20)) $((AL*230/844)) 220; sleep 2
md estado
$ADB shell cmd notification set_dnd off > /dev/null 2>&1 || true
$ADB shell cmd uimode night no > /dev/null 2>&1 || true
marca 'NO MOLESTAR Y DESLIZAR' 'mensaje del día|panel: dice|prueba:' 30

# 6. Encima de un banco no sale (para esta prueba, Ajustes cuenta como banco), y sale en el siguiente desbloqueo
$ADB shell am start -W -a android.settings.SETTINGS > /dev/null 2>&1 || true; sleep 3
gancho "--es vetada_prueba com.android.settings" 1
echo "delante, antes del desbloqueo: $($ADB shell dumpsys activity activities | grep -m1 topResumedActivity)"
md reiniciar; md hora:9; md desbloqueo 4
gancho "--es vetada_prueba ''" 1
$ADB shell input keyevent 3; sleep 2
md desbloqueo 2
espera_n 'mensaje del día: banner arriba' 1 20
md cerrar 2
marca 'BANCO' 'mensaje del día|panel: dice|prueba:' 30

# 7. «Nexa, ¿cuál es el mensaje de hoy?»: lo muestra otra vez y lo dice
decir 'nexa cuál es el mensaje de hoy' 2
espera_n 'panel: dice «Tu mensaje de hoy' 1 25
md estado
md cerrar 2
marca 'CUAL ES EL MENSAJE' 'mensaje del día|panel: dice|prueba:|paso:|fin ok' 30
md hora:-1
