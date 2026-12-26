# Tramo 51 (0.7): las mismas rutinas en dos celulares (tramo 27), otra vez, en la versión pública (com.lurveta.nexa.app), con Avanzado.
QUIEN=com.lurveta.nexa.app; CUAL=Nexa-publica.apk; B="am broadcast -n $QUIEN/com.lurveta.nexa.PruebaOrden"; export NEXA_PLAN=avanzado
. "$DIR/tramo-27.sh"
