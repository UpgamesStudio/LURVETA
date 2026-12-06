'use strict';
// Puerto libre para levantar index.js en una prueba: lo asigna el sistema (sin choques con otro proceso)
// y se descartan los que fetch/Chromium bloquean («bad port»: 6697 tumbó la CI de main).
const net = require('net');
const BLOQUEADOS = new Set([1, 7, 9, 11, 13, 15, 17, 19, 20, 21, 22, 23, 25, 37, 42, 43, 53, 69, 77, 79, 87, 95, 101, 102, 103, 104, 109, 110, 111, 113, 115, 117, 119, 123, 135, 137, 139, 143, 161, 179, 389, 427, 465, 512, 513, 514, 515, 526, 530, 531, 532, 540, 548, 554, 556, 563, 587, 601, 636, 989, 990, 993, 995, 1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669, 6679, 6697, 10080]);
const uno = () => new Promise((ok, mal) => { const s = net.createServer().once('error', mal).listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
async function puertoLibre() {
    for (let i = 0; i < 20; i++) { const p = await uno(); if (!BLOQUEADOS.has(p)) return p; }
    throw new Error('No hay puerto libre');
}
module.exports = { puertoLibre, BLOQUEADOS };
