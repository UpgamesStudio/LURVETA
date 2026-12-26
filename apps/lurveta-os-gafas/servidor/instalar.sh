#!/usr/bin/env bash
# La casa de Nexa: un Android siempre prendido, con Lurveta OS de inicio, en un servidor con Ubuntu 24.04.
# Uso, como administrador y dentro de esta carpeta:  sudo bash instalar.sh LurvetaOS.apk [Nexa.apk]
# Se puede repetir: no borra lo que ya hay. No pide ni guarda llaves, y no toca la Lurveta que usan todos.
set -euo pipefail
OS_APK="${1:?Falta el APK de Lurveta OS}"; NEXA_APK="${2:-}"; [ -f "$OS_APK" ] || { echo "No encuentro $OS_APK"; exit 1; }; [ -z "$NEXA_APK" ] || [ -f "$NEXA_APK" ] || { echo "No encuentro $NEXA_APK"; exit 1; }
[ "$(id -u)" = 0 ] || { echo "Hay que correrlo con sudo"; exit 1; }; . /etc/os-release; [ "$ID" = ubuntu ] || { echo "Está hecho para Ubuntu 24.04"; exit 1; }
AQUI="$(cd "$(dirname "$0")" && pwd)"; DATOS=/srv/lurveta-android; NOMBRE=lurveta-android; RED=lurveta-casa
# Android 14 (redroid). La huella fija la versión exacta: no cambia sola
IMAGEN="redroid/redroid@sha256:0a611199ba2e0b5d60af39b3327a517f6407231f4352114ed3bd3cbfe2be69aa"
MEM=$(awk '/MemTotal/{print int($2/1024)}' /proc/meminfo); [ "$MEM" -ge 3400 ] || { echo "Este servidor tiene $MEM MB; hacen falta 4 GB"; exit 1; }
LIMITE=${LURVETA_MEMORIA:-$((MEM - 900))}

echo "1/5 · Programas de Ubuntu"; export DEBIAN_FRONTEND=noninteractive
apt-get update -q > /dev/null; apt-get install -yq docker.io adb ufw iptables unattended-upgrades > /dev/null 2>&1 || { command -v docker > /dev/null && apt-get install -yq adb ufw iptables unattended-upgrades > /dev/null; }
modinfo binder_linux > /dev/null 2>&1 || apt-get install -yq "linux-modules-extra-$(uname -r)" > /dev/null

echo "2/5 · Lo que Android le pide al núcleo"
echo 'options binder_linux devices=binder,hwbinder,vndbinder' > /etc/modprobe.d/lurveta-android.conf; echo binder_linux > /etc/modules-load.d/lurveta-android.conf
modprobe binder_linux devices=binder,hwbinder,vndbinder || { echo "Este servidor no deja cargar «binder»: aquí Android no corre"; exit 1; }

# Las reglas de red de Android usan el formato viejo de iptables; si el núcleo no las trae, Android arranca igual
printf '%s\n' iptable_filter iptable_nat iptable_mangle iptable_raw ip6table_filter ip6table_mangle ip6table_raw > /etc/modules-load.d/lurveta-red.conf
while read -r m; do modprobe "$m" 2> /dev/null || true; done < /etc/modules-load.d/lurveta-red.conf

echo "3/5 · Puertas cerradas"
# De afuera solo se entra por SSH. adb no pasa de esta máquina: quien llega a adb es dueño del Android
ufw allow OpenSSH > /dev/null; ufw default deny incoming > /dev/null; ufw --force enable > /dev/null
if [ -s /root/.ssh/authorized_keys ] || grep -qs . /home/*/.ssh/authorized_keys; then printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\nPermitRootLogin prohibit-password\n' > /etc/ssh/sshd_config.d/10-lurveta.conf; systemctl reload ssh 2> /dev/null || true; else echo "   Aviso: todavía entras con contraseña. Pon tu llave SSH y vuelve a correr esto"; fi
docker network inspect $RED > /dev/null 2>&1 || docker network create --subnet 172.30.7.0/24 $RED > /dev/null
cat > /usr/local/sbin/lurveta-puertas <<'P'
#!/bin/sh
# El Android sale a internet, pero no llega a esta máquina, a su red de adentro ni a los datos del proveedor
iptables -w -N LURVETA 2> /dev/null || iptables -w -F LURVETA
iptables -w -A LURVETA -m conntrack --ctstate ESTABLISHED,RELATED -j RETURN
for r in 10.0.0.0/8 172.16.0.0/12 192.168.0.0/16 169.254.0.0/16 100.64.0.0/10; do iptables -w -A LURVETA -d $r -j DROP; done
iptables -w -A LURVETA -j RETURN
iptables -w -C DOCKER-USER -s 172.30.7.0/24 -j LURVETA 2> /dev/null || iptables -w -I DOCKER-USER -s 172.30.7.0/24 -j LURVETA
iptables -w -C INPUT -s 172.30.7.0/24 -m conntrack --ctstate NEW -j DROP 2> /dev/null || iptables -w -I INPUT -s 172.30.7.0/24 -m conntrack --ctstate NEW -j DROP
P
chmod 755 /usr/local/sbin/lurveta-puertas
printf '[Unit]\nDescription=Puertas de la casa de Nexa\nAfter=docker.service\nPartOf=docker.service\n[Service]\nType=oneshot\nRemainAfterExit=yes\nExecStart=/usr/local/sbin/lurveta-puertas\n[Install]\nWantedBy=docker.service\n' > /etc/systemd/system/lurveta-puertas.service
systemctl daemon-reload; systemctl enable -q lurveta-puertas; systemctl restart lurveta-puertas

echo "4/5 · El Android"
mkdir -p $DATOS; chmod 700 $DATOS; docker pull -q "$IMAGEN" > /dev/null; docker rm -f $NOMBRE > /dev/null 2>&1 || true
# «privileged» es lo que pide redroid: por eso este servidor no guarda nada más y está aparte de producción
docker run -d --name $NOMBRE --restart unless-stopped --privileged --network $RED --dns 1.1.1.1 --dns 9.9.9.9 --memory "${LIMITE}m" --log-opt max-size=10m --log-opt max-file=2 -v $DATOS:/data -p 127.0.0.1:5555:5555 "$IMAGEN" \
    androidboot.redroid_width=1080 androidboot.redroid_height=2376 androidboot.redroid_dpi=440 androidboot.redroid_fps=15 androidboot.redroid_gpu_mode=guest androidboot.use_memfd=1 > /dev/null
A="adb -s 127.0.0.1:5555"; LISTO=
for i in $(seq 1 100); do adb connect 127.0.0.1:5555 > /dev/null 2>&1 || true; [ "$(timeout 10 $A shell getprop sys.boot_completed 2> /dev/null | tr -d '\r')" = 1 ] && { LISTO=1; break; }; sleep 3; done
[ -n "$LISTO" ] || { echo "El Android no arrancó. Esto dijo:"; docker ps -a --filter name=$NOMBRE; docker logs --tail 30 $NOMBRE; dmesg | tail -15; exit 1; }

echo "5/5 · Lurveta OS y Nexa"; sleep 5
# Encender el inicio de Lurveta OS pide ser administrador del Android; al acabar se deja de serlo
dueno() { $A "$1" > /dev/null 2>&1 || true; sleep 4; for _ in $(seq 1 20); do adb connect 127.0.0.1:5555 > /dev/null 2>&1 || true; timeout 10 $A shell true 2> /dev/null && return 0; sleep 1; done; echo "Se perdió la conexión con el Android"; exit 1; }
dueno root
$A install -r -g "$OS_APK" | tail -1; $A shell pm enable com.lurveta.os/com.lurveta.os.Casa > /dev/null; $A shell cmd package set-home-activity com.lurveta.os/com.lurveta.os.Casa > /dev/null
if [ -n "$NEXA_APK" ]; then $A install -r -g "$NEXA_APK" | tail -1; $A shell settings put secure enabled_accessibility_services com.lurveta.nexa/com.lurveta.nexa.ManosNexa; $A shell settings put secure accessibility_enabled 1
    $A shell cmd notification allow_listener com.lurveta.nexa/com.lurveta.nexa.MensajesNexa; $A shell appops set com.lurveta.nexa WRITE_SETTINGS allow; fi
$A shell settings put global stay_on_while_plugged_in 7; $A shell svc power stayon true; $A shell settings put system screen_off_timeout 2147483647; $A shell input keyevent 3; dueno unroot
install -m 755 "$AQUI/casa.sh" /usr/local/bin/casa
echo "Listo. Para verla desde tu computador, sigue el paso 4 de LEEME.md"
