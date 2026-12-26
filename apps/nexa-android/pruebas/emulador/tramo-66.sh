# Tramo 66 (0.7): el tramo 65, los planes no estorban, en la versión pública (com.lurveta.nexa.app) y con la cuenta Gratis.
QUIEN=com.lurveta.nexa.app; CUAL=Nexa-publica.apk; B="am broadcast -n $QUIEN/com.lurveta.nexa.PruebaOrden"; export NEXA_PLAN=gratis
. "$DIR/tramo-65.sh"
