# Tramo 45 (0.7.0): «Lo que hago sola» y los encargos dentro de la app (tramo 40), otra vez, en la versión pública (com.lurveta.nexa.app).
# Con Avanzado en el servidor de la prueba: en la pública, las dos cosas vienen con el plan.
QUIEN=com.lurveta.nexa.app; CUAL=Nexa-publica.apk; B="am broadcast -n $QUIEN/com.lurveta.nexa.PruebaOrden"; export NEXA_PLAN=avanzado
. "$DIR/tramo-40.sh"
