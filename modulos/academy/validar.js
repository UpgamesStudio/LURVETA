/**
 * Lurveta Academy · validación y normalización del contenido.
 *
 * Todo lo que entra (panel admin o importación JSON) pasa por aquí: se recorta, se limita
 * y se descartan los campos desconocidos. Los textos se guardan como texto plano/markdown
 * reducido y la web los escapa al pintarlos: el contenido de un curso no puede llevar HTML
 * ni scripts. Devuelve { ok, datos, errores[] }.
 *
 * Tecnologías: el catálogo de abajo da nombre, color e icono por defecto, pero un curso puede
 * usar cualquier identificador válido (p. ej. «zig»): añadir un lenguaje no cambia el modelo.
 */
'use strict';

const LENGUAJES = {
    python:     { nombre: 'Python',      color: '#4b8bbe', acento: '#ffd43b', ejecutor: 'python' },
    javascript: { nombre: 'JavaScript',  color: '#f0db4f', acento: '#323330', ejecutor: 'javascript' },
    'html-css': { nombre: 'HTML y CSS',  color: '#e34c26', acento: '#264de4', ejecutor: 'web' },
    typescript: { nombre: 'TypeScript',  color: '#3178c6', acento: '#ffffff', ejecutor: 'javascript' },
    react:      { nombre: 'React',       color: '#61dafb', acento: '#20232a', ejecutor: 'web' },
    rust:       { nombre: 'Rust',        color: '#dea584', acento: '#1c1c1c', ejecutor: null },
    c:          { nombre: 'C',           color: '#a8b9cc', acento: '#283593', ejecutor: null },
    cpp:        { nombre: 'C++',         color: '#659ad2', acento: '#00599c', ejecutor: null },
    csharp:     { nombre: 'C#',          color: '#9b4f96', acento: '#68217a', ejecutor: null },
    sql:        { nombre: 'SQL',         color: '#e38c00', acento: '#336791', ejecutor: null },
    go:         { nombre: 'Go',          color: '#00add8', acento: '#ffffff', ejecutor: null },
    kotlin:     { nombre: 'Kotlin',      color: '#a97bff', acento: '#e44857', ejecutor: null },
    swift:      { nombre: 'Swift',       color: '#f05138', acento: '#ffffff', ejecutor: null },
};
const EJECUTORES = ['python', 'javascript', 'web'];
const DIFICULTADES = ['inicial', 'intermedio', 'avanzado', 'experto'];
const TIPOS_PREGUNTA = ['opcion', 'multiple', 'numero', 'texto', 'salida', 'codigo'];
const TIPOS_BLOQUE = ['texto', 'nota', 'codigo', 'ejercicio', 'pregunta', 'imagen', 'recursos'];
// Las cuatro últimas son de la experiencia por turnos (solo se añaden: lo importado antes sigue siendo válido):
// memoria (valores → celdas), pila (nodos → marcos de llamada), estructura (nodos → lista; lineas = índices
// resaltados, desde 1), flujo (nodos → diagrama; lineas = nodo activo) y esperar (pausa hasta que el estudiante
// pulse «Continuar»; texto = lo que se le pide predecir).
const ESCENA_ACCIONES = ['titulo', 'texto', 'codigo', 'resaltar', 'escribir', 'variables', 'salida', 'diagrama', 'limpiar', 'memoria', 'pila', 'estructura', 'flujo', 'esperar'];

const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$/;
const CLAVE = /^[a-z0-9](?:[a-z0-9_-]{0,38}[a-z0-9])?$/i;
const MEDIA = /^(media:[a-f\d]{24}|[\w.\-/ ]{1,160})$/i;   // referencia a un archivo: id o nombre de la importación

function crear() {
    const errores = [];
    const t = (v, max, campo, req = false) => {
        const s = v == null ? '' : String(v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim();
        if (req && !s) errores.push(`${campo}: obligatorio`);
        if (s.length > max) errores.push(`${campo}: máximo ${max} caracteres (tiene ${s.length})`);
        return s.slice(0, max);
    };
    const n = (v, min, max, def, campo) => {
        if (v == null || v === '') return def;
        const x = Number(v);
        if (!Number.isFinite(x) || x < min || x > max) { errores.push(`${campo}: debe estar entre ${min} y ${max}`); return def; }
        return x;
    };
    const lista = (v, max, largo, campo) => {
        if (v == null) return [];
        if (!Array.isArray(v)) { errores.push(`${campo}: debe ser una lista`); return []; }
        if (v.length > max) errores.push(`${campo}: máximo ${max} elementos`);
        return v.slice(0, max).map((x, i) => t(x, largo, `${campo}[${i}]`)).filter(Boolean);
    };
    const media = (v, campo) => {
        if (v == null || v === '') return '';
        const s = String(v).trim();
        if (!MEDIA.test(s) || s.includes('..')) { errores.push(`${campo}: referencia de archivo no válida`); return ''; }
        return s;
    };
    const url = (v, campo) => {
        const s = t(v, 500, campo);
        if (!s) return '';
        try { const u = new URL(s); if (!/^https?:$/.test(u.protocol)) throw 0; return u.href; } catch (_) { errores.push(`${campo}: URL no válida (http o https)`); return ''; }
    };
    return { errores, t, n, lista, media, url };
}

function color(v, def) { return /^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v).toLowerCase() : def; }

/** Datos de un curso (b o p). */
function curso(x = {}) {
    const V = crear();
    const lenguaje = String(x.lenguaje || '').toLowerCase().trim();
    if (!/^[a-z0-9+#-]{1,20}$/.test(lenguaje)) V.errores.push('lenguaje: identificador no válido (p. ej. python)');
    const cat = LENGUAJES[lenguaje] || {};
    const cert = x.certificacion || {};
    const datos = {
        titulo: V.t(x.titulo, 120, 'titulo', true),
        subtitulo: V.t(x.subtitulo, 200, 'subtitulo'),
        descripcion: V.t(x.descripcion, 4000, 'descripcion'),
        lenguaje,
        lenguajeNombre: V.t(x.lenguajeNombre || cat.nombre || lenguaje, 40, 'lenguajeNombre'),
        ejecutor: EJECUTORES.includes(x.ejecutor) ? x.ejecutor : (cat.ejecutor || null),
        tecnologias: V.lista(x.tecnologias, 12, 40, 'tecnologias'),
        dificultad: DIFICULTADES.includes(x.dificultad) ? x.dificultad : 'inicial',
        duracionHoras: V.n(x.duracionHoras, 0, 1000, 0, 'duracionHoras'),
        objetivos: V.lista(x.objetivos, 20, 300, 'objetivos'),
        aprenderas: V.lista(x.aprenderas, 30, 200, 'aprenderas'),
        requisitos: V.lista(x.requisitos, 15, 200, 'requisitos'),
        proyectos: (Array.isArray(x.proyectos) ? x.proyectos.slice(0, 30) : []).map((p, i) => ({ titulo: V.t(p?.titulo, 120, `proyectos[${i}].titulo`, true), descripcion: V.t(p?.descripcion, 600, `proyectos[${i}].descripcion`) })),
        niveles: (Array.isArray(x.niveles) ? x.niveles.slice(0, 10) : []).map((nv, i) => ({ id: CLAVE.test(nv?.id || '') ? nv.id : `n${i + 1}`, nombre: V.t(nv?.nombre, 60, `niveles[${i}].nombre`, true) })),
        identidad: { color: color(x.identidad?.color, cat.color || '#71edba'), acento: color(x.identidad?.acento, cat.acento || '#08231a'), glifo: V.t(x.identidad?.glifo || (cat.nombre || lenguaje).slice(0, 3), 4, 'identidad.glifo') },
        leccionesGratis: Math.floor(V.n(x.leccionesGratis, 0, 20, 3, 'leccionesGratis')),
        certificacion: {
            notaMinima: V.n(cert.notaMinima, 50, 100, 80, 'certificacion.notaMinima'),
            proyectoFinal: cert.proyectoFinal !== false,
            proyectosModulo: ['ninguno', 'entregados', 'aprobados'].includes(cert.proyectosModulo) ? cert.proyectosModulo : 'entregados',
            leccionesMin: V.n(cert.leccionesMin, 0, 100, 100, 'certificacion.leccionesMin'),
        },
        proyectoFinal: x.proyectoFinal ? { titulo: V.t(x.proyectoFinal.titulo, 120, 'proyectoFinal.titulo', true), enunciado: V.t(x.proyectoFinal.enunciado, 6000, 'proyectoFinal.enunciado'), criterios: V.lista(x.proyectoFinal.criterios, 20, 300, 'proyectoFinal.criterios') } : null,
        seo: { indexable: x.seo?.indexable === true, descripcion: V.t(x.seo?.descripcion, 300, 'seo.descripcion') },
    };
    return { ok: !V.errores.length, datos, errores: V.errores };
}

function pregunta(q = {}, campo, V) {
    const tipo = TIPOS_PREGUNTA.includes(q.tipo) ? q.tipo : null;
    if (!tipo) V.errores.push(`${campo}.tipo: debe ser ${TIPOS_PREGUNTA.join(', ')}`);
    const id = CLAVE.test(String(q.id || '')) ? String(q.id) : null;
    if (!id) V.errores.push(`${campo}.id: obligatorio (letras, números, - o _)`);
    const opciones = (Array.isArray(q.opciones) ? q.opciones.slice(0, 10) : []).map((o, i) => ({ id: CLAVE.test(String(o?.id || '')) ? String(o.id) : String.fromCharCode(97 + i), texto: V.t(o?.texto ?? o, 400, `${campo}.opciones[${i}]`, true) }));
    const ids = opciones.map(o => o.id);
    let respuesta = q.respuesta;
    if (tipo === 'opcion') { respuesta = String(respuesta ?? ''); if (!ids.includes(respuesta)) V.errores.push(`${campo}.respuesta: debe ser el id de una opción`); }
    if (tipo === 'multiple') { respuesta = (Array.isArray(respuesta) ? respuesta : []).map(String); if (!respuesta.length || respuesta.some(r => !ids.includes(r))) V.errores.push(`${campo}.respuesta: lista de ids de opciones`); }
    if (tipo === 'numero') { respuesta = Number(respuesta); if (!Number.isFinite(respuesta)) V.errores.push(`${campo}.respuesta: número`); }
    if (tipo === 'texto') { respuesta = (Array.isArray(respuesta) ? respuesta : [respuesta]).map(r => V.t(r, 300, `${campo}.respuesta`)).filter(Boolean); if (!respuesta.length) V.errores.push(`${campo}.respuesta: al menos una respuesta aceptada`); }
    if (tipo === 'salida') { respuesta = V.t(respuesta, 4000, `${campo}.respuesta`, true); }
    if (tipo === 'codigo') respuesta = null;   // se corrige a mano (revisión del equipo)
    if ((tipo === 'opcion' || tipo === 'multiple') && opciones.length < 2) V.errores.push(`${campo}.opciones: al menos 2`);
    return {
        id, tipo, enunciado: V.t(q.enunciado, 2000, `${campo}.enunciado`, true),
        codigo: V.t(q.codigo, 4000, `${campo}.codigo`), lenguaje: V.t(q.lenguaje, 20, `${campo}.lenguaje`),
        opciones, respuesta, tolerancia: tipo === 'numero' ? V.n(q.tolerancia, 0, 1e6, 0, `${campo}.tolerancia`) : undefined,
        puntos: V.n(q.puntos, 1, 100, 1, `${campo}.puntos`), explicacion: V.t(q.explicacion, 2000, `${campo}.explicacion`),
    };
}

function bloque(b = {}, i, V) {
    const campo = `bloques[${i}]`;
    const tipo = TIPOS_BLOQUE.includes(b.tipo) ? b.tipo : null;
    if (!tipo) { V.errores.push(`${campo}.tipo: debe ser ${TIPOS_BLOQUE.join(', ')}`); return null; }
    switch (tipo) {
        case 'texto': return { tipo, md: V.t(b.md, 20000, `${campo}.md`, true) };
        case 'nota': return { tipo, variante: ['info', 'aviso', 'consejo'].includes(b.variante) ? b.variante : 'info', md: V.t(b.md, 4000, `${campo}.md`, true) };
        case 'codigo': return { tipo, lenguaje: V.t(b.lenguaje, 20, `${campo}.lenguaje`), titulo: V.t(b.titulo, 120, `${campo}.titulo`), codigo: V.t(b.codigo, 12000, `${campo}.codigo`, true), ejecutable: b.ejecutable === true };
        case 'imagen': return { tipo, media: V.media(b.media, `${campo}.media`), alt: V.t(b.alt, 300, `${campo}.alt`, true), pie: V.t(b.pie, 300, `${campo}.pie`) };
        case 'recursos': return { tipo, items: (Array.isArray(b.items) ? b.items.slice(0, 20) : []).map((r, k) => ({ titulo: V.t(r?.titulo, 120, `${campo}.items[${k}].titulo`, true), url: r?.media ? '' : V.url(r?.url, `${campo}.items[${k}].url`), media: V.media(r?.media, `${campo}.items[${k}].media`) })) };
        case 'pregunta': { const q = pregunta({ ...b, tipo: b.formato }, campo, V); return { ...q, tipo: 'pregunta', formato: q.tipo }; }   // `formato` = tipo de pregunta
        case 'ejercicio': {
            const id = CLAVE.test(String(b.id || '')) ? String(b.id) : null;
            if (!id) V.errores.push(`${campo}.id: obligatorio`);
            return {
                tipo, id, titulo: V.t(b.titulo, 120, `${campo}.titulo`), enunciado: V.t(b.enunciado, 4000, `${campo}.enunciado`, true),
                lenguaje: EJECUTORES.includes(b.lenguaje) ? b.lenguaje : null, inicial: V.t(b.inicial, 12000, `${campo}.inicial`),
                // Pruebas de PRÁCTICA: viajan al navegador. No sirven para certificar (ver evaluacion.js).
                pruebas: (Array.isArray(b.pruebas) ? b.pruebas.slice(0, 20) : []).map((p, k) => ({ nombre: V.t(p?.nombre, 120, `${campo}.pruebas[${k}].nombre`), entrada: V.t(p?.entrada, 2000, `${campo}.pruebas[${k}].entrada`), salida: V.t(p?.salida, 4000, `${campo}.pruebas[${k}].salida`), contiene: V.t(p?.contiene, 400, `${campo}.pruebas[${k}].contiene`) })),
                pistas: V.lista(b.pistas, 6, 600, `${campo}.pistas`),
            };
        }
    }
    return null;
}

function cues(v, campo, V) {
    if (!Array.isArray(v)) return [];
    return v.slice(0, 2000).map((c, i) => ({ ini: V.n(c?.ini, 0, 86400, 0, `${campo}[${i}].ini`), fin: V.n(c?.fin, 0, 86400, 0, `${campo}[${i}].fin`), texto: V.t(c?.texto, 400, `${campo}[${i}].texto`, true) })).sort((a, b) => a.ini - b.ini);
}

function escena(e, V) {
    if (!e) return null;
    const pasos = (Array.isArray(e.pasos) ? e.pasos.slice(0, 500) : []).map((p, i) => {
        const accion = ESCENA_ACCIONES.includes(p?.accion) ? p.accion : null;
        if (!accion) V.errores.push(`animacion.escena.pasos[${i}].accion: ${ESCENA_ACCIONES.join(', ')}`);
        const out = { t: V.n(p?.t, 0, 86400, 0, `animacion.escena.pasos[${i}].t`), accion };
        if (p?.texto != null) out.texto = V.t(p.texto, 4000, `pasos[${i}].texto`);
        if (p?.codigo != null) out.codigo = V.t(p.codigo, 8000, `pasos[${i}].codigo`);
        if (p?.lenguaje != null) out.lenguaje = V.t(p.lenguaje, 20, `pasos[${i}].lenguaje`);
        if (p?.lineas != null) out.lineas = (Array.isArray(p.lineas) ? p.lineas : [p.lineas]).map(Number).filter(x => Number.isInteger(x) && x > 0 && x < 1000).slice(0, 50);
        if (p?.duracion != null) out.duracion = V.n(p.duracion, 0, 600, 1, `pasos[${i}].duracion`);
        if (p?.valores && typeof p.valores === 'object') out.valores = Object.fromEntries(Object.entries(p.valores).slice(0, 30).map(([k, v]) => [String(k).slice(0, 40), String(v).slice(0, 200)]));
        if (Array.isArray(p?.nodos)) out.nodos = p.nodos.slice(0, 20).map(x => String(x).slice(0, 60));
        return out;
    }).sort((a, b) => a.t - b.t);
    return { duracion: V.n(e.duracion, 1, 7200, Math.max(10, ...pasos.map(p => p.t + (p.duracion || 2))), 'animacion.escena.duracion'), pasos };
}

/** Datos de una sesión/lección (b o p). */
function leccion(x = {}) {
    const V = crear();
    const anim = x.animacion || null;
    const datos = {
        orden: V.n(x.orden, 0, 10000, 0, 'orden'),
        titulo: V.t(x.titulo, 160, 'titulo', true),
        resumen: V.t(x.resumen, 600, 'resumen'),
        duracionMin: V.n(x.duracionMin, 0, 600, 10, 'duracionMin'),
        gratis: x.gratis === true ? true : x.gratis === false ? false : null,   // null = según «leccionesGratis» del curso
        objetivos: V.lista(x.objetivos, 10, 300, 'objetivos'),
        narracion: x.narracion ? {
            audio: V.media(x.narracion.audio, 'narracion.audio'),
            subtitulos: V.media(x.narracion.subtitulos, 'narracion.subtitulos'),   // .vtt
            cues: cues(x.narracion.cues, 'narracion.cues', V),
            transcripcion: V.t(x.narracion.transcripcion, 60000, 'narracion.transcripcion'),
            voz: V.t(x.narracion.voz, 80, 'narracion.voz'),                          // p. ej. la voz de ElevenLabs usada
        } : null,
        animacion: anim ? {
            tipo: anim.tipo === 'video' ? 'video' : 'escena',
            video: anim.tipo === 'video' ? V.media(anim.video, 'animacion.video') : '',
            escena: anim.tipo === 'video' ? null : escena(anim.escena, V),
        } : null,
        bloques: (Array.isArray(x.bloques) ? x.bloques.slice(0, 120) : []).map((b, i) => bloque(b, i, V)).filter(Boolean),
    };
    const ids = datos.bloques.filter(b => b.id).map(b => b.id);
    if (new Set(ids).size !== ids.length) V.errores.push('bloques: hay ids de ejercicio/pregunta repetidos');
    return { ok: !V.errores.length, datos, errores: V.errores };
}

/** Datos de un módulo (b o p). */
function modulo(x = {}) {
    const V = crear();
    const ev = x.evaluacion;
    const datos = {
        orden: V.n(x.orden, 0, 10000, 0, 'orden'),
        nivel: CLAVE.test(String(x.nivel || '')) ? String(x.nivel) : '',
        titulo: V.t(x.titulo, 160, 'titulo', true),
        descripcion: V.t(x.descripcion, 2000, 'descripcion'),
        proyecto: x.proyecto ? { titulo: V.t(x.proyecto.titulo, 160, 'proyecto.titulo', true), enunciado: V.t(x.proyecto.enunciado, 6000, 'proyecto.enunciado'), criterios: V.lista(x.proyecto.criterios, 20, 300, 'proyecto.criterios') } : null,
        evaluacion: ev ? {
            titulo: V.t(ev.titulo || 'Evaluación del módulo', 160, 'evaluacion.titulo'),
            notaAprobar: V.n(ev.notaAprobar, 0, 100, 70, 'evaluacion.notaAprobar'),
            intentosMax: Math.floor(V.n(ev.intentosMax, 1, 20, 3, 'evaluacion.intentosMax')),
            minutos: V.n(ev.minutos, 1, 300, 30, 'evaluacion.minutos'),
            esperaMin: V.n(ev.esperaMin, 0, 10080, 30, 'evaluacion.esperaMin'),
            peso: V.n(ev.peso, 0, 100, 1, 'evaluacion.peso'),
            preguntas: (Array.isArray(ev.preguntas) ? ev.preguntas.slice(0, 100) : []).map((q, i) => pregunta(q, `evaluacion.preguntas[${i}]`, V)),
        } : null,
    };
    if (datos.evaluacion) {
        const ids = datos.evaluacion.preguntas.map(q => q.id);
        if (new Set(ids).size !== ids.length) V.errores.push('evaluacion.preguntas: ids repetidos');
    }
    return { ok: !V.errores.length, datos, errores: V.errores };
}

const slugValido = s => SLUG.test(String(s || ''));
const claveValida = s => CLAVE.test(String(s || ''));

module.exports = { LENGUAJES, EJECUTORES, DIFICULTADES, TIPOS_PREGUNTA, TIPOS_BLOQUE, ESCENA_ACCIONES, curso, modulo, leccion, slugValido, claveValida };
