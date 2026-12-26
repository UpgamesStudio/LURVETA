import re,sys
src,dst,rama,tramos,par=sys.argv[1:6]
T=tramos.split(',')
s=open(src).read()
s=re.sub(r"tramo: \[.*?\]","tramo: "+str(T),s)
s=re.sub(r"for t in 04 05 06[ 0-9]*; do","for t in "+" ".join(T)+"; do",s)
s=re.sub(r"RAMA_CAPTURAS: .*","RAMA_CAPTURAS: capturas-"+rama.split('/')[1],s)
s=re.sub(r"on:\n  pull_request:\n    paths:\n(      - .*\n)+","on:\n  push:\n    branches: ['"+rama+"']\n",s)
s=re.sub(r"max-parallel: .*","max-parallel: "+par,s)
s=re.sub(r"  # La interfaz en un navegador con tamaño de celular\..*?(?=\n  emulador:)","",s,flags=re.S)
s=re.sub(r"      - name: Interfaz \(API y voz simuladas\)\n        run: \|\n(          .*\n)+","",s)
s=re.sub(r"      - name: Playwright\n        working-directory: test/real\n        run: \|\n(          .*\n)+","",s)
open(dst,'w').write(s)
