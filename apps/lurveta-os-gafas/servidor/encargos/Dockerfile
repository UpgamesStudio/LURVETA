# Quien toma los encargos y maneja el navegador, para Railway (Root Directory: esta carpeta). En un Ubuntu propio se usa encargos.sh.
# No abre ningún puerto. Su clave llega en CLAVE_CASA, nunca en la imagen.
FROM node:22-trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends tini && rm -rf /var/lib/apt/lists/* \
 && rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn* \
 && useradd -u 10002 -M -s /usr/sbin/nologin trabajador && install -d -o 10002 -m 700 /encargos \
 && find / -xdev -perm /6000 -type f -exec chmod a-s {} +
COPY encargos.js navegador.js /app/
ENV LURVETA=https://api.lurveta.com NAVEGADOR=http://navegador.railway.internal:9222 CARPETA=/encargos NODE_OPTIONS=--max-old-space-size=128
USER 10002
ENTRYPOINT ["/usr/bin/tini", "--", "node", "/app/encargos.js"]
