/**
 * creaciones/hacer.js — De un pedido hablado a una página, un modelo 3D o un documento.
 *
 * La IA solo llena datos con un formato exacto; todo lo que se ve o se descarga lo arma el código de nucleo/. Así no puede meter
 * scripts, enlaces ni fórmulas, y los totales los saca el servidor. Lo que se niega a hacer está en nucleo/filtro.js y vetoPedido.
 */
'use strict';
const fs = require('node:fs'), path = require('node:path');
const Pagina = require('./nucleo/pagina'), { ESQUEMA } = require('./nucleo/esquema-pagina'), { ESQUEMA3D } = require('./nucleo/esquema-3d'), { ESQUEMA_DOC, ESQUEMA_HOJA, ESQUEMA_PRES } = require('./nucleo/esquema-doc');
const { revisar } = require('./nucleo/filtro'), { ordenar } = require('./nucleo/ordenar'), Datos = require('./datos'), Fuentes = require('./fuentes'), Moldes = require('./moldes'), Saber = require('./saber'), Voz = require('./voz');
const CLASES = ['pagina', 'modelo', 'word', 'pdf', 'excel', 'presentacion'], DOCUMENTOS = ['word', 'pdf', 'excel', 'presentacion'];
const texto = f => fs.readFileSync(path.join(__dirname, 'nucleo', f), 'utf8');
// Cómo se pega y qué forma tiene una pieza nueva: lo mismo que al armar desde cero
function INSTR3D() { const t = texto('instrucciones-3d.txt'), a = t.indexOf('Cómo se ubica'), b = t.indexOf('\nCalidad'); return '\n' + t.slice(a, b); }
const INSTR = { pagina: texto('instrucciones-pagina.txt'), modelo: texto('instrucciones-3d.txt'), doc: texto('instrucciones-doc.txt') }, MOLDE = texto('instrucciones-molde.txt') + INSTR3D();
const ESQ = { pagina: ESQUEMA, modelo: ESQUEMA3D, word: ESQUEMA_DOC, pdf: ESQUEMA_DOC, excel: ESQUEMA_HOJA, presentacion: ESQUEMA_PRES };
const TOPE = { pagina: 3000, modelo: 8000, word: 4000, pdf: 4000, excel: 4000, presentacion: 4000 };
// Se cargan al usarlos: con la función apagada no ocupan memoria
let rev; const revisor = () => (rev = rev || require('./armado/revisor3d.cjs'));
let doc; const documentos = () => (doc = doc || require('./nucleo/documentos'));
const cifra = n => new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 }).format(n), HABLA = { mm: 'milímetros', cm: 'centímetros', m: 'metros' };

/** Lo que Nexa dice de un modelo: qué es, cuánto mide y qué hace cada pieza. */
const UNOS = 'cero una dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuna veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve'.split(' '), DIEZ = { 3: 'treinta', 4: 'cuarenta', 5: 'cincuenta', 6: 'sesenta' };
const letras = n => UNOS[n] || (DIEZ[Math.floor(n / 10)] ? DIEZ[Math.floor(n / 10)] + (n % 10 ? ' y ' + UNOS[n % 10] : '') : String(n));
/** Las piezas las cuenta el código, no la IA, con las repetidas, igual que el visor: «en treinta y nueve piezas». */
const cuentaBien = (voz, n) => String(voz || '').replace(/(?<=^|[^\p{L}\d])(?:\d{1,3}|(?:treinta|cuarenta|cincuenta|sesenta) y \p{L}+|\p{L}+)(?= piezas(?!\p{L}))/giu, v => { const k = v.toLowerCase(); return /^\d+$/.test(k) || UNOS.includes(k) || Object.values(DIEZ).includes(k) || / y /.test(k) ? letras(n) : v; });
function deModelo(j) {
    const m = revisor().armar(j), u = HABLA[m.unidad], T = m.total.isEmpty() ? null : { x: m.total.max.x - m.total.min.x, y: m.total.max.y - m.total.min.y, z: m.total.max.z - m.total.min.z };
    const piezas = m.piezas.map(p => ({ nombre: p.nombre, veces: p.veces, dice: [p.veces > 1 ? `Son ${p.veces} iguales.` : '', p.para_que && p.para_que.replace(/[.\s]*$/, '.'), p.medidas.length ? p.medidas.map(([a, v]) => `${a}: ${cifra(v)}`).join(', ') + ` ${u}.` : ''].filter(Boolean).join(' ') }));
    const leer = [m.nombre + '.', m.descripcion, T && `Mide ${cifra(T.x)} de ancho, ${cifra(T.y)} de alto y ${cifra(T.z)} de fondo, en ${u}.`, m.supuse.length ? `Supuse: ${m.supuse.join('; ')}.` : '', ...piezas.map(p => `${p.nombre}. ${p.dice}`)].filter(Boolean).join('\n');
    return { mide: T ? `${cifra(T.x)} de ancho, ${cifra(T.y)} de alto y ${cifra(T.z)} de fondo, en ${u}` : '', total: m.piezas.reduce((a, p) => a + (p.veces || 1), 0), titulo: m.nombre, voz: cuentaBien(m.voz, m.piezas.reduce((a, p) => a + (p.veces || 1), 0)), leer, piezas, avisos: m.avisos, n: m.piezas.length };
}

/** Un JSON de la IA, revisado y contado. No arma el archivo de los documentos: eso se hace al descargarlo. */
async function leido(clase, j) {
    if (clase === 'pagina') { const r = Pagina.crear(j); return r.ok ? { ok: true, vista: r.pagina, titulo: r.pagina.titulo, voz: Datos.totalDicho(r.pagina.voz, r.pagina.bloques.filter(b => b.tipo === 'cuentas').map(b => b.total)), leer: Pagina.enTexto(r.pagina), faltan: r.pagina.faltan, avisos: r.problemas } : { ok: false, veto: r.veto }; }
    if (clase === 'modelo') { const r = deModelo(j), veto = revisar(r.leer, { modelo: true }); if (veto) return { ok: false, veto }; return r.n ? { ok: true, ...r, faltan: [], sueltas: r.avisos.filter(a => /^(suelta|dos piezas|pieza sin|«)/.test(a)) } : { ok: false }; }
    const r = await documentos().documento(clase, j); if (!r.ok) return { ok: false, veto: r.veto };
    return { ok: true, vista: r.limpio, titulo: r.limpio.titulo.replace(/\[\[|\]\]/g, ''), voz: r.voz, leer: r.leer, faltan: r.faltan, nombre: r.nombre, laminas: r.limpio.laminas ? r.limpio.laminas.length + 1 : undefined, decir: r.limpio.laminas ? r.limpio.laminas.map(l => l.decir).join('\n') : '' };
}

/** ¿Se puede pedir esto? null, o { decir }. Se mira antes de gastar. */
function noVa(clase, pedido) { return clase === 'modelo' ? revisar(pedido, { pedido: true, modelo: true }) : DOCUMENTOS.includes(clase) ? documentos().vetoPedido(pedido) : revisar(pedido, { pedido: true }); }

// La revisión: Nexa mira lo que hizo y lo corrige hasta que quede bien, con 20 vueltas como tope, nunca como meta (dueño, 25 dic 2026).
// Para antes si lleva SIN_MEJORA vueltas sin arreglar nada, o si se acaba el tiempo o el gasto de esa creación.
const REVISION = Object.freeze({ vueltas: 20, sinMejora: 3, ms: 10 * 60e3, usd: { pagina: 0.02, modelo: 0.05, documento: 0.02 } });
const PRECIO = { entrada: 0.33e-6, salida: 0.71e-6 }, usd = u => u.entrada * PRECIO.entrada + u.salida * PRECIO.salida;   // el modelo grande, en dólares por token
const HOY = () => new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Bogota' }).format(new Date()).replace(',', '');
// De dónde salieron los datos: lo pone el código al final, y se quita antes de que la IA vuelva a tocar la creación
const NOTA = /^(?:Fuente: Wikipedia|No encontré dónde comprobar)/;
const sinNota = j => !j ? j : { ...j, ...(Array.isArray(j.bloques) ? { bloques: j.bloques.filter(b => !(b?.tipo === 'nota' && NOTA.test(b.texto))) } : {}), ...(Array.isArray(j.laminas) ? { laminas: j.laminas.filter(l => !(l?.lamina?.tipo === 'puntos' && NOTA.test(l.lamina.puntos?.[0]))) } : {}) };
const conNota = (clase, j, texto) => clase === 'presentacion' ? { ...j, laminas: [...(j.laminas || []), { lamina: { tipo: 'puntos', titulo: 'De dónde salen los datos', puntos: [texto] }, para_decir: texto }] } : { ...j, bloques: (b => { let k = b.length; while (k && b[k - 1]?.tipo === 'firmas') k--; return [...b.slice(0, k), { tipo: 'nota', titulo: null, texto }, ...b.slice(k)]; })(j.bloques || []) };
/**
 * → { ok, json, ...leido, uso, fallas } o { ok:false, veto?, motivo }. Con `anterior` y `cambio`, corrige lo que ya había.
 * `fallas` es lo que no logró después de revisarse: [] quiere decir que pasó todas las comprobaciones. `alVivir(vuelta)` se llama en
 * cada vuelta, para renovar el turno y mostrar en cuál va.
 */
async function hacer(o) {
    const r = await hacerlo(o); if (!r.ok) return r; const { voz: suya, vista, avisos: _, ajuste, base, avisa, ...m } = r;
    return { ...m, voz: [Voz.decir(o.clase, { x: r, json: r.json, pagina: vista, limpio: vista, anterior: o.anterior, ajuste, base }), avisa].filter(Boolean).join(' ') };
}
const dormir = ms => new Promise(q => setTimeout(q, ms));
async function hacerlo({ clase, pedido, anterior = null, cambio = '', llm: proveedor = require('../nexus/llm'), buscar = Fuentes.buscar, buscarHechos = Fuentes.hechos, articulos = Fuentes.articulos, alVivir = async () => {}, topes = REVISION, seguir = null }) {
    // Con el celular apagado hay tiempo: si el proveedor pide esperar por el cupo del minuto, se espera en vez de rendirse. Si falta más
    // de un minuto (el cupo del día), no se queda esperando aquí: vuelve a la fila, que la retoma más tarde
    let cortada = false; const caidas0 = Fuentes.estado.caidas; const llm = { ...proveedor, completar: async o => { for (let k = 0; ; k++) { const r = await proveedor.completar({ modelos: proveedor.MODELOS?.slice(0, 1), ...o }); if (r) return r; cortada = true; if (k >= 3 || !proveedor.espera) return r; const ms = proveedor.espera(); if (!ms || ms > 65e3 || Date.now() - t0 + ms > topes.ms) return r; cortada = false; await alVivir(uso.vueltas + 1); await dormir(Math.min(ms, 65e3) + 1500); } } };
    const { comprobar } = require('./comprobar'), esDoc = DOCUMENTOS.includes(clase), t0 = Date.now(), uso = { entrada: 0, salida: 0, vueltas: 0, ...seguir?.uso }, tope = topes.usd[esDoc ? 'documento' : clase];
    const sistema = { role: 'system', content: INSTR[esDoc ? 'doc' : clase].replace('{HOY}', HOY()) }, dijo = Datos.resueltas([pedido, cambio].filter(Boolean).join('. ')),
        quiere = (esDoc ? `Tipo de archivo: ${clase}. Pedido: ` : '') + pedido + (clase === 'modelo' ? '' : `\n\nFechas ya resueltas por el sistema, úsalas tal cual: ${dijo.join('; ')}.`);
    anterior = sinNota(anterior);
    const pedir = async o => { await alVivir(uso.vueltas + 1); const r = await llm.completar(o); if (r) { uso.vueltas++; uso.entrada += r.uso?.entrada || 0; uso.salida += r.uso?.salida || 0; } return r; };
    // Lo de cultura general se consulta antes de escribir
    // `seguir`: lo que alcanzó a hacer antes de que se acabara la IA. Se sigue desde ahí: empezar de cero gastaría otra vez lo poco que queda para todos
    let plan = seguir?.plan || null, consultado = null, debe = []; if (!anterior && clase !== 'modelo' && !Datos.pideSuyo(clase, pedido)) { const p = plan ||= Saber.parse(await pedir(Saber.plan(pedido))); if (p) { debe = p.no_puede_faltar || []; if (Array.isArray(p.articulos)) { const l = await articulos(p.articulos, { tema: p.tema || Fuentes.tema(pedido) }).catch(() => []); consultado = l.length || !p.articulos.length ? l : null; } } }
    const conFuente = consultado?.length ? `\n\nEsto dice la Wikipedia. Toda fecha, cifra, nombre o hecho que escribas sale de aquí; si algo no está aquí, cuéntalo sin cifra. Lo que no encuentres no se le pregunta a la persona ni se deja un cuadro vacío: no pongas esa columna o esa fila. No lo copies, explícalo:\n${Saber.contexto(consultado, pedido, esDoc ? 4600 : 5200)}${debe.length ? `\n\nNo puede faltar: ${debe.slice(0, 5).join('; ')}. Haz una parte para cada cosa, en ese orden, y nada más: una página corta y cierta vale más que una larga. Si aquí no hay con qué contar una, no la pongas.` : ''}` : '';
    let pide = anterior ? `Esto es lo que ya hay:\n${JSON.stringify(anterior)}\n\nLa persona pide este cambio: ${cambio}\n\nDevuelve todo completo con SOLO ese cambio. Lo demás queda idéntico, palabra por palabra, menos una frase que con el cambio ya sería falsa.` : quiere + conFuente;
    // Groq rechaza un pedido si lo que se manda más lo que se le deja escribir pasa del cupo por minuto de la cuenta (8.000 en el plan
    // gratis, probado el 26 dic 2026): se le deja escribir lo que quepa. Con pago por uso el cupo es mucho mayor y manda TOPE.
    const cabe = pide => Math.max(2000, Math.min(TOPE[clase], (llm.cupoMinuto?.() || 8000) - Math.ceil((sistema.content.length + pide.length + JSON.stringify(ESQ[clase]).length) / 3.2) - 50));
    let mejor = null, sinMejora = 0; const peso = l => l.reduce((a, x) => a + x.peso, 0);
    const pedirle = async (pide, esfuerzo) => { const r = await llm.completar({ mensajes: [sistema, { role: 'user', content: pide }], esquema: { nombre: clase, forma: ESQ[clase] }, maxTokens: cabe(pide), temperatura: 0.3, esfuerzo, timeout: 75_000 }); if (r) { uso.vueltas++; uso.entrada += r.uso?.entrada || 0; uso.salida += r.uso?.salida || 0; } return r; };
    // Un dato roto no tumba nada: se intenta otra vez
    const mirar = async r => { let j = ordenar(clase, require('../nexus/llm').parsearJSON(r.mensaje?.content)); if (!j) return {}; return medir(Datos.confirma(sinNota(anterior ? j : Datos.arreglar(clase, Datos.fechaDeCarta(clase, j, pedido), pedido, undefined, consultado || [])), [pedido, cambio].join('. '))); };
    const medir = async j => { try { const x = await leido(clase, j); return { x, j, fallas: x.ok ? await comprobar(clase, j, x, pedido, { doc: esDoc ? documentos() : null, vivo: !anterior, cambio }) : null }; } catch (_) { return {}; } };
    /**
     * Nada falso dicho como cierto. Las cifras y fechas las compara el código con lo consultado y con el artículo de cada hecho; los pasos se
     * ordenan aparte y un quiz se responde otra vez sin ver la clave. Pedirle a la IA que buscara sus propios errores no sirvió: de 26 que dijo
     * en la prueba real, casi todos eran falsos o inventaban datos (26 dic 2026). Lo que al final siga sin sustento se quita, y se dice.
     */
    async function verificar(m) {
        const cabeOtra = () => uso.vueltas < topes.vueltas && Date.now() - t0 <= topes.ms && usd(uso) < tope, suyo = Datos.esSuyo(clase, m.json, pedido) || !anterior && Datos.pideSuyo(clase, pedido), persona = [pedido, cambio].filter(Boolean).join('. '), fuentes = suyo ? [] : consultado || await buscar(m.titulo).catch(() => []);
        let extras = [], F = ''; const junta = async q => { if (!suyo) { const l = Datos.renglones(q.leer + (q.decir ? '\n' + q.decir : '')), nuevos = await buscarHechos(l, Fuentes.tema(q.titulo)).catch(() => []); extras = [...extras, ...nuevos.filter(n => !extras.some(e => e.titulo === n.titulo) && !fuentes.some(e => e.titulo === n.titulo && e.texto.length >= n.texto.length))]; } F = [...fuentes, ...extras].map(x => x.texto).join('\n'); };
        await junta(m);
        const dudas = q => { if (!F) return []; const deHacer = Saber.PASOS(q.json).flatMap(b => b.pasos.map(p => Datos.llano(p.que).slice(0, 40))), pasos = l => deHacer.some(p => p && Datos.llano(l).includes(p)); const todo = q.leer + (q.decir ? '\n' + q.decir : ''), quiz = new Set((q.json.bloques || []).flatMap(b => b?.preguntas || []).map(p => Datos.llano(p?.pregunta).slice(0, 60))), libre = l => [...quiz].some(p => p && Datos.llano(l).startsWith(p)); return [...Datos.sinSustento(todo, [persona, ...dijo, F].join('\n'), { libre, mas: Datos.dichos(persona) }), ...Datos.fechasSinFuente(todo, F, `${q.titulo} ${fuentes[0]?.titulo || ''}`, [persona, ...dijo].join('. ')), ...Datos.choques(todo, [...extras, ...fuentes.slice(1)], [persona, ...dijo].join('. ')), ...Datos.sinRespaldo(todo, F, [persona, ...dijo, q.titulo].join('\n'), { libre: l => libre(l) || pasos(l) })]; };
        const cambia = async (json, mas = {}) => { const q = await medir(json); if (q.x?.ok && q.fallas) { m = { ...m, ...q.x, json, fallas: q.fallas, ...mas }; return true; } return false; };
        // Una fecha que el artículo del propio hecho corrige se corrige aquí mismo
        if (!suyo && !anterior) for (const q of Datos.choques(m.leer, [...extras, ...fuentes.slice(1)], [persona, ...dijo].join('. '))) { const n = Datos.ponFecha(m.json, q, m.leer); if (n) await cambia(n); }
        if (!suyo && !anterior) { const n = Datos.enDuda(m.json, m.leer, [...extras, ...fuentes.slice(1)]); if (n) await cambia(n); }
        // Los pasos, en el orden de quien los hace con las manos
        for (const b of Saber.PASOS(m.json)) if (cabeOtra() && !anterior) { const n = Saber.conOrden(b, Saber.parse(await pedir(Saber.ordenar(pedido, b)))); if (n) await cambia({ ...m.json, bloques: m.json.bloques.map(q => q === b ? n : q) }, { ordenada: true }); }
        const peor = q => peso(q.fallas) + dudas(q).length * 2 + Saber.faltantes(debe, q.leer, pedido).length;
        for (let v = 0; v < 2 && cabeOtra(); v++) {
            const Q = Saber.preguntas(m.json).filter(q => Array.isArray(q?.opciones)), mal = Q.length && cabeOtra() ? Saber.malas(Q, Saber.parse(await pedir(Saber.responder(Q, F ? Fuentes.pedazos(fuentes, m.leer, 3000) : '')))) : [];
            const errores = [...dudas(m).slice(0, 8).map(q => ({ dice: q.frase, problema: `«${q.cifra}» no está en la fuente${q.fuente ? ` así: la fuente dice «${q.fuente}»` : ''}.`, correccion: q.fuente ? 'con lo que dice la fuente' : 'la misma idea sin esa cifra ni esa fecha' })), ...m.fallas.slice(0, 5).map(q => ({ dice: q.frase || '', problema: q.que, correccion: 'corregido' })), ...Saber.faltantes(debe, m.leer, pedido).map(d => ({ dice: '', problema: `Falta ${d}, que es de lo principal.`, correccion: 'agrégalo donde va' })), ...mal.map(q => ({ dice: q.pregunta, problema: 'La respuesta marcada no es la correcta, o hay más de una correcta.', correccion: 'otra pregunta del mismo tema, con una sola respuesta segura' }))];
            if (!errores.length) break;
            let salio = false; if (cabeOtra()) {
                await alVivir(uso.vueltas + 1);
                const c = await pedirle(`La persona pidió: ${quiere}${anterior ? `\nDespués pidió este cambio: ${cambio}` : ''}\n\nEsto es lo que hiciste:\n${JSON.stringify(m.json)}\n\nAl comprobarlo salió esto:\n${errores.slice(0, 10).map(e => `- ${e.dice ? `Dice «${String(e.dice).slice(0, 220)}». ` : ''}${String(e.problema).slice(0, 340)} Debe quedar: ${e.correccion}.`).join('\n')}${F ? `\n\nLo que dice la Wikipedia (los datos salen de aquí):\n${consultado?.length ? Saber.contexto(consultado, pedido, 2400) : Fuentes.pedazos(fuentes, m.leer, 2400)}${extras.length ? '\n' + extras.slice(0, 5).map(e => `«${e.titulo}»: ${Datos.frasesDe(e.texto).slice(0, 2).join(' ').slice(0, 240)}`).join('\n') : ''}` : ''}\n\nCorrige solo eso, en todas las partes donde salga, y devuélvelo completo. Lo demás queda idéntico.`, 'low'), q = c ? await mirar(c) : {};
                if (q.x?.ok && q.fallas) { await junta(q.x); const n = { ...m, ...q.x, json: q.j, uso, fallas: q.fallas, corrigio: (m.corrigio || 0) + errores.length }; if (peor(n) < peor(m) || mal.length && peor(n) <= peor(m)) { m = n; salio = true; } }
            }
            if (mal.length && !salio) { const T = new Set(mal.map(q => q.pregunta)), quedan = Q.length - mal.length; if (quedan) await cambia({ ...m.json, bloques: m.json.bloques.map(b => b?.preguntas ? { ...b, preguntas: b.preguntas.filter(q => !T.has(q.pregunta)) } : b).filter(b => !b?.preguntas || b.preguntas.length) }); }
            if (!salio) break;
        }
        // Lo que sigue sin sustento se va. Si al quitarlo se cae la creación, queda con el aviso
        const sobra = [...m.fallas.filter(q => q.frase), ...dudas(m)]; let quitados = 0, sinDecir = [];
        if (sobra.length) { const { json: j, quite } = Datos.podar(m.json, sobra), q = quite ? await medir(j) : {}; if (q.x?.ok && q.fallas && peor({ ...q.x, json: j, fallas: q.fallas }) < peor(m)) { m = { ...m, ...q.x, json: j, fallas: q.fallas }; quitados = quite; if (!suyo) { const queda = Datos.claves(m.leer); sinDecir = [...new Set(sobra.map(Datos.deQue).filter(Boolean))].filter(t => [...Datos.claves(t)].some(w => !queda.has(w)) || /^la /.test(t)); } } }
        if (!suyo) sinDecir = [...sinDecir, ...Saber.faltantes(debe, m.leer, pedido)].slice(0, 4);
        const C = Datos.claves(m.leer), conPasos = Saber.PASOS(m.json).length > 0, cuanto = x => { const A = Datos.claves(x.texto.slice(0, 30_000)); return [...C].filter(w => A.has(w)).length / Math.max(8, C.size); };
        // Se cita lo que de verdad respalda: el artículo que se nombra, o el principal si buena parte de lo escrito está en él. Un artículo de neumáticos no enseña a cambiar una llanta
        const cita = (x, i) => { const c = [...Datos.claves(x.titulo)]; return c.length > 0 && c.every(w => C.has(w)) && cuanto(x) > .2 || i === 0 && cuanto(x) > .5; }, todas = conPasos ? [] : [...fuentes.filter(cita), ...extras.filter(x => cita(x, 9))], usadas = todas.filter(x => !todas.some(y => y !== x && Datos.llano(y.titulo).includes(Datos.llano(x.titulo)))).slice(0, 5);
        const sin = !suyo && !usadas.length && m.leer.split('\n').slice(1).some(l => Datos.numeros(Datos.adorno(l)).some(x => x.v > 12 || x.unidad)), queda = dudas(m).length > 0;
        const noPuse = sinDecir.length ? ` No lo puse porque no lo pude comprobar: ${sinDecir.join('; ')}.` : '', nota = usadas.length ? `Fuente: Wikipedia en español, «${usadas.map(q => q.titulo).join('», «')}»${usadas.some(q => q.ficha && q.ficha.split('; ').some(d => m.leer.includes(d.split(': ')[1].replace(/ (?:metros|kil[oó]metros.*|habitantes)$/, '')))) ? ', y la ficha de cada uno en Wikidata' : ''}.${queda ? ' Hay datos que no salen ahí: compruébalos.' : ''}${noPuse}` : sin ? 'No encontré dónde comprobar estos datos. Revísalos antes de usarlos.' : '';
        if (nota) await cambia(conNota(clase, m.json, nota));
        return { ...m, quitados: quitados || undefined, avisa: [quitados ? `Quité ${quitados === 1 ? (suyo ? 'una frase' : 'un dato') : quitados + (suyo ? ' frases' : ' datos')} que ${suyo ? 'no me dijiste o que no cuadraba' + (quitados > 1 ? 'n' : '') : 'no pude comprobar'}${sinDecir.length ? `: ${sinDecir.slice(0, 2).join(' y ')}` : ''}.` : sinDecir.length ? `No pude comprobar esto y no lo puse: ${sinDecir.slice(0, 2).join(' y ')}.` : '', sin || queda ? 'Hay datos que no pude comprobar: revísalos.' : ''].filter(Boolean).join(' '), fuente: usadas.map(q => q.titulo).join(', '), comprobada: suyo || usadas.length > 0 };
    }
    /** Un modelo que parte de uno bien hecho: un molde, o el que la persona ya tenía. null = no sirve, toca armarlo desde cero. */
    async function conMolde(base, clave) {
        const sistema = { role: 'system', content: MOLDE }, pinta = Moldes.resumen(base), lo = `Modelo del que partes:\n${pinta}\n\n${anterior ? `La persona pidió antes: ${pedido}\nAhora pide este cambio: ${cambio}` : `La persona pidió: ${pedido}`}`, libre = clave ? Moldes.libre(clave) : base.molde ? Moldes.libre(base.molde) : true;
        let mejor = null, sinMejora = 0, pide = lo;
        while (uso.vueltas < topes.vueltas && sinMejora < topes.sinMejora && Date.now() - t0 <= topes.ms && usd(uso) < tope) {
            await alVivir(uso.vueltas + 1);
            const r = await llm.completar({ mensajes: [sistema, { role: 'user', content: pide }], esquema: { nombre: 'ajuste', forma: Moldes.AJUSTE }, maxTokens: Math.max(1500, Math.min(5000, (llm.cupoMinuto?.() || 8000) - Math.ceil((MOLDE.length + pide.length + JSON.stringify(Moldes.AJUSTE).length) / 3.2) - 50)), temperatura: 0.2, esfuerzo: sinMejora ? 'low' : 'medium', timeout: 75_000 });
            if (!r) return mejor || { ok: false, motivo: 'SIN_IA', uso };
            uso.vueltas++; uso.entrada += r.uso?.entrada || 0; uso.salida += r.uso?.salida || 0;
            const a = require('../nexus/llm').parsearJSON(r.mensaje?.content); if (typeof a?.sirve !== 'boolean') { sinMejora++; continue; }
            if (a.sirve === false && !mejor) return null;
            let q = {}, no = []; try { const m = Moldes.ajustar(base, a, { libre }); no = m.no; if (clave) { m.json.molde = clave; m.json.descripcion = `${m.json.descripcion.replace(/[.\s]*$/, '.')} Parte de un molde de Lurveta.`; } q = await medir(m.json); } catch (_) {}
            if (q.x?.veto) return mejor || { ok: false, veto: q.x.veto, motivo: 'NO_VA', uso };
            if (q.x?.ok && q.fallas) { const fallas = [...q.fallas, ...(no.length ? [{ que: `No se pudo cambiar: ${[...new Set(no)].join(', ')}.`, peso: 2 }] : [])]; if (!mejor || peso(fallas) < peso(mejor.fallas)) { mejor = { ...q.x, json: q.j, uso, fallas, ajuste: a, base }; sinMejora = 0; } else sinMejora++; } else sinMejora++;
            if (mejor && !mejor.fallas.length) break;
            pide = `${lo}\n\nTu respuesta anterior:\n${JSON.stringify(a).slice(0, 5000)}\n\nAl aplicarla salió esto:\n${(mejor?.fallas || [{ que: 'No se pudo armar.' }]).slice(0, 6).map(f => '- ' + f.que).join('\n')}\n\nCorrige eso y devuelve la respuesta completa.`;
        }
        return mejor;
    }
    let decero = false;
    if (clase === 'modelo') {
        let k = anterior ? null : Moldes.elegir(pedido);
        // Sin palabra conocida, ella mira si alguno de los moldes es la misma cosa con otro nombre
        if (!anterior && !k) { const r = await llm.completar({ mensajes: [{ role: 'user', content: `Una persona pidió este modelo 3D: «${pedido}». ¿Cuál de estos modelos es la misma cosa con otro nombre, o una muy parecida que quede bien cambiándole colores, medidas y pocas partes? Si ninguno, null. No fuerces: es mejor null que algo que no es.\n${Moldes.CLAVES.join(', ')}` }], esquema: { nombre: 'molde', forma: Moldes.ELEGIR }, maxTokens: 700, temperatura: 0, esfuerzo: 'low', timeout: 30_000 }); if (r) { uso.vueltas++; uso.entrada += r.uso?.entrada || 0; uso.salida += r.uso?.salida || 0; const m = require('../nexus/llm').parsearJSON(r.mensaje?.content)?.molde; if (Moldes.CLAVES.includes(m)) k = m; } }
        const base = anterior || (k && Moldes.uno(k)), r = base && await conMolde(base, k); if (r) return r; decero = !anterior;
    }
    const corrige = () => `La persona pidió: ${anterior ? cambio : quiere}\n\nEsto es lo que hiciste:\n${JSON.stringify(mejor.json)}\n\nAl revisarlo encontré esto:\n${mejor.fallas.slice(0, 8).map(q => '- ' + q.que).join('\n')}\n\nCorrige SOLO eso y devuélvelo completo. Lo demás queda idéntico.`;
    if (seguir?.json) { const { x, j, fallas } = await medir(seguir.json); if (x?.ok && fallas) { mejor = { ...x, json: j, uso, fallas }; pide = corrige(); } }
    for (let v = 1; uso.vueltas < topes.vueltas && !(v === 1 && mejor && !mejor.fallas.length); v++) {
        await alVivir(v);
        const r = await pedirle(pide, clase === 'modelo' && (v === 1 || mejor) ? 'medium' : 'low');
        if (!r) { if (mejor) break; return { ok: false, motivo: 'SIN_IA', uso, sigue: { plan, uso } }; }
        const { x, j, fallas } = await mirar(r);
        if (x?.veto && mejor) break; if (x?.veto) return { ok: false, veto: x.veto, motivo: 'NO_VA', uso };
        if (x?.ok && fallas && (!mejor || peso(fallas) < peso(mejor.fallas))) { mejor = { ...x, json: j, uso, fallas }; sinMejora = 0; } else sinMejora++;
        if (mejor && !mejor.fallas.length || sinMejora >= topes.sinMejora || Date.now() - t0 > topes.ms || usd(uso) >= tope) break;
        pide = mejor ? corrige() : `${pide}\n\nEl intento anterior quedó incompleto o vacío. Devuélvelo completo y más corto.`;
    }
    const crudo = mejor?.json;
    if (mejor && !['modelo', 'excel'].includes(clase)) mejor = await verificar(mejor);
    const sinCupo = mejor && cortada && peso(mejor.fallas) >= 3;
    if (mejor && (sinCupo || !mejor.comprobada && Fuentes.estado.caidas > caidas0 && !['modelo', 'excel'].includes(clase))) Object.assign(mejor, { cortada: true, porFuente: !sinCupo, sigue: { plan, json: crudo, uso } });   // quedó a medias porque la IA se quedó sin cupo: la fila la retoma más tarde
    if (mejor && decero) mejor.avisa = 'No tenía un molde, así que lo armé desde cero: puede no ser exacto.';
    return mejor || { ok: false, motivo: 'NO_SALIO', uso };
}
/** Qué cambió de verdad, comparando lo que se lee de los dos. */
const cambios = (antes, ahora) => documentos().cambios(antes, ahora);
const documento = (clase, json) => documentos().documento(clase, json);
/** Lo que se puede decir en cada lámina, para ensayarla. */
const sinHueco = v => String(v || '').replace(/\[\[|\]\]/g, '').slice(0, 900);
const ensayo = j => documentos().limpiarPres(j).laminas.map(l => ({ titulo: sinHueco(l.titulo), decir: sinHueco(l.decir) }));
module.exports = { ensayo, REVISION, usd, CLASES, DOCUMENTOS, hacer, leido, noVa, cambios, documento, deModelo, cuentaBien };
