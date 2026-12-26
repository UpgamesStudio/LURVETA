# Tramo 17 (0.6.10): la letra del teléfono en grande. Su pedido del 25 de diciembre: «arreglalo y necesito mejoras visuales
# y de contraste para mejorar la legibilidad». Lo que Nexa pinta fuera de la app, con la letra al 130 y al 200 %, sin textos
# cortados, y capturas de la app para mirarlas. (El 15 y el 16 son de la 0.7.)
# Después, «Lectura clara» (su «Haz Lectura clara» de las 5:24 PM): sola con el alto contraste del teléfono, hablando,
# desde Ajustes, y las mismas hojas con el mayor contraste y la letra elegida, para ponerlas junto a las láminas.
letra() { $ADB shell settings put system font_scale "$1" > /dev/null 2>&1; sleep 3; }
# La página de la app: el Android de prueba la captura en negro, así que se dibuja desde adentro
webfoto() { gancho "--es web_foto $1" 4; $ADB pull "/sdcard/Android/data/com.lurveta.nexa/files/$1.png" "$S/$1.png" > /dev/null 2>&1 || echo "sin foto de la página: $1"; }
# Sin internet mientras se mira la app: su página habla con el servidor de verdad y ahí la sesión de prueba no existe (la
# sacaría a la pantalla de entrar). Sin red se queda dentro, con la sesión de prueba
red() { $ADB shell "svc wifi $1; svc data $1" > /dev/null 2>&1; sleep 3; }
sesion() { $ADB shell "$B --es api http://10.0.2.2:8787 --es token prueba --es usuario prueba" > /dev/null 2>&1; sleep 2; }
hz() { gancho "--es horizonte '$1'" "${2:-1}"; }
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
  gancho "--es cortes hoja" 1; foto "e17-hoja-$z"
  gancho "--es boton sí" 4
  gancho "--es oido 'gracias'" 3
  # Quién llama
  gancho "--es wa_prueba 1" 1
  gancho "--es wa_llamada 'id=7;app=business;quien=Mamita'" 1
  espera_n 'panel: pantalla de llamada' 1 20; sleep 2
  gancho "--es cortes llamada" 1; foto "e17-llamada-$z"
  gancho "--es responde 'no'" 4
  # El mensaje del día
  md reiniciar; md hora:7; md desbloqueo 2
  espera_n 'mensaje del día: banner arriba' 1 20; sleep 2
  gancho "--es cortes mensaje" 1; foto "e17-mensaje-$z"
  md cerrar 2
  # La app: el inicio con letra grande y los ajustes
  red disable; $ADB shell am force-stop com.lurveta.nexa > /dev/null 2>&1; sleep 2; encender_manos; sesion
  $ADB shell am start -W -n com.lurveta.nexa/.MainActivity > /dev/null 2>&1; sleep 20
  webfoto "e17-app-$z"
  echo "la página de la app: $($ADB shell dumpsys activity top 2>/dev/null | grep -m1 -E 'ACTIVITY com.lurveta' | tr -d '\r') · WebView $($ADB shell dumpsys webviewupdate 2>/dev/null | grep -m1 'Current WebView' | tr -d '\r')"
  $ADB logcat -d 2>/dev/null | grep -iE "Capacitor|chromium|cr_[A-Z]|WebView|AndroidRuntime" | grep -viE "nexa-prueba|token" | tail -n 25 | cut -c1-260
  red enable
  marca "LETRA $z" 'prueba: cortes|paso:|fin ok|panel: dice|recordatorios:|panel: hoja|pantalla de llamada|mensaje del día: banner' 70
  $ADB logcat -c || true
  gancho "--es oido_prueba 1" 1
done
letra 1.0
md hora:-1

# ── Lectura clara ──
gancho "--es lectura sin" 1; $ADB logcat -c || true
$ADB shell settings put secure high_text_contrast_enabled 1; sleep 4
gancho "--es lectura estado" 1
$ADB shell settings put secure high_text_contrast_enabled 0; sleep 4
gancho "--es lectura estado" 1
marca "CONTRASTE DEL TELÉFONO" 'lectura' 20
gancho "--es oido_prueba 1" 1
decir 'nexa no veo bien' 1; espera_n 'fin ok' 1 25; gancho "--es lectura estado" 1
gancho "--es oido 'más grande'" 1; espera_n 'fin ok' 2 25; gancho "--es lectura estado" 1
gancho "--es oido 'gracias'" 3
marca "NO VEO BIEN" 'lectura|paso:|fin ok' 40
decir 'nexa ponme la letra normal' 1; espera_n 'fin ok' 1 25; gancho "--es lectura estado" 1
decir 'nexa quita la lectura clara' 1; espera_n 'fin ok' 2 25; gancho "--es lectura estado" 1
gancho "--es oido 'gracias'" 3
marca "LECTURA APAGADA" 'lectura|paso:|fin ok' 40
# La letra del teléfono y el tamaño de Ajustes: lo de las láminas (normal, Grande) y lo más grande que se puede
for q in '1.0 1' '1.3 3'; do
  set -- $q; n="clara-$1-$2"
  letra $1; gancho "--es lectura si" 1; gancho "--es lectura $2" 2
  $ADB shell input keyevent 3; sleep 2
  gancho "--es oido_prueba 1" 1
  foto "e17-reposo-$n"
  hz oir 0; hz abrio 0; sleep 1; foto "e17-atajos-$n"
  hz nivel:0.8 0; hz 'palabras:recuérdame mañana entregar la tarea' 0; sleep 1; foto "e17-oye-$n"
  hz 'decir:Listo, ya se lo mandé a Nati. ¿Algo más?' 0; sleep 1; foto "e17-habla-$n"
  hz 'preguntar:¿Le escribo a Camila Rojas por WhatsApp Business?|Sí, escríbele|No, espera' 0; sleep 1.5; foto "e17-pregunta-$n"
  hz cerrar 2
  decir 'nexa recuerdame manana a las 3 de la tarde entregar la tarea de calculo' 1
  espera_n 'fin ok' 1 25
  gancho "--es oido 'gracias'" 3
  decir 'nexa borra lo de la tarea de calculo' 1
  espera_n 'panel: hoja «¿Lo borro?»' 1 25; sleep 2
  gancho "--es cortes hoja-$n" 1; foto "e17-hoja-$n"
  gancho "--es boton sí" 4
  gancho "--es oido 'gracias'" 3
  gancho "--es wa_prueba 1" 1
  gancho "--es wa_llamada 'id=8;app=whatsapp;quien=Mamita'" 1
  espera_n 'panel: pantalla de llamada' 1 20; sleep 2
  gancho "--es cortes llamada-$n" 1; foto "e17-llamada-$n"
  gancho "--es responde 'no'" 4
  md reiniciar; md hora:7; md desbloqueo 2
  espera_n 'mensaje del día: banner arriba' 1 20; sleep 2
  gancho "--es cortes mensaje-$n" 1; foto "e17-mensaje-$n"
  md cerrar 2
  red disable; $ADB shell am force-stop com.lurveta.nexa > /dev/null 2>&1; sleep 2; encender_manos; sesion
  $ADB shell am start -W -n com.lurveta.nexa/.MainActivity > /dev/null 2>&1; sleep 20
  webfoto "e17-app-$n"
  $ADB shell am start -W -n com.lurveta.nexa/.MainActivity --es abrir ajustes > /dev/null 2>&1; sleep 5
  webfoto "e17-ajustes-$n"
  gancho "--es web pantalla" 2
  gancho "--es lectura estado" 1
  red enable
  marca "CLARA $1 $2" 'lectura|prueba: cortes|prueba: web|panel: hoja|pantalla de llamada|mensaje del día: banner' 60
done
# El interruptor de verdad, en Ajustes: apagarlo y encenderlo desde la página cambia lo de afuera
letra 1.0; gancho "--es lectura si" 2; red disable; sesion; $ADB logcat -c || true
$ADB shell am force-stop com.lurveta.nexa > /dev/null 2>&1; sleep 2; encender_manos; sesion
$ADB shell am start -W -n com.lurveta.nexa/.MainActivity > /dev/null 2>&1; sleep 15
$ADB shell am start -W -n com.lurveta.nexa/.MainActivity --es abrir ajustes > /dev/null 2>&1; sleep 6
gancho "--es web interruptor" 3; gancho "--es lectura estado" 1
gancho "--es web interruptor" 3; gancho "--es lectura estado" 1
webfoto e17-ajustes-tocado
marca "INTERRUPTOR" 'lectura|prueba: web' 40
gancho "--es lectura sin" 1; red enable
md hora:-1
