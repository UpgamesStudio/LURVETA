#!/usr/bin/env bash
# La versión pública de Nexa no lleva el inicio: ni apagado. Uso: no-en-la-publica.sh <apk pública>
set -eu
D="$(mktemp -d)"; trap 'rm -rf "$D"' EXIT; unzip -q "$1" -d "$D"
# El manifiesto y los recursos guardan el texto en UTF-16 o UTF-8; las clases, en UTF-8
python3 - "$D" <<'PY'
import os,sys
mal=[]
for r,_,fs in os.walk(sys.argv[1]):
    for f in fs:
        b=open(os.path.join(r,f),'rb').read()
        for t in ('com.lurveta.os.Casa','com.lurveta.os.InicioActivity','com/lurveta/os/InicioActivity','com.lurveta.os.CamaraManoActivity','com/lurveta/os/CamaraManoActivity'):
            if t.encode() in b or t.encode('utf-16-le') in b: mal.append(f+': '+t)
print('\n'.join('✗ '+x for x in mal) if mal else '✓ la pública no trae el inicio ni la cámara con la mano'); sys.exit(1 if mal else 0)
PY
