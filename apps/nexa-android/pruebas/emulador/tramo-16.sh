# Tramo 16 (0.6.10): la letra del teléfono en grande. Su pedido del 25 de diciembre: «arreglalo y necesito mejoras visuales
# y de contraste para mejorar la legibilidad». Lo que Nexa pinta fuera de la app, con la letra al 130 y al 200 %, sin textos
# cortados, y capturas de la app para mirarlas. (El 15 es de la versión pública.)
letra() { $ADB shell settings put system font_scale "$1" > /dev/null 2>&1; sleep 3; }
md() { gancho "--es mensaje_dia '$1'" "${2:-1}"; }
preparar
OYENTE=com.lurveta.nexa/com.lurveta.nexa.MensajesNexa
$ADB shell cmd notification allow_listener $OYENTE; sleep 3
gancho "--es oido_prueba 1" 1
$ADB logcat -c || true
echo "=== 0.6.10 LETRA GRANDE ==="
for z in 1.3 2.0; do
  letra $z
  $ADB shell input keyevent 3; sleep 2
  # La hoja de borrar un recordatorio, con sus dos botones
  decir 'nexa recuerdame manana a las 3 de la tarde entregar la tarea de calculo' 1
  espera_n 'fin ok' 1 25
  gancho "--es oido 'gracias'" 3
  decir 'nexa borra lo de la tarea de calculo' 1
  espera_n 'panel: hoja «¿Lo borro?»' 1 25; sleep 2
  gancho "--es cortes hoja" 1; foto "e16-hoja-$z"
  gancho "--es boton sí" 4
  gancho "--es oido 'gracias'" 3
  # Quién llama
  gancho "--es wa_prueba 1" 1
  gancho "--es wa_llamada 'id=7;app=business;quien=Mamita'" 1
  espera_n 'panel: pantalla de llamada' 1 20; sleep 2
  gancho "--es cortes llamada" 1; foto "e16-llamada-$z"
  gancho "--es responde 'no'" 4
  # El mensaje del día
  md reiniciar; md hora:7; md desbloqueo 2
  espera_n 'mensaje del día: banner arriba' 1 20; sleep 2
  gancho "--es cortes mensaje" 1; foto "e16-mensaje-$z"
  md cerrar 2
  # La app: el inicio con letra grande y los ajustes
  $ADB shell am force-stop com.lurveta.nexa > /dev/null 2>&1; sleep 2; encender_manos
  $ADB shell am start -W -n com.lurveta.nexa/.MainActivity > /dev/null 2>&1; sleep 7
  foto "e16-app-$z"
  marca "LETRA $z" 'prueba: cortes|panel: hoja|pantalla de llamada|mensaje del día: banner' 40
  $ADB logcat -c || true
  gancho "--es oido_prueba 1" 1
done
letra 1.0
md hora:-1
