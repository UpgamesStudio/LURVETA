'use strict';
// Arma un Word, un PDF, un Excel y un PowerPoint como los de una persona, los ABRE con LibreOffice y mira que esté todo lo escrito.
// Necesita soffice y poppler-utils (pdftotext, pdfinfo): corre aparte en GitHub, no en `npm test`.
// node test/documentosAbren.js [carpeta donde dejarlos]
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { execFileSync } = require('node:child_process');
const corre = (que, ...con) => execFileSync(que, con, { encoding: 'utf8', timeout: 180000, stdio: ['ignore', 'pipe', 'pipe'] });
const llano = s => String(s).normalize('NFD').replace(/[\u0300-\u036f\u00ad]/g, '').replace(/ﬁ/g, 'fi').replace(/ﬂ/g, 'fl').toLowerCase();
// Los miles van sin separador: LibreOffice escribe 1.415.000 o 1,415,000 según el idioma del equipo que lo abre
const sinMiles = s => String(s).replace(/(?<=\d)[.,\u00a0](?=\d{3}(?!\d))/g, '');
const palabras = s => [...new Set(sinMiles(llano(s)).match(/[a-zñ]{4,}|\d[\d.,]*\d/g) || [])];

/** Abre el archivo y devuelve lo que se lee y cuántas páginas tiene. Lanza si no abre. */
function abrir(archivo, dir) {
    let pdf = archivo;
    if (!archivo.endsWith('.pdf')) {
        corre('soffice', `-env:UserInstallation=file://${dir}/perfil`, '--headless', '--convert-to', 'pdf', '--outdir', path.join(dir, 'abiertos'), archivo);
        pdf = path.join(dir, 'abiertos', path.basename(archivo).replace(/\.\w+$/, '.pdf'));
        if (!fs.existsSync(pdf)) throw new Error('LibreOffice no lo pudo abrir');
    }
    return { texto: corre('pdftotext', '-layout', pdf, '-'), paginas: +(/Pages:\s+(\d+)/.exec(corre('pdfinfo', pdf)) || [])[1] || 0 };
}

async function main() {
    const { documento } = require('../modulos/creaciones/nucleo/documentos'), M = require('./datos/creaciones.json');
    const dir = path.resolve(process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'documentos-'))); fs.mkdirSync(dir, { recursive: true });
    const CASOS = [['word', 'w1'], ['word', 'w2'], ['pdf', 'w3'], ['pdf', 'w4'], ['excel', 'x1', ['1415000']], ['excel', 'x3'], ['presentacion', 'p1'], ['presentacion', 'p4']];
    let mal = 0; const nota = (b, t, d) => { console.log(`  ${b ? '✓' : '✗'} ${t}${b ? '' : ` → ${d}`}`); if (!b) mal++; };
    for (const [tipo, k, tambien = []] of CASOS) {
        try {
            const r = await documento(tipo, JSON.parse(JSON.stringify(M[k]))); if (!r.ok) { nota(false, `${tipo} ${k}`, JSON.stringify(r)); continue; }
            const archivo = path.join(dir, `${k}.${r.ext}`); fs.writeFileSync(archivo, r.datos);
            const a = abrir(archivo, dir), hay = sinMiles(llano(a.texto)).replace(/-\s*\n\s*/g, ''), junto = hay.replace(/\s+/g, '');
            // `leer` agrega palabras suyas para la voz («falta», «lámina 2», «por confirmar», «para firmar»): no están en el papel
            const debe = palabras(r.leer).filter(x => !/^(?:falta|lamina|laminas|confirmar|hoja|total|para|firmar)$/.test(x)), no = debe.filter(x => !hay.includes(x) && !junto.includes(x));
            nota(debe.length >= 5 && no.length <= debe.length * 0.05, `${tipo} «${M[k].titulo}»: abre y trae lo escrito (${debe.length - no.length} de ${debe.length} palabras)`, no.slice(0, 15).join(', '));
            nota(tipo === 'presentacion' ? a.paginas === M[k].laminas.length + 1 : a.paginas >= 1 && a.paginas <= 12, `  páginas: ${a.paginas}`, `esperaba ${tipo === 'presentacion' ? M[k].laminas.length + 1 : '1 a 12'}`);
            for (const t of tambien) nota(hay.includes(t), `  dice ${t}`, a.texto.slice(0, 400));
            nota(!/undefined|\[object|NaN|\[\[|#(?:REF|NAME|VALUE|DIV)/.test(a.texto), '  sin restos de programa ni fórmulas rotas', (a.texto.match(/.{0,40}(?:undefined|\[object|NaN|\[\[|#(?:REF|NAME|VALUE|DIV)).{0,40}/) || [])[0]);
        } catch (e) { nota(false, `${tipo} ${k}`, String(e.stderr || e.message).slice(0, 400)); }
    }
    console.log(mal ? `\n${mal} mal` : '\nTodos abren'); process.exit(mal ? 1 : 0);
}
if (require.main === module) main(); else module.exports = { abrir, palabras };
