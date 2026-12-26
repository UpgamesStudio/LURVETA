# Tramo 63 (0.7): el tramo 61, cada recordatorio a su hora, en la versión pública (com.lurveta.nexa.app).
QUIEN=com.lurveta.nexa.app; CUAL=Nexa-publica.apk; B="am broadcast -n $QUIEN/com.lurveta.nexa.PruebaOrden"; export NEXA_PLAN=avanzado
. "$DIR/tramo-61.sh"
