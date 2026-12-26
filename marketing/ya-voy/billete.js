#!/usr/bin/env node
/** papel/billete.png: un billete de muestra como el que enseña la app en su cámara (toma «mirar» de ../nexa-futuro). */
'use strict';
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1150, height: 520 } });
  await p.setContent(`<body style="margin:0;background:#a78bda;font:800 210px sans-serif;color:#2f2163"><div style="position:absolute;inset:26px;border:12px solid #8468bf;border-radius:18px"></div>
    <b style="position:absolute;left:80px;top:80px;line-height:1">50</b><b style="position:absolute;left:86px;top:318px;font-size:100px;line-height:1">MIL</b><b style="position:absolute;left:420px;top:92px;font-size:44px;letter-spacing:4px;opacity:.7">MUESTRA</b>
    <i style="position:absolute;right:120px;top:120px;width:280px;height:280px;border-radius:50%;background:#8468bf"></i><i style="position:absolute;right:170px;top:170px;width:180px;height:180px;border-radius:50%;background:#d6c8f5"></i>`);
  fs.mkdirSync(path.join(__dirname, 'papel'), { recursive: true }); await p.screenshot({ path: path.join(__dirname, 'papel/billete.png') }); await b.close();
})();
