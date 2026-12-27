# El navegador, para Railway (Root Directory: esta carpeta). No tiene claves, archivos ni sesiones de nadie.
# Chromium de Debian: al reconstruirla sin caché trae los arreglos de seguridad del día.
FROM node:22-trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends chromium-headless-shell ca-certificates fonts-liberation tini && rm -rf /var/lib/apt/lists/* \
 && rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn* \
 && useradd -u 10001 -M -s /usr/sbin/nologin navegador \
 && find / -xdev -perm /6000 -type f -exec chmod a-s {} +
COPY guardia.js salida.js /app/
# BARRER: aquí adentro todo lo que no sea la guardia es del navegador, y se acaba al terminar cada encargo
ENV BARRER=1 NODE_OPTIONS=--max-old-space-size=128
USER 10001
ENTRYPOINT ["/usr/bin/tini", "--", "node", "/app/guardia.js"]
