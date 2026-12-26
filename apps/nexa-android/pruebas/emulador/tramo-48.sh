# Tramo 48 (0.7): cuando Nexa pregunta sola (tramo 47), otra vez, en la versión pública (com.lurveta.nexa.app), con un plan que trae las rutinas.
QUIEN=com.lurveta.nexa.app; CUAL=Nexa-publica.apk; B="am broadcast -n $QUIEN/com.lurveta.nexa.PruebaOrden"; export NEXA_PLAN=premium
. "$DIR/tramo-47.sh"
