# Tramo 50 (0.7.0): la línea de emergencias va primero (tramo 49), otra vez, en la versión pública (com.lurveta.nexa.app).
QUIEN=com.lurveta.nexa.app; CUAL=Nexa-publica.apk; B="am broadcast -n $QUIEN/com.lurveta.nexa.PruebaOrden"
. "$DIR/tramo-49.sh"
