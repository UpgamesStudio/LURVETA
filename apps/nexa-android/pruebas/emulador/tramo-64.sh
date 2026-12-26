# Tramo 64 (0.7): el tramo 62, las alertas, su día, su informe y la publicación a su hora, con todos los planes encendidos, en la versión pública (com.lurveta.nexa.app).
QUIEN=com.lurveta.nexa.app; CUAL=Nexa-publica.apk; B="am broadcast -n $QUIEN/com.lurveta.nexa.PruebaOrden"; export NEXA_PLAN=avanzado
. "$DIR/tramo-62.sh"
