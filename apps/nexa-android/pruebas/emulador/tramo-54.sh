# Tramo 54 (0.7.0, versión de prueba): aquí no se vende nada. Con la misma tienda de mentira del tramo 55 puesta, pedir un plan no abre
# ninguna pantalla de compra ni saca ninguna petición de pago.
. "$DIR/pagina.sh"
preparar
P='paso:|fin ok|panel: dice|compra:|web'
sin_internet
$ADB logcat -c || true; echo "--- BORRAR ---"
abre_app; gancho "--es web tienda" 1; gancho "--es web compra:aceptada" 1
for x in 'quiero premium' 'qué planes hay' 'renueva mi plan'; do en_la_app "$x"; gancho "--es web todo" 1; done
gancho "--es web 'toca:Elegir cómo pagar'" 1; gancho "--es web pagos" 1; webfoto e54-01-sin-compra
marca 'SIN COMPRA' "$P" 60
$ADB shell settings put global private_dns_mode off
