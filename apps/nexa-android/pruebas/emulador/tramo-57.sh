# Tramo 57 (0.7): el tramo 56, lo que espera no se pierde, en la versión pública (com.lurveta.nexa.app) con Premium.
QUIEN=com.lurveta.nexa.app; CUAL=Nexa-publica.apk; B="am broadcast -n $QUIEN/com.lurveta.nexa.PruebaOrden"; export NEXA_PLAN=premium
. "$DIR/tramo-56.sh"
# Lo que el servidor todavía no enciende no se ofrece ni se vende
$ADB shell input keyevent 3; server 'apagadas=rutinas_solas,varios_equipos'; sleep 1; $ADB logcat -c || true
decir 'nexa cuando conecte los audífonos pon mi música' 2; espera_n 'panel: dice «Todavía no puedo hacer eso' 1 25; foto e57-apagada; marca 'APAGADA SOLAS' "$P" 30; sleep 3
decir 'nexa pasa mis rutinas a mi otro celular' 2; espera_n 'panel: dice «Todavía no puedo hacer eso' 1 25; marca 'APAGADA CELULARES' "$P" 30; server 'apagadas='
