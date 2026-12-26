import sys
f=sys.argv[1];s=open(f,encoding='utf8').read()
job='''  # Fila 13 (pruebas independientes): las listas de los planes con todo encendido, leídas del servidor de la 0.7. No toca ningún servidor
  fila13:
    name: Fila 13 · planes con todo encendido
    runs-on: ubuntu-latest
    timeout-minutes: 12
    permissions:
      contents: write
    steps:
      - uses: actions/checkout@fbc6f3992d24b796d5a048ff273f7fcc4a7b6c09 # v5
      - uses: actions/setup-node@a0853c24544627f65ddf259abe73b1d18a591444 # v5
        with:
          node-version: 22
      - name: Playwright
        working-directory: test/real
        run: |
          npm ci --no-audit --no-fund
          npx playwright install --with-deps chromium
      - name: Listas de Premium y Avanzado
        run: |
          set -o pipefail
          mkdir -p "$RUNNER_TEMP/f13"
          git fetch -q --depth 1 origin claude/nexa-creador-servidor
          git show FETCH_HEAD:modulos/nexus/planApp.js > "$RUNNER_TEMP/planApp.js"
          echo "planApp.js de claude/nexa-creador-servidor $(git rev-parse --short FETCH_HEAD)"
          PLANAPP="$RUNNER_TEMP/planApp.js" CAPTURAS="$RUNNER_TEMP/f13" node apps/nexa-android/pruebas/orbita/fila13.cjs 2>&1 | tee "$RUNNER_TEMP/f13/fila13.txt"
      - name: Publicar capturas
        if: always()
        run: |
          cd "$RUNNER_TEMP/f13"
          git init -q && git checkout -q -b capturas-nexa-pruebas-fila13
          git -c user.name=ci -c user.email=ci@lurveta.com add -A
          git -c user.name=ci -c user.email=ci@lurveta.com commit -qm "Fila 13: ${GITHUB_SHA::7}"
          git push -f "https://x-access-token:${{ github.token }}@github.com/${{ github.repository }}" capturas-nexa-pruebas-fila13

'''
assert s.count('\n  emulador:\n')==1
s=s.replace('\n  emulador:\n','\n'+job+'  emulador:\n',1)
open(f,'w',encoding='utf8').write(s)
