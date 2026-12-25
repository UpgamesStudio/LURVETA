#!/usr/bin/env bash
# Cuidar la casa de Nexa. Uso: casa estado | foto | reiniciar | respaldo | volver <archivo> | borrar
set -euo pipefail; N=lurveta-android; A="adb -s 127.0.0.1:5555"; R=/srv/lurveta-respaldos
adb connect 127.0.0.1:5555 > /dev/null 2>&1 || true
case "${1:-estado}" in
estado) docker ps -a --filter name=$N --format '{{.Status}}'; docker stats --no-stream --format 'memoria {{.MemUsage}} · procesador {{.CPUPerc}}' $N; $A shell dumpsys activity activities | grep -m1 topResumedActivity || true; df -h / | tail -1 | awk '{print "disco " $3 " de " $2}';;
foto) $A exec-out screencap -p > "${2:-casa.png}"; echo "${2:-casa.png}";;
reiniciar) docker restart -t 20 $N > /dev/null; echo "Reiniciada; tarda alrededor de un minuto en volver";;
# Se guarda en este mismo servidor y solo lo abre el administrador: adentro van las sesiones que Nexa tenga abiertas
respaldo) mkdir -p $R; chmod 700 $R; f=$R/casa-$(date +%F-%H%M).tgz; docker stop -t 20 $N > /dev/null; ( umask 077; tar -C /srv -czf "$f" lurveta-android ) || e=1; docker start $N > /dev/null; [ -z "${e:-}" ] || { rm -f "$f"; echo "No pude guardar"; exit 1; }; ls -1t $R/casa-*.tgz | tail -n +4 | xargs -r rm -f; echo "$f";;
volver) f="${2:?Falta el archivo}"; tar -tzf "$f" > /dev/null; docker stop -t 20 $N > /dev/null; rm -rf /srv/lurveta-android.antes; mv /srv/lurveta-android /srv/lurveta-android.antes; tar -C /srv -xzf "$f"; docker start $N > /dev/null; echo "Volvió la de $f; la de antes quedó en /srv/lurveta-android.antes";;
borrar) read -rp "Borra el Android y todo lo que tiene. Escribe BORRAR: " s; [ "$s" = BORRAR ] || exit 1; docker rm -f $N > /dev/null; rm -rf /srv/lurveta-android; echo "Borrada. Los respaldos siguen en $R; el servidor se sigue cobrando hasta que lo elimines en la página del proveedor";;
*) echo "casa estado | foto | reiniciar | respaldo | volver <archivo> | borrar"; exit 1;;
esac
