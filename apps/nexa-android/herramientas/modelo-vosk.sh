#!/bin/bash
# 0.6.1: pone el modelo español pequeño de Vosk dentro de la app (assets/vosk-es) antes de compilar.
# Se baja de la fuente oficial, con la versión fija y su suma de comprobación: si no coincide, no se compila.
# El modelo no se guarda en el repositorio (está en .gitignore).
set -euo pipefail
VERSION="vosk-model-small-es-0.42"
SHA256="09b239888f633ef2f0b4e09736e3d9936acfd810bc65d53fad45261762c6511f"
DESTINO="$(cd "$(dirname "$0")/.." && pwd)/android/app/src/main/assets/vosk-es"
TMP="$(mktemp -d)"
for i in 1 2 3; do
  curl -fsSL -o "$TMP/m.zip" "https://alphacephei.com/vosk/models/$VERSION.zip" && break
  echo "intento $i de bajar el modelo falló"; sleep 20
done
echo "$SHA256  $TMP/m.zip" | sha256sum -c - || { echo "La suma del modelo no coincide: no se usa"; exit 1; }
unzip -q "$TMP/m.zip" -d "$TMP"
rm -rf "$DESTINO" && mkdir -p "$DESTINO"
cp -r "$TMP/$VERSION/." "$DESTINO/"
# Solo lo que Vosk necesita para reconocer (sin el README de ejemplo)
rm -f "$DESTINO/README"
echo "modelo $VERSION en la app: $(du -sh "$DESTINO" | cut -f1)"
