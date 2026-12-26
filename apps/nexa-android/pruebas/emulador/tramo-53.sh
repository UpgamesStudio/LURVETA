# Tramo 53 (0.7): cuando Nexa pregunta sola (tramo 52), otra vez, en la versión pública (com.lurveta.nexa.app), con un plan que trae las rutinas.
QUIEN=com.lurveta.nexa.app; CUAL=Nexa-publica.apk; B="am broadcast -n $QUIEN/com.lurveta.nexa.PruebaOrden"; export NEXA_PLAN=premium
. "$DIR/tramo-52.sh"
