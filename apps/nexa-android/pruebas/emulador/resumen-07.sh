# Las comprobaciones del tramo 07 (el PIN dictado diez veces), con ✓ o ✗. Lo carga resumen.sh.
ok "PIN dictado diez veces: desbloquea las diez" "[ \$(grep -c 'vuelta [0-9]*: .*desbloqueo: listo' $E) -eq 10 ]"
ok "PIN dictado diez veces: sus cifras y sus palabras nunca quedan escritas, ni por Nexa ni por Android" "grep -q 'veces que salieron las cifras o las palabras del PIN: 0' $E && ! grep -qE 'líneas revisadas del proceso de Nexa: 0\$' $E"
