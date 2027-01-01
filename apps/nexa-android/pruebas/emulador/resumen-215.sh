# Las comprobaciones del tramo 40: lo de los encargos y las rutinas dentro de la app. El 45 las repite en la pública. Lo carga resumen.sh.
SOLA="tramo '--- BORRAR ---' '--- LO QUE HAGO SOLA ---'"; VA="tramo '--- LO QUE HAGO SOLA ---' '--- EL QUE VA ---'"; TRAJO="tramo '--- EL QUE VA ---' '--- EN LA APP ---'"
ok "en la app, lo que hago sola: la nueva pregunta con sus piezas y la lista sale con su interruptor" "$SOLA | grep -q 'Una nueva¿La guardo' && $SOLA | grep -q 'Lo que hago sola.*Al conectar los aud'"
ok "en la app: el nuevo, con sus tildes, y el que va, que se actualiza solo" "$VA | grep -q 'Un encargo¿Lo empiezo.*Tres portátiles' && $VA | grep -q 'Sigo con tu encargo'"
ok "en la app: lo que trajo con la app cerrada, en la lista y abierto con su tabla" "$TRAJO | grep -q 'Tu tabla está lista' && $TRAJO | grep -q 'Terminé a la.*Modelo C es el más barato'"
MES="tramo '--- EN LA APP ---' '--- SIN CUENTA DEL MES ---'"
ok "la hoja dice cuántos lleva del mes, y si el servidor no manda el tope, no lo dice" "$VA | grep -q 'Un encargo¿Lo empiezo.*Llevas 6 de 30 encargos este mes' && $MES | grep -q 'Un encargo¿Lo empiezo.*Trabajo hasta 30 minutos' && ! $MES | grep -q 'encargos este mes'"
# Una página en blanco pesa unos 12 KB; con lo suyo pintado, de 90 para arriba
FOTOS="e19-15-app-nueva e19-16-app-lista e21-11-app-encarga e21-12-app-voy e21-13-app-listo e21-14-app-abierto e21-15-app-sin-mes"; X=""; X="-publica"
ok "las siete fotos de la página salieron pintadas" "(for f in $FOTOS; do [ \$(stat -c %s \$f$X.png) -gt 40000 ] || exit 1; done)"
ok "el Android de prueba llegó hasta el final" "[ ! -f '$RUNNER_TEMP/vigia.txt' ]"
grep -aE '^(RED|reglas)|paso: |NO LLEG|red: no hubo' "$E" | cut -c1-260
ok "Nexa no se reinició sola" "grep -q '^CIERRES de más: 0' '$E'"
grep -aE '^CIERRE' "$E" | head -20
