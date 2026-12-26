# Las comprobaciones del tramo 49: en la versión de prueba no hay compra. Lo carga resumen.sh.
C="tramo '--- BORRAR ---' '--- SIN COMPRA ---'"
ok "versión de prueba: pedir un plan dice que aquí no hay planes" "$C | grep -q 'Esta es tu versión de prueba'"
ok "versión de prueba: no sale ninguna pantalla de compra ni ninguna petición de pago" "$C | grep -q 'peticiones de pago=0' && ! $C | grep -qE 'Con qué pagas|Antes de pagar|ventana de pago abierta'"
