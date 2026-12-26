# Tramo 69 (0.7): los avisos de Lurveta que esperan (tramo 60), otra vez, en la versión pública (com.lurveta.nexa.app).
QUIEN=com.lurveta.nexa.app; CUAL=Nexa-publica.apk; B="am broadcast -n $QUIEN/com.lurveta.nexa.PruebaOrden"; export NEXA_PLAN=premium
. "$DIR/tramo-60.sh"
