/**
 * nexus/paisApp.js — La descarga de la Nexa pública es solo para Latinoamérica (decisión del dueño, 25 dic 2026).
 *
 * De dónde sale el país, en orden:
 *  1. La cabecera que ponga un proxy de confianza, si el dueño la configura (NEXA_PAIS_CABECERA, p. ej. cf-ipcountry).
 *  2. La zona horaria del navegador (?zona=America/Bogota), que manda la página.
 *  3. Lo que la persona declara con el botón «Estoy en Latinoamérica» (?declara=1), aprobado por él.
 * Es un límite honesto, no un candado: con una VPN, cambiando la hora o pasando el archivo se salta. No se usa para nada
 * de seguridad ni se guarda. Cuba no está: varios proveedores que usa Nexa no prestan servicio allí.
 */
'use strict';
const PAISES = Object.freeze({
    AR: 'Argentina',
    BO: 'Bolivia',
    BR: 'Brasil',
    CL: 'Chile',
    CO: 'Colombia',
    CR: 'Costa Rica',
    DO: 'República Dominicana',
    EC: 'Ecuador',
    SV: 'El Salvador',
    GT: 'Guatemala',
    HN: 'Honduras',
    MX: 'México',
    NI: 'Nicaragua',
    PA: 'Panamá',
    PY: 'Paraguay',
    PE: 'Perú',
    PR: 'Puerto Rico',
    UY: 'Uruguay',
    VE: 'Venezuela',
});
const ZONAS = new Map(Object.entries({
    AR: 'America/Argentina/Buenos_Aires America/Argentina/Cordoba America/Argentina/Salta America/Argentina/Jujuy America/Argentina/Tucuman America/Argentina/Catamarca America/Argentina/La_Rioja America/Argentina/San_Juan America/Argentina/Mendoza America/Argentina/San_Luis America/Argentina/Rio_Gallegos America/Argentina/Ushuaia America/Buenos_Aires America/Cordoba America/Rosario America/Mendoza America/Jujuy America/Catamarca',
    BO: 'America/La_Paz',
    BR: 'America/Noronha America/Belem America/Fortaleza America/Recife America/Araguaina America/Maceio America/Bahia America/Sao_Paulo America/Campo_Grande America/Cuiaba America/Santarem America/Porto_Velho America/Boa_Vista America/Manaus America/Eirunepe America/Rio_Branco America/Porto_Acre Brazil/East',
    CL: 'America/Santiago America/Coyhaique America/Punta_Arenas Pacific/Easter Chile/Continental',
    CO: 'America/Bogota',
    CR: 'America/Costa_Rica',
    DO: 'America/Santo_Domingo',
    EC: 'America/Guayaquil Pacific/Galapagos',
    SV: 'America/El_Salvador',
    GT: 'America/Guatemala',
    HN: 'America/Tegucigalpa',
    MX: 'America/Mexico_City America/Cancun America/Merida America/Monterrey America/Matamoros America/Chihuahua America/Ciudad_Juarez America/Ojinaga America/Mazatlan America/Bahia_Banderas America/Hermosillo America/Tijuana America/Santa_Isabel America/Ensenada Mexico/General',
    NI: 'America/Managua',
    PA: 'America/Panama',
    PY: 'America/Asuncion',
    PE: 'America/Lima',
    PR: 'America/Puerto_Rico',
    UY: 'America/Montevideo',
    VE: 'America/Caracas',
}).flatMap(([pais, zonas]) => zonas.split(' ').map(z => [z, pais])));

const enCabecera = (req, env) => {
    const nombre = String(env.NEXA_PAIS_CABECERA || '').trim().toLowerCase();
    const v = nombre ? String((req.headers || {})[nombre] || '').trim().toUpperCase() : '';
    return /^[A-Z]{2}$/.test(v) && v !== 'XX' ? v : '';
};
/** → { permitido, pais: 'CO'|…|null, por: 'red'|'zona'|'declarado'|'nada' } */
function revisar(req, env = process.env) {
    const red = enCabecera(req, env), zona = ZONAS.get(String(req.query?.zona || '').trim().slice(0, 60)) || '';
    const pais = red || zona || null, por = red ? 'red' : zona ? 'zona' : 'nada';
    if (pais && PAISES[pais]) return { permitido: true, pais, por };
    if (String(req.query?.declara || '') === '1') return { permitido: true, pais: null, por: 'declarado' };
    return { permitido: false, pais, por };
}

module.exports = { PAISES, ZONAS, revisar };
