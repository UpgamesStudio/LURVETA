# Las comprobaciones del tramo 57: las del 56, en la versión pública. Lo carga resumen.sh.
. "$DIR/resumen-56.sh"
ok "lo que el servidor no ha encendido dice «Todavía no» y no vende ningún plan" "tramo '--- FIN LO QUE ESPERA' 'APAGADA SOLAS ---' | grep -q 'Todavía no puedo hacer eso' && tramo 'APAGADA SOLAS ---' 'APAGADA CELULARES ---' | grep -q 'Todavía no puedo hacer eso' && ! tramo '--- FIN LO QUE ESPERA' 'APAGADA CELULARES ---' | grep -qE 'panel: dice .*(Premium|Avanzado)'"
