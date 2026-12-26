# Tramo 55 (0.7.0, versión pública): la pregunta del servidor antes de pagar y el pago por confirmar, dentro de la app. Todo de mentira:
# la tienda contesta desde la misma página (PruebaOrden, «web compra:…») y la dirección de la ventana de pago no existe. Cuenta cada
# petición de pago que sale. El tramo 54 mira que en la versión de prueba no haya compra.
QUIEN=com.lurveta.nexa.app; CUAL=Nexa-publica.apk; B="am broadcast -n $QUIEN/com.lurveta.nexa.PruebaOrden"
. "$DIR/pagina.sh"
preparar; sin_bienvenida
P='paso:|fin ok|panel: dice|compra:|candado|web'
sin_internet
$ADB logcat -c || true; echo "--- BORRAR ---"
pagos() { gancho "--es web pagos" 1; }
# Dos toques seguidos con el dedo de verdad en el botón que diga eso
dos_dedos() {
  local en; gancho "--es web 'dedo:$1'" 1; en="$($ADB logcat -d -s ManosNexa | grep -oE 'dedo [0-9]+ [0-9]+' | tail -n 1 | cut -c6-)"
  [ -n "$en" ] || { echo "no encontré el botón: $1"; return 0; }
  $ADB shell "input tap $en; input tap $en"; sleep "${2:-3}"
}
# al_pago caso: la app recién abierta, en «¿Con qué pagas?», con esa tienda de mentira
primera=si
al_pago() {
  abre_app
  if [ -n "$primera" ]; then primera=; espera_web 'Cuándo quieres que te oiga' 10; gancho "--es web 'toca:Solo si toco'" 1; gancho "--es web 'toca:Seguir'" 4; fi
  gancho "--es web tienda" 1; gancho "--es web compra:$1" 1
  en_la_app 'quiero premium'; espera_web 'Que se haga solo'; gancho "--es web 'toca:Elegir cómo pagar'" 2; espera_web 'Con qué pagas'
}
a_la_pregunta() { al_pago "$1"; gancho "--es web toca:Pagar" 2; espera_web 'Ya lo compraste hace 5 minutos'; sleep 2; }
# Volver de la ventana de pago: por su enlace (terminó algo ahí) o abriendo Nexa otra vez (la cerró)
por_enlace() { cerrarWeb; $ADB shell "am start -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d 'lurvetanexa://compra/b5f0a1b2c3d4e5f6a7b8c9d0' $QUIEN" > /dev/null 2>&1; sin_tarjeta; }
a_nexa() { cerrarWeb; $ADB shell am start -W -n $QUIEN/com.lurveta.nexa.MainActivity > /dev/null 2>&1; sleep 3; }

# 1. Doble toque en «Pagar»: sale una sola petición, aparece la pregunta y el segundo toque no la contesta
al_pago aceptada; dos_dedos 'pagar $' 4; espera_web 'Ya lo compraste hace 5 minutos'; gancho "--es web todo" 1; gancho "--es web foco" 1; pagos; webfoto e55-01-pregunta
marca 'LA PREGUNTA' "$P" 60
# 2. Nada la contesta por la persona: girar, salir y volver, un «sí» suelto a Nexa, una orden de tocar ni unos pasos como los de una rutina
$ADB shell "settings put system accelerometer_rotation 0; settings put system user_rotation 1"; sleep 3; $ADB shell settings put system user_rotation 0; sleep 2
$ADB shell input keyevent 3; sleep 3; a_nexa
gancho "--es oido_prueba 1" 1; pedir 'sí' 6; pedir 'toca sí, comprarlo otra vez' 8; gancho "--es pasos '[{\"tipo\":\"tocar\",\"texto\":\"Sí, comprarlo otra vez\"}]'" 8
$ADB shell input keyevent 3; sleep 12; a_nexa
gancho "--es web todo" 1; pagos
marca 'NADIE CONTESTA POR ELLA' "$P" 80
# 3. La persona la acepta, con doble toque: una petición más, la misma y con su sí, y una sola ventana
dos_dedos 'comprarlo otra vez' 1; espera_n 'compra: ventana de pago abierta' 1 15; pagos
marca 'DICE QUE SI' "$P" 40
por_enlace; espera_web 'Ya tienes Premium'; pagos; webfoto e55-02-aceptada
marca 'ACEPTADA' "$P" 40
# 4. Dice que no: no sale nada más
a_la_pregunta rechazada; gancho "--es web 'toca:No, no comprar'" 3; gancho "--es web pantalla" 1; pagos
marca 'DICE QUE NO' "$P" 60
# 5. El banco lo rechaza
a_la_pregunta rechazada; gancho "--es web 'toca:comprarlo otra vez'" 1; espera_n 'compra: ventana de pago abierta' 1 15; por_enlace; espera_web 'El pago no pasó'; gancho "--es web todo" 1; pagos; webfoto e55-03-rechazada
marca 'RECHAZADA' "$P" 60
# 6. Cierra la ventana a mitad: lo dice solo después de preguntarle al servidor
a_la_pregunta cerrada; gancho "--es web 'toca:comprarlo otra vez'" 1; espera_n 'compra: ventana de pago abierta' 1 15; a_nexa; espera_web 'Saliste sin pagar'; pagos; webfoto e55-04-cerrada
marca 'CERRADA A MITAD' "$P" 60
# Otra vez, dejando que la ventana tape del todo a Nexa antes de cerrarla
a_la_pregunta cerrada; gancho "--es web 'toca:comprarlo otra vez'" 1; espera_n 'compra: ventana de pago abierta' 1 15; sleep 6; a_nexa; espera_web 'Saliste sin pagar'; pagos
marca 'CERRADA DESPUES' "$P" 60
# 7. Se queda sin internet después de pagar: ni comprado ni fallido
a_la_pregunta corte; gancho "--es web 'toca:comprarlo otra vez'" 1; espera_n 'compra: ventana de pago abierta' 1 15; por_enlace; sleep 35; gancho "--es web todo" 1; pagos; webfoto e55-05-sin-internet
marca 'SIN INTERNET AL VOLVER' "$P" 60
# 8. Se queda sin internet al aceptar: sigue la pregunta y no se repite sola
a_la_pregunta sinred; gancho "--es web 'toca:comprarlo otra vez'" 6; gancho "--es web pantalla" 1; pagos
marca 'SIN INTERNET AL PAGAR' "$P" 60
# 9. Un pago anterior por confirmar: el texto del servidor y nada que cobre
al_pago duda; dos_dedos 'pagar $' 4; espera_web 'Estamos confirmando tu pago anterior'; gancho "--es web todo" 1; gancho "--es web foco" 1; webfoto e55-06-por-confirmar; sleep 10; pagos
marca 'POR CONFIRMAR' "$P" 60
$ADB shell settings put global private_dns_mode off
