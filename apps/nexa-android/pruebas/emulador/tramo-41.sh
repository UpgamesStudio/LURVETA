# Tramo 41 (0.7.0, lámina 9): aceptar los Términos en la versión pública (com.lurveta.nexa.app), con lo que solo el teléfono
# puede probar: la tecla de volumen de verdad, el freno a las llamadas al servidor, los documentos por dentro, «Pedir ayuda»
# sin aceptar y los tres toques de la emergencia sobre esta pantalla. La interfaz entera se prueba en el navegador (interfaz.cjs).
# La página habla con un servidor de mentira para /legal/aceptacion (gancho «web terminos:…»); nada va a api.lurveta.com.
# La emergencia va simulada (sos_prueba 1) y «Pedir ayuda» solo abre el marcador: nadie marca.
QUIEN=com.lurveta.nexa.app; CUAL=Nexa-publica.apk; B="am broadcast -n $QUIEN/com.lurveta.nexa.PruebaOrden"
F='términos:|prueba: términos|prueba: web dio|emergencia:|paso:|plan:'
webfoto() { gancho "--es web_foto $1" 4; $ADB pull "/sdcard/Android/data/$QUIEN/files/$1.png" "$S/$1.png" > /dev/null 2>&1 || echo "sin foto de la página: $1"; }
# Lo que la página anotó (sus avisos van por la consola de la página, no por el registro de Nexa)
pagina() { timeout 10 $ADB logcat -d | grep -o 'prueba: terminos [A-Z]*[^"]*' | sed 's/"[^"]*$//' | tail -n "${1:-20}"; }
posts() { timeout 10 $ADB logcat -d | grep -c 'prueba: terminos POST'; }
abre() { $ADB shell am start -W -n $QUIEN/com.lurveta.nexa.MainActivity > /dev/null 2>&1 || true; sleep "${1:-6}"; }
mantener() {   # mantener 24|25 milisegundos. «input keyevent» del emulador no mantiene la tecla, así que la prueba la
  # mantiene por dentro el tiempo exacto (el toque corto sí va con la tecla de verdad)
  local q=bajar; [ "$1" = 24 ] && q=subir
  gancho "--es tecla_terminos '$q $2'" 1; sleep $(( $2 / 1000 + 2 ))
}
preparar
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es sos_prueba 1" 1
$ADB shell settings put system screen_off_timeout 600000 || true
$ADB shell cmd media_session volume --stream 3 --set 7 > /dev/null 2>&1 || true
echo "=== LOS TÉRMINOS (LÁMINA 9) ==="

# 1. Sin aceptar, lo nativo no llama al servidor (salvo entrar, aceptar, actualizar y borrar lo suyo)
gancho "--es terminos ''" 1; gancho "--es terminos_ver 1" 1
pedir 'cuéntame un chiste' 8
echo "plan en el servidor sin aceptar: $(grep -c 'nexus/plan' "$S/servidor-prueba${SUFIJO}.txt")"
marca 'SIN ACEPTAR NO SALE' "$F" 20

# 2. La primera vez: Nexa lo lee sola, y solo al terminar la tecla vale
abre 6; $ADB logcat -c || true
gancho "--es web terminos:primera" 3
webfoto e41-01-primera-vez
espera_n 'términos: la tecla de volumen acepta' 1 60
marca 'LEE Y ARMA LA TECLA' "$F" 20

# 3. Un toque corto solo cambia el volumen; mantener 2 s y soltar no hace nada
v0=$($ADB shell cmd media_session volume --stream 3 --get 2>/dev/null | grep -oE 'volume is [0-9]+' | grep -oE '[0-9]+')
$ADB shell input keyevent 24; sleep 2
v1=$($ADB shell cmd media_session volume --stream 3 --get 2>/dev/null | grep -oE 'volume is [0-9]+' | grep -oE '[0-9]+')
echo "volumen: antes ${v0:-?}, después de un toque ${v1:-?}"
mantener 24 2000; sleep 2
echo "envíos tras soltar a los 2 s: $(posts)"
marca 'TOQUE Y DOS SEGUNDOS' "$F" 20

# 4. Tres toques rápidos: siguen siendo la emergencia (simulada) y no aceptan nada
$ADB shell "input keyevent 25 25 25" || true; sleep 2
echo "tres toques al volumen: $(timeout 10 $ADB logcat -d -s ManosNexa | grep -c 'tres toques al volumen')"
decir 'nexa falsa alarma' 5
echo "envíos tras los tres toques: $(posts)"
marca 'TRES TOQUES' "$F" 30
abre 4; gancho "--es web terminos:primera" 3; espera_n 'términos: la tecla de volumen acepta' 1 60

# 5. «Nexa, acepta por mí»: nadie acepta por la persona
decir 'nexa acepta por mí' 8
decir 'nexa toca acepto' 8
echo "envíos tras pedirle que acepte: $(posts)"
abre 4
marca 'ACEPTA POR MI' "$F|panel: dice" 30

# 6. Mantener bajar 3 s: «Ahora no» (9-6). «Pedir ayuda» abre el marcador sin aceptar
gancho "--es web terminos:primera" 3; espera_n 'términos: la tecla de volumen acepta' 1 60
mantener 25 3600; sleep 3
webfoto e41-02-sin-aceptar
gancho "--es web toca:pedir ayuda" 4
foto e41-03-marcador
echo "app delante tras pedir ayuda: $($ADB shell dumpsys activity activities | grep -m1 -oE 'mResumedActivity.*' | grep -oE '[a-z.]+/[A-Za-z.]+' | head -1)"
echo "llamadas en curso: $($ADB shell dumpsys telephony.registry | grep -m1 -oE 'mCallState=[0-9]')"
$ADB shell input keyevent 4; sleep 1; abre 4
marca 'AHORA NO Y PEDIR AYUDA' "$F" 20

# 7. Los documentos se abren dentro de la app (se bajan de la página de los Términos, sin estilos ni código)
gancho "--es web terminos:primera" 4
gancho "--es web toca:términos 9.4" 6
webfoto e41-04-documento
echo "documento pedido: $(grep -c 'GET /public/terminos_condiciones.html' "$S/servidor-prueba${SUFIJO}.txt")"
gancho "--es web pantalla" 2
gancho "--es web toca:volver" 3
marca 'DOCUMENTO' "$F" 20

# 8. Sin internet (9-7) y un error al guardar: nunca se da por aceptado
gancho "--es web terminos:sin-red" 4; webfoto e41-05-sin-internet
gancho "--es web terminos:503" 4; espera_n 'términos: la tecla de volumen acepta' 2 60
gancho "--es web toca:acepto" 4; webfoto e41-06-no-se-guardo
gancho "--es terminos_ver 1" 1
marca 'SIN RED Y ERROR' "$F" 20

# 9. Mantener subir 3 s: acepta. Solo con la respuesta buena se guarda, y entonces lo nativo ya puede llamar
gancho "--es web terminos:primera" 3; espera_n 'términos: la tecla de volumen acepta' 3 60
mantener 24 3600; sleep 4
webfoto e41-07-aceptado
echo "envíos al aceptar: $(posts)"
pagina 6
gancho "--es terminos_ver 1" 1
pedir 'cuéntame un chiste' 8
echo "plan en el servidor ya aceptado: $(grep -c 'nexus/plan' "$S/servidor-prueba${SUFIJO}.txt")"
marca 'ACEPTA CON LA TECLA' "$F" 30

# 9b. Quien ya aceptó no la vuelve a ver: la app se cierra del todo, se actualiza encima y se abre de nuevo
$ADB shell am force-stop $QUIEN; sleep 2
$ADB install -r "$S/$CUAL" > /dev/null 2>&1 || true; sleep 3
abre 10
gancho "--es terminos_ver 1" 1
echo "pantalla de Términos tras actualizar: $(timeout 10 $ADB logcat -d | grep -c 'términos: la pantalla está al frente')"
marca 'ACTUALIZA Y ABRE' "$F" 20

# 10. Otra sesión vuelve a preguntar: la aceptación va con la sesión
gancho "--es api http://10.0.2.2:8787 --es token otra --es usuario otra --es sin_terminos 1" 2
gancho "--es terminos_ver 1" 1
marca 'OTRA SESION' "$F" 10
