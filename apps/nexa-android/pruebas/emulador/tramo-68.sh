# Tramo 68 (0.7): el tramo 67, dos a la misma hora, en la versión pública (com.lurveta.nexa.app).
QUIEN=com.lurveta.nexa.app; CUAL=Nexa-publica.apk; B="am broadcast -n $QUIEN/com.lurveta.nexa.PruebaOrden"; export NEXA_PLAN=avanzado
. "$DIR/tramo-67.sh"
