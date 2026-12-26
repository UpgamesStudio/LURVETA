#!/usr/bin/env bash
# La parte de la casa que trabaja: el navegador y la fila de encargos. Va al lado de Android, no adentro.
#   sudo bash encargos.sh instalar https://api.lurveta.com [carriles]     pide la clave de esta casa sin mostrarla
# Un carril hace un encargo a la vez, con su navegador, su carpeta y su red. Los carriles no se ven entre ellos.
#   sudo bash encargos.sh estado | apagar | prender | carriles <n> | actualizar | clave | borrar
set -euo pipefail; cd "$(dirname "$(readlink -f "$0")")"; D=/srv/nexa-encargos; NODO=node:22-alpine; MEMORIA="${NAVEGADOR_MEMORIA:-1500m}"
[ "$(id -u)" = 0 ] || { echo "Va con sudo"; exit 1; }
lee_clave() { [ ! -t 0 ] || echo "Pega la clave de esta casa y presiona Enter (no se ve):"; IFS= read -rs k; [[ "$k" =~ ^casa_[A-Za-z0-9_-]{43}$ ]] || { echo "Esa no es una clave de casa"; exit 1; }; ( umask 077; printf %s "$k" > $D/clave ); chown 10002:10002 $D/clave; unset k; }
muro() {   # El navegador sale a internet y a nada más: ni a este servidor, ni a Android, ni a la red del proveedor
  cat > /etc/systemd/system/nexa-muro.service <<U
[Unit]
Description=El navegador de Nexa solo ve internet
# Antes que Docker: al prender el servidor, el navegador nunca corre sin muro. Si el muro falla, Docker no arranca
Before=docker.service
PartOf=docker.service
[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/usr/local/sbin/nexa-muro
[Install]
RequiredBy=docker.service
U
  cat > /usr/local/sbin/nexa-muro <<'M'
#!/usr/bin/env bash
set -eu; R=172.30.77.0/24; iptables -w -N DOCKER-USER 2> /dev/null || true; c() { iptables -w -C "$@" 2> /dev/null || iptables -w -I "$@"; }
for red in 10.0.0.0/8 172.16.0.0/12 192.168.0.0/16 169.254.0.0/16 100.64.0.0/10 127.0.0.0/8 224.0.0.0/3; do c DOCKER-USER -s $R -d $red -j DROP; done
for a in $R 172.30.78.0/24; do c INPUT -s $a -j DROP; done   # ni este servidor, por ninguna de sus dos redes
M
  chmod 755 /usr/local/sbin/nexa-muro; if [ -d /run/systemd/system ]; then systemctl daemon-reload; systemctl enable nexa-muro > /dev/null 2>&1; /usr/local/sbin/nexa-muro; systemctl start nexa-muro; else /usr/local/sbin/nexa-muro; fi
}
imagenes() { [ -n "${NAVEGADOR_IMAGEN:-}" ] || docker build -q --pull --no-cache -t nexa-navegador encargos/navegador > /dev/null; docker image inspect $NODO > /dev/null 2>&1 && [ -z "${1:-}" ] || docker pull -q $NODO > /dev/null; }
los() { docker ps -aq --filter "name=^nexa-(encargos|navegador)-[0-9]+$" "$@"; }
quita() { local x; x="$(los)"; [ -z "$x" ] || docker rm -f $x > /dev/null; for x in $(docker network ls --format '{{.Name}}' | grep -E '^nexa-adentro-[0-9]+$' || true); do docker network rm "$x" > /dev/null; done; }
arranca() {
  local E=(--read-only --cap-drop ALL --security-opt no-new-privileges --log-opt max-size=2m --log-opt max-file=2) k N; N="$(cat $D/carriles)"
  quita
  docker network inspect nexa-web > /dev/null 2>&1 || docker network create --subnet 172.30.77.0/24 --opt com.docker.network.bridge.enable_icc=false nexa-web > /dev/null
  docker network inspect nexa-salida > /dev/null 2>&1 || docker network create --opt com.docker.network.bridge.enable_icc=false nexa-salida > /dev/null
  muro
  for k in $(seq 1 "$N"); do
    # Cada carril en una red interna para dos: su navegador y quien lo maneja
    docker network create --internal --subnet 172.30.78.$(( (k - 1) * 8 ))/29 nexa-adentro-$k > /dev/null
    mkdir -p $D/carpeta/$k; chown 10002:10002 $D/carpeta/$k; chmod 700 $D/carpeta/$k
    docker create --name nexa-navegador-$k --restart always "${E[@]}" --tmpfs /tmp:size=400m,mode=1777 --memory "$MEMORIA" --pids-limit 400 --cpus 2 --network nexa-web --dns 1.1.1.1 --dns 9.9.9.9 ${EXTRA_NAVEGADOR:-} "${NAVEGADOR_IMAGEN:-nexa-navegador}" > /dev/null
    docker network connect --alias navegador nexa-adentro-$k nexa-navegador-$k; docker start nexa-navegador-$k > /dev/null
    docker create --name nexa-encargos-$k --restart always "${E[@]}" --user 10002:10002 --memory 200m --pids-limit 60 --stop-timeout 20 --network nexa-salida -e LURVETA="$(cat $D/lurveta)" \
      -v $D/clave:/run/clave:ro -v $D/carpeta/$k:/encargos -v $D/programa:/app:ro ${EXTRA_ENCARGOS:-} $NODO node /app/encargos.js > /dev/null
    docker network connect nexa-adentro-$k nexa-encargos-$k; docker start nexa-encargos-$k > /dev/null
  done
}
case "${1:-estado}" in
instalar) u="${2:?Falta la dirección de Lurveta}"; n="${3:-1}"; [[ "$n" =~ ^[0-9]+$ ]] && [ "$n" -ge 1 ] && [ "$n" -le 32 ] || { echo "Los carriles van de 1 a 32"; exit 1; }; command -v docker > /dev/null || { apt-get update -q > /dev/null; apt-get install -yq docker.io iptables > /dev/null; }; mkdir -p $D/carpeta $D/programa; chmod 711 $D $D/carpeta; echo "$u" > $D/lurveta; echo "$n" > $D/carriles; install -m 644 encargos/*.js $D/programa/; lee_clave; imagenes; arranca; echo "La casa ya pregunta por encargos";;
estado) docker ps -a --filter name=nexa- --format '{{.Names}}: {{.Status}}'; docker stats --no-stream --format '{{.Name}} {{.MemUsage}}' $(los -f status=running); for k in $(seq 1 "$(cat $D/carriles)"); do echo "carril $k:"; docker logs --tail 3 nexa-encargos-$k; done; du -sh $D/carpeta | awk '{print "carpeta " $1}';;
apagar) docker stop -t 20 $(los) > /dev/null; echo "Apagada. Lo que iba haciendo quedó en la fila";;
prender) docker start $(los) > /dev/null; echo "Prendida";;
carriles) n="${2:?Cuántos}"; [[ "$n" =~ ^[0-9]+$ ]] && [ "$n" -ge 1 ] && [ "$n" -le 32 ] || { echo "Van de 1 a 32"; exit 1; }; docker stop -t 20 $(los) > /dev/null; echo "$n" > $D/carriles; arranca; echo "Ahora hace $n a la vez";;
actualizar) install -m 644 encargos/*.js $D/programa/; imagenes si; arranca; echo "Al día";;
clave) lee_clave; docker restart -t 20 $(docker ps -aq --filter "name=^nexa-encargos-") > /dev/null; echo "Clave cambiada";;
borrar) quita; docker network rm nexa-web nexa-salida > /dev/null 2>&1 || true; systemctl disable nexa-muro > /dev/null 2>&1 || true; rm -f /etc/systemd/system/nexa-muro.service; rm -rf /srv/nexa-encargos; echo "Quitada. Anula también su clave en el celular";;
*) echo "encargos.sh instalar <lurveta> [carriles] | estado | apagar | prender | carriles <n> | actualizar | clave | borrar"; exit 1;;
esac
