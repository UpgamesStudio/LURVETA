# Tramo 78 (0.7): el tramo 77, lo que espera no se pierde, en la versión pública (com.lurveta.nexa.app) con Premium.
QUIEN=com.lurveta.nexa.app; CUAL=Nexa-publica.apk; B="am broadcast -n $QUIEN/com.lurveta.nexa.PruebaOrden"; export NEXA_PLAN=premium
. "$DIR/tramo-77.sh"
