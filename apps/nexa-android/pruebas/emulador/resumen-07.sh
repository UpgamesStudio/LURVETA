# Las comprobaciones del tramo 07 (el PIN dictado diez veces), con ✓ o ✗. Lo carga resumen.sh.
ok "PIN dictado diez veces: desbloquea las diez" "[ \$(grep -c 'vuelta [0-9]*: .*desbloqueo: listo' $E) -eq 10 ]"
ok "PIN dictado diez veces: sus cifras y sus palabras nunca quedan escritas, ni por Nexa ni por Android" "grep -q 'veces que salieron las cifras o las palabras del PIN: 0' $E && ! grep -qE 'líneas revisadas del proceso de Nexa: 0\$' $E"
ok "billete real de 2 mil: el lector lo leyó, de frente y por detrás" "grep -q 'LECTOR f.jpg bloque' $E && grep -q 'LECTOR r.jpg bloque' $E"
ok "billete real de 2 mil: en ninguna de las nueve fotos sale otro valor que 2 mil (girado, a media luz, sin el «2»)" "! grep -E 'LECTOR [a-z0-9-]+\.jpg [0-9]+x[0-9]+ valor=' $E | grep -vqE 'valor=(0|2000)\$'"
ok "billete real sin el «2» ni el «DOS»: no da ningún valor (antes decía «mil pesos»)" "grep -q 'LECTOR r-sin2-sindos.jpg [0-9]*x[0-9]* valor=0' $E && ! tramo 'BILLETE REAL POR LA CAMARA ---' 'BILLETE SIN NUMERO POR LA CAMARA ---' | grep -q 'billete de mil pesos'"
ok "billete real por la cámara: no dice «mil pesos»" "! tramo 'LECTOR BILLETE REAL ---' 'BILLETE REAL POR LA CAMARA ---' | grep -q 'mil pesos.\$\|de mil pesos'"
