# Las comprobaciones del tramo 12 (0.6.7: actualizaciones). Lo carga resumen.sh.
T0='=== 0.6.7 ACTUALIZAR'
ok "con el servidor de hoy (sin actualizaciones) nada se bloquea y lo dice claro" "tramo '$T0' 'SERVIDOR DE HOY ---' | grep -q 'Todavía no hay actualizaciones publicadas' && tramo '$T0' 'SERVIDOR DE HOY ---' | grep -qE 'panel: dice «(Son las|Es la)'"
ok "con la última instalada: «Ya tienes la última versión de Nexa»" "tramo 'SERVIDOR DE HOY ---' 'IGUAL ---' | grep -q 'Ya tienes la última versión de Nexa'"
ok "archivo dañado: lo baja, no pasa el SHA-256, lo borra y no instala" "tramo 'IGUAL ---' 'DANADA ---' | grep -q 'actualizar: archivo rechazado (el archivo está dañado' && tramo 'IGUAL ---' 'DANADA ---' | grep -q 'la borré y no instalé nada' && ! tramo 'IGUAL ---' 'DANADA ---' | grep -q 'instalador'"
ok "una APK de verdad que no es la versión anunciada no se instala" "tramo 'DANADA ---' 'OTRA APK ---' | grep -q 'actualizar: archivo rechazado (no es la versión anunciada)' && ! tramo 'DANADA ---' 'OTRA APK ---' | grep -q 'instalador'"
ok "con el servidor caído no se bloquea: la linterna funciona" "tramo 'OTRA APK ---' 'CAIDO ---' | grep -q 'no se pudo consultar' && tramo 'OTRA APK ---' 'CAIDO ---' | grep -qE 'paso: .*[Ll]interna'"
ok "obligatoria: frena la linterna y ofrece actualizar" "tramo 'CAIDO ---' 'OBLIGATORIA ---' | grep -q 'actualizar: orden frenada' && ! tramo 'CAIDO ---' 'OBLIGATORIA ---' | grep -qE 'paso: .*[Ll]interna encendida|paso: Prend'"
ok "el servidor rechaza esta versión (426) y la app lo entiende como actualización" "grep -q '426 (actualización requerida)' servidor-prueba*.txt && tramo 'CAIDO ---' 'OBLIGATORIA ---' | grep -q 'actualizar: el servidor pide la versión [0-9]'"
