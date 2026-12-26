# Chromium de Debian: al reconstruirla trae los arreglos de seguridad del día. No tiene claves, archivos ni sesiones de nadie
FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends chromium-headless-shell ca-certificates fonts-liberation socat tini && rm -rf /var/lib/apt/lists/* \
 && useradd -u 10001 -M -s /usr/sbin/nologin navegador
COPY arranca.sh /arranca.sh
USER 10001
ENTRYPOINT ["/usr/bin/tini", "-g", "--", "/bin/bash", "/arranca.sh"]
