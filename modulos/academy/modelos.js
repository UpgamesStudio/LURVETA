/**
 * Lurveta Academy · modelos de datos.
 *
 * Contenido (curso, módulos, sesiones) con dos copias por documento:
 *   b = borrador   → lo que edita el equipo en el panel o lo que trae una importación
 *   p = publicado  → lo único que ve un estudiante (null = nunca publicado)
 * Publicar copia b → p en todo el curso y sube `version`. Editar nunca toca lo publicado.
 *
 * Los identificadores estables del contenido son `clave` (p. ej. m01 y m01s03): no cambian
 * entre versiones, así el progreso, las importaciones y los enlaces siguen funcionando.
 *
 * Economía y aprendizaje: adquisiciones, progreso, intentos de evaluación, entregas de proyectos,
 * certificados e incidencias. El dinero (UpCoins) se mueve con modulos/upcoins.js y queda en
 * live_transacciones (tipo «curso»), igual que el resto de compras de Lurveta.
 */
'use strict';

const mongoose = require('mongoose');
const { Schema } = mongoose;
const Mixed = Schema.Types.Mixed;
const modelo = (nombre, esquema) => mongoose.models[nombre] || mongoose.model(nombre, esquema);

// ── Contenido ────────────────────────────────────────────────────────────
const CursoSchema = new Schema({
    slug:        { type: String, required: true, unique: true, lowercase: true, trim: true },
    estado:      { type: String, enum: ['borrador', 'publicado', 'archivado'], default: 'borrador', index: true },
    prueba:      { type: Boolean, default: false },   // contenido de prueba: solo en desarrollo o para el equipo
    orden:       { type: Number, default: 0 },
    version:     { type: Number, default: 0 },        // versiones publicadas
    generacionesConfirmadas: { type: [String], default: undefined },
    borradorLock: { type: String, select: false },
    borradorLockHasta: { type: Date, select: false },
    publicacionId: { type: String, default: '' },     // apunta a una generación inmutable completa
    publicadoEn: { type: Date, default: null },
    b:           { type: Mixed, default: {} },
    p:           { type: Mixed, default: null },
    creadoPor:   { type: String, default: '' },
    actualizado: { type: Date, default: Date.now },
}, { collection: 'academy_cursos', minimize: false });

const ModuloSchema = new Schema({
    cursoId:   { type: Schema.Types.ObjectId, required: true, index: true },
    clave:     { type: String, required: true },
    eliminado: { type: Boolean, default: false },     // borrado en el borrador; desaparece al publicar
    b:         { type: Mixed, default: {} },
    p:         { type: Mixed, default: null },
    actualizado: { type: Date, default: Date.now },
}, { collection: 'academy_modulos', minimize: false });
ModuloSchema.index({ cursoId: 1, clave: 1 }, { unique: true });

const LeccionSchema = new Schema({
    cursoId:     { type: Schema.Types.ObjectId, required: true, index: true },
    moduloClave: { type: String, required: true },
    clave:       { type: String, required: true },
    eliminado:   { type: Boolean, default: false },
    b:           { type: Mixed, default: {} },
    p:           { type: Mixed, default: null },
    actualizado: { type: Date, default: Date.now },
}, { collection: 'academy_lecciones', minimize: false });
LeccionSchema.index({ cursoId: 1, clave: 1 }, { unique: true });
LeccionSchema.index({ cursoId: 1, moduloClave: 1 });

// Generaciones inmutables: una fila por módulo/sesión evita el límite de 16 MB por curso.
const PublicacionSchema = new Schema({
    cursoId: { type: Schema.Types.ObjectId, required: true },
    publicacionId: { type: String, required: true },
    gestionada: { type: Boolean },
    version: { type: Number },
    tipo: { type: String, enum: ['modulo', 'leccion'], required: true },
    clave: { type: String, required: true },
    moduloClave: { type: String, default: '' },
    p: { type: Mixed, required: true },
    fecha: { type: Date, default: Date.now }
}, { collection: 'academy_publicaciones', minimize: false });
PublicacionSchema.index({ cursoId: 1, publicacionId: 1, tipo: 1, clave: 1 }, { unique: true });

// Archivos multimedia (audio, video, subtítulos, imágenes). Los bytes viven en GridFS
// (bucket academy_media) o en Cloudinary privado; nunca hay un enlace público permanente.
const MediaSchema = new Schema({
    cursoSlug: { type: String, default: '', index: true },
    nombreOriginal: { type: String, default: '' }, // alias para importaciones nuevas
    nombre:    { type: String, required: true },   // ruta relativa usada por la importación: audio/m01s01.mp3
    tipo:      { type: String, enum: ['audio', 'video', 'subtitulos', 'imagen', 'archivo'], required: true },
    mime:      { type: String, required: true },
    tamano:    { type: Number, default: 0 },
    almacen:   { type: String, enum: ['gridfs', 'cloudinary'], default: 'gridfs' },
    archivoId: { type: Schema.Types.ObjectId, default: null },   // GridFS
    publicId:  { type: String, default: '' },                     // Cloudinary (type: authenticated)
    sha256:    { type: String, default: '' },
    subidoPor: { type: String, default: '' },
    fecha:     { type: Date, default: Date.now },
}, { collection: 'academy_media' });
MediaSchema.index({ cursoSlug: 1, nombre: 1 }, { unique: true });

// ── Economía ─────────────────────────────────────────────────────────────
// Una por usuario y curso (índice único): es lo que impide cobrar dos veces el mismo curso.
const AdquisicionSchema = new Schema({
    usuario:   { type: String, required: true },
    cursoId:   { type: Schema.Types.ObjectId, required: true },
    cursoSlug: { type: String, required: true },
    estado:    { type: String, enum: ['pendiente', 'activa', 'reembolsoPendiente', 'reembolsada', 'suspendida'], default: 'pendiente', index: true },
    origen:    { type: String, enum: ['compra', 'cortesia'], default: 'compra' },
    cobroDesconocido: { type: Boolean, default: false },
    uc:        { type: Number, default: 0 },
    cobro:     { deCompradas: { type: Number, default: 0 }, deGanadas: { type: Number, default: 0 } },
    ref:       { type: String, default: '' },          // live_transacciones.ref de la compra
    clave:     { type: String, default: '' },          // idempotencia de la petición del cliente
    nota:      { type: String, default: '' },          // motivo de reembolso, suspensión o cortesía
    por:       { type: String, default: '' },          // admin que actuó
    fecha:     { type: Date, default: Date.now, index: true },
    activadaEn:{ type: Date, default: null },
    cambios:   { type: [{ estado: String, por: String, nota: String, fecha: Date }], default: [] },
}, { collection: 'academy_adquisiciones' });
AdquisicionSchema.index({ usuario: 1, cursoId: 1 }, { unique: true });

// ── Aprendizaje ──────────────────────────────────────────────────────────
// Un documento por estudiante y curso. No depende de Premium: si vence, el progreso queda.
const ProgresoSchema = new Schema({
    usuario:     { type: String, required: true },
    cursoId:     { type: Schema.Types.ObjectId, required: true },
    lecciones:   { type: Mixed, default: {} },   // clave → { abiertaEn, completadaEn, pos, vistas, turno, turnoMax, turnoV, seg, segEn }
    ejercicios:  { type: Mixed, default: {} },   // id → { aprobadoEn, intentos }   (práctica en el navegador: NO certifica)
    preguntas:   { type: Mixed, default: {} },   // id → { correcta, intentos }     (comprobación en el servidor)
    evaluaciones:{ type: Mixed, default: {} },   // clave del módulo → { mejor, aprobado, intentos, ultimo }
    intentosAplicados: { type: [String], default: undefined, select: false },
    marcadores:  { type: [String], default: [] },
    ultima:      { leccion: { type: String, default: '' }, pos: { type: Number, default: 0 }, turno: { type: Number, default: 0 }, fecha: { type: Date, default: null } },
    // Fase de turnos (campos nuevos, opcionales: los documentos anteriores siguen siendo válidos sin migrar)
    dias:        { type: [String], default: [] },    // 'AAAA-MM-DD' en la zona del estudiante, con actividad: rachas y objetivo diario
    tz:          { type: Number, default: null },    // minutos de Date#getTimezoneOffset, fijados la primera vez
    nexus:       { type: Mixed, default: {} },       // clave de la sesión → consultas al tutor (solo el número, nunca el texto)
    iniciado:    { type: Date, default: Date.now },
    actualizado: { type: Date, default: Date.now, index: true },
}, { collection: 'academy_progreso', minimize: false });
ProgresoSchema.index({ usuario: 1, cursoId: 1 }, { unique: true });

// Intento de una evaluación de módulo. Las preguntas y respuestas se corrigen SOLO aquí.
const IntentoSchema = new Schema({
    usuario:     { type: String, required: true, index: true },
    cursoId:     { type: Schema.Types.ObjectId, required: true },
    moduloClave: { type: String, required: true },
    version:     { type: Number, required: true },
    evaluacionSnapshot: { type: Mixed, default: null }, // preguntas originales, solo servidor
    orden:       { type: [String], default: [] },    // ids de preguntas en el orden mostrado
    estado:      { type: String, enum: ['abierto', 'enviado', 'revision'], default: 'abierto' },
    inicio:      { type: Date, default: Date.now },
    expira:      { type: Date, required: true },
    enviadoEn:   { type: Date, default: null },
    respuestas:  { type: Mixed, default: {} },
    detalle:     { type: Mixed, default: {} },       // id → { puntos, max, correcta }
    nota:        { type: Number, default: null },    // 0–100
    aprobado:    { type: Boolean, default: false },
    fueraDeTiempo: { type: Boolean, default: false },
    progresoPendiente: { type: Boolean, default: false },
    progresoReintento: { type: Date, default: null },
}, { collection: 'academy_intentos' });
IntentoSchema.index({ usuario: 1, cursoId: 1, moduloClave: 1, inicio: -1 });
IntentoSchema.index({ progresoPendiente: 1, progresoReintento: 1 });
// Un único intento abierto por evaluación (dos pestañas no abren dos)
IntentoSchema.index({ usuario: 1, cursoId: 1, moduloClave: 1 }, { unique: true, partialFilterExpression: { estado: 'abierto' }, name: 'un_intento_abierto' });

// Proyecto de módulo o proyecto final. Lo aprueba una persona del equipo: es la evidencia
// práctica que el navegador del estudiante, por sí solo, no puede dar.
const EntregaSchema = new Schema({
    usuario:     { type: String, required: true, index: true },
    cursoId:     { type: Schema.Types.ObjectId, required: true },
    cursoSlug:   { type: String, required: true },
    moduloClave: { type: String, required: true },   // 'final' = proyecto final del curso
    url:         { type: String, default: '' },
    texto:       { type: String, default: '' },
    codigo:      { type: String, default: '' },
    estado:      { type: String, enum: ['pendiente', 'aprobada', 'rechazada'], default: 'pendiente', index: true },
    nota:        { type: Number, default: null },
    comentario:  { type: String, default: '' },
    revisor:     { type: String, default: '' },
    fecha:       { type: Date, default: Date.now },
    revisadaEn:  { type: Date, default: null },
    activaUnica: { type: Boolean }, // nuevas entregas; no reescribir históricos
}, { collection: 'academy_entregas' });
EntregaSchema.index({ usuario: 1, cursoId: 1, moduloClave: 1, fecha: -1 });
EntregaSchema.index({ usuario: 1, cursoId: 1, moduloClave: 1 }, { unique: true, partialFilterExpression: { activaUnica: true }, name: 'entrega_activa_unica' });

const CertificadoSchema = new Schema({
    codigo:      { type: String, required: true, unique: true },
    usuario:     { type: String, required: true, index: true },
    nombre:      { type: String, default: '' },
    cursoId:     { type: Schema.Types.ObjectId, required: true },
    cursoSlug:   { type: String, required: true },
    cursoTitulo: { type: String, required: true },
    version:     { type: Number, default: 1 },
    nota:        { type: Number, required: true },
    horas:       { type: Number, default: 0 },
    emitido:     { type: Date, default: Date.now },
    firma:       { type: String, required: true },
    visible:     { type: Boolean, default: false },   // mostrar en el perfil público (lo decide el estudiante)
    revocado:    { type: Boolean, default: false },
    motivoRevocado: { type: String, default: '' },
}, { collection: 'academy_certificados' });
CertificadoSchema.index({ usuario: 1, cursoId: 1 }, { unique: true, partialFilterExpression: { revocado: false }, name: 'un_certificado_vigente' });

const IncidenciaSchema = new Schema({
    usuario:   { type: String, required: true, index: true },
    cursoSlug: { type: String, default: '' },
    leccion:   { type: String, default: '' },
    tipo:      { type: String, enum: ['contenido', 'ejecucion', 'pago', 'acceso', 'certificado', 'otro'], default: 'otro' },
    mensaje:   { type: String, required: true },
    estado:    { type: String, enum: ['abierta', 'resuelta', 'descartada'], default: 'abierta', index: true },
    respuesta: { type: String, default: '' },
    por:       { type: String, default: '' },
    fecha:     { type: Date, default: Date.now },
}, { collection: 'academy_incidencias' });

module.exports = {
    Curso: modelo('AcademyCurso', CursoSchema),
    Publicacion: modelo('AcademyPublicacion', PublicacionSchema),
    Modulo: modelo('AcademyModulo', ModuloSchema),
    Leccion: modelo('AcademyLeccion', LeccionSchema),
    Media: modelo('AcademyMedia', MediaSchema),
    Adquisicion: modelo('AcademyAdquisicion', AdquisicionSchema),
    Progreso: modelo('AcademyProgreso', ProgresoSchema),
    Intento: modelo('AcademyIntento', IntentoSchema),
    Entrega: modelo('AcademyEntrega', EntregaSchema),
    Certificado: modelo('AcademyCertificado', CertificadoSchema),
    Incidencia: modelo('AcademyIncidencia', IncidenciaSchema),
};
