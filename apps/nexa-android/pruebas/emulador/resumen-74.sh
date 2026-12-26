# Las comprobaciones del tramo 74 (cuenta Gratis: los planes se ven de verdad)
ok "«ver Premium», dicho: la página de planes se dibuja" "tramo '=== VER LOS PLANES' '--- DICHO ---' | grep 'prueba: web' | grep -qE 'La asistencia es gratis, siempre|Que se |Premium por '"
ok "«Ver Avanzado», tocado: la página se dibuja" "tramo '--- DICHO ---' '--- TOCADO ---' | grep 'prueba: web' | grep -qE 'La asistencia es gratis, siempre|Todo lo de Premium|Avanzado'"
