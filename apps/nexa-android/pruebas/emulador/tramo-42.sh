# Tramo 42 (0.7.0): cuando el servidor no puede (tramo 41), otra vez, en la versión pública (com.lurveta.nexa.app).
QUIEN=com.lurveta.nexa.app; CUAL=Nexa-publica.apk; B="am broadcast -n $QUIEN/com.lurveta.nexa.PruebaOrden"
. "$DIR/tramo-41.sh"
