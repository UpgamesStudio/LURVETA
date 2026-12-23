# Las comprobaciones del tramo 05 (lo nuevo de la 0.5), con ✓ o ✗. Lo carga resumen.sh.
ESPERADA="$(grep -v '^#' "$DIR/../../firma-esperada.txt" 2>/dev/null | tr -d ' \r\n')"
ok "firma fija: la APK sale siempre con la misma firma" "grep -q '^fija=si' firma.txt && { [ -z \"$ESPERADA\" ] || grep -q \"^huella=$ESPERADA\$\" firma.txt; }"
ok "la versión nueva se instala encima de la anterior" "grep -q 'instalar la anterior: Success' $E && grep -q 'instalar encima: Success' $E"
ok "tras actualizar siguen la sesión y la accesibilidad" "tramo 'ACTUALIZAR ---' 'FIN DE ACTUALIZAR' | grep -q 'prueba: datos sesion=sí usuario=mamita' && grep -q 'accesibilidad tras actualizar: com.lurveta.nexa/' $E"
