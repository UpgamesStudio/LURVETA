# Tramo 32 (0.7): las filas 5 a 8 y los «sí» que son «no», otra vez, en la versión pública (com.lurveta.nexa.app).
# El tramo 22 las prueba en la versión del dueño. Las dos tienen que callarse, no actuar sin orden y no tomar un «claro que no» por un «sí».
QUIEN=com.lurveta.nexa.app; CUAL=Nexa-publica.apk; B="am broadcast -n $QUIEN/com.lurveta.nexa.PruebaOrden"
. "$DIR/tramo-22.sh"
