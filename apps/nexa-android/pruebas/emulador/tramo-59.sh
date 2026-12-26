# Tramo 59 (0.7): el tramo 58, el aviso urgente de «Contesto por ti», en la versión pública (com.lurveta.nexa.app) con Premium.
QUIEN=com.lurveta.nexa.app; CUAL=Nexa-publica.apk; B="am broadcast -n $QUIEN/com.lurveta.nexa.PruebaOrden"; export NEXA_PLAN=premium
. "$DIR/tramo-58.sh"
