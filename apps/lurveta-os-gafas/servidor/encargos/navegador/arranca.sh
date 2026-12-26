#!/usr/bin/env bash
# El encierro es el contenedor: sin permisos, sin disco, sin red interna y vacío en cada encargo. Por eso Chromium va sin el suyo,
# que aquí pediría permisos de más. Solo escucha adentro; socat lo acerca a la red privada que comparte con la casa.
set -eu; B=$(command -v chromium-headless-shell || command -v chromium)
"$B" --headless --no-sandbox --disable-gpu --disable-dev-shm-usage --no-first-run --disable-extensions --disable-sync --mute-audio --lang=es-CO \
  --disable-background-networking --disable-component-update --deny-permission-prompts --force-webrtc-ip-handling-policy=disable_non_proxied_udp \
  --user-data-dir=/tmp/perfil --remote-debugging-address=127.0.0.1 --remote-debugging-port=9221 ${EXTRA:-} about:blank 2> /dev/null &
C=$!; socat TCP-LISTEN:9222,fork,reuseaddr TCP:127.0.0.1:9221 & wait $C   # al cerrarse Chromium termina el contenedor, y Docker arranca otro vacío
