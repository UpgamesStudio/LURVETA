/**
 * Órbita · la orden antes de salir. Sin DOM: se prueba con Node (pruebas/orbita/logica.cjs).
 *
 * Reglas aprobadas con el diseño:
 *  - Nexa lee la orden pieza por pieza y la cuenta empieza cuando TERMINA de leer, nunca antes.
 *  - «Espera» se oye durante toda la lectura y toda la cuenta, sin confundirlo con la voz de Nexa.
 *  - 3 segundos; 8 con lector de pantalla.
 *  - Cambiar una pieza vuelve a leer y a contar desde cero.
 *  - Si la voz falla o no avisa que terminó, no sale nada sola: queda esperando a la persona.
 */
(function (raiz) {
  'use strict';
  const O = raiz.Orbita;
  const limpia = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const veces = (t, re) => (t.match(re) || []).length;
  const PARA = /\b(?:espera(?:te)?|para(?:te)?|detente|alto|cancela(?:lo)?|no lo envies)\b/g;
  const YA = /\b(?:envialo|mandalo|enviar ya|envia ya)\b/g;

  /**
   * Qué pidió la persona mientras Nexa lee o cuenta. `leyendo` es lo que Nexa está diciendo en voz alta: el micrófono
   * también la oye a ella, así que una palabra solo cuenta si suena más veces de las que Nexa la dice.
   * → { tipo: 'espera' | 'ya' } | { tipo: 'cambia', de, a } | null
   */
  function entiende(oido, leyendo) {
    const t = limpia(oido), eco = limpia(leyendo);
    if (!t) return null;
    if (veces(t, PARA) > veces(eco, PARA)) return { tipo: 'espera' };
    const c = /\bcambia(?:lo|r)?\s+(?:a\s+)?(.+?)\s+por\s+(.+)$/.exec(t);
    if (c && !eco.includes(c[0])) return { tipo: 'cambia', de: c[1], a: c[2] };
    if (veces(t, YA) > veces(eco, YA)) return { tipo: 'ya' };
    return null;
  }

  /** Separa lo que se va oyendo en renglones con piezas, para que se vea lo que Nexa entendió mientras se habla. */
  function partes(oido) {
    const t = String(oido || '').replace(/^\s*(?:oye\s+)?nexa[,\s]+/i, '').replace(/\s+/g, ' ').trim();
    if (!t) return [];
    const aviso = (O.ayuda && O.ayuda.partes(t)) || (O.recordatorio && O.recordatorio.partes(t));
    if (aviso) return aviso;
    const mayus = x => x.charAt(0).toUpperCase() + x.slice(1), pieza = x => ({ p: mayus(x.trim()) });
    let m = /^((?:escr[ií]be(?:le)?|m[aá]nda(?:le)?(?: un mensaje)?|env[ií]a(?:le)?(?: un mensaje)?|dile)\s+a)(?:\s+(.+))?$/i.exec(t);
    if (m) {
      const filas = [[mayus(m[1])]];
      let resto = m[2] || '';
      if (!resto) return filas;
      const por = /^(.+?)\s+por\s+(whatsapp(?: business)?|sms|telegram|mensaje|instagram)\b\s*(.*)$/i.exec(resto);
      let quien = resto, app = '', dice = '';
      if (por) { quien = por[1]; app = por[2]; dice = por[3]; }
      const que = /^(.+?)(?:\s+que\s+|\s*:\s*)(.+)$/i.exec(quien);
      if (que) { quien = que[1]; dice = que[2] + (dice ? ' ' + dice : ''); }
      dice = dice.replace(/^que\s+/i, '');
      filas.push([pieza(quien)]);
      if (app) filas.push(['por', pieza(app.replace(/whatsapp/i, 'WhatsApp').replace(/sms/i, 'SMS'))]);
      if (dice) filas.push([pieza(dice)]);
      return filas;
    }
    m = /^((?:ll[aá]ma(?:le)?|m[aá]rca(?:le)?)(?:\s+a)?|abre|busca|publica)\s+(.+)$/i.exec(t);
    if (m) return [[mayus(m[1])], [pieza(m[2])]];
    return [[mayus(t)]];
  }

  /**
   * Lectura y cuenta atrás.
   * @param {{ textos: string[], segundos?: number,
   *   hablar: (texto: string) => Promise<boolean>, callar: () => void,
   *   alCambio?: (e: {fase: string, pieza: number, faltan: number}) => void, enviar: (textos: string[]) => void,
   *   ahora?: () => number, pon?: Function, quita?: Function }} o
   *   hablar resuelve true al terminar de decirlo; false si no se pudo.
   */
  function salida(o) {
    const ahora = o.ahora || (() => performance.now()), pon = o.pon || ((f, ms) => setTimeout(f, ms)), quita = o.quita || (id => clearTimeout(id));
    let textos = [...o.textos], fase = 'quieta', pieza = -1, turno = 0, id = 0, desde = 0;
    const total = (o.segundos || 3) * 1000;
    const faltan = () => fase === 'cuenta' ? Math.max(1, Math.ceil((total - (ahora() - desde)) / 1000)) : 0;
    const di = (f, p = -1) => { fase = f; pieza = p; if (o.alCambio) o.alCambio({ fase, pieza, faltan: faltan() }); };
    /** Lo que tarda una frase leída muy despacio, con margen: pasado eso, la voz se da por perdida. */
    const tope = t => 5000 + t.length * 160;
    const conTope = t => new Promise(ok => { const v = pon(() => ok(false), tope(t)); Promise.resolve(o.hablar(t)).then(x => { quita(v); ok(x !== false); }, () => { quita(v); ok(false); }); });
    const corta = () => { turno++; quita(id); id = 0; o.callar(); };

    async function lee() {
      corta();
      const yo = turno;
      for (let i = 0; i < textos.length; i++) {
        di('lee', i);
        const bien = await conTope(textos[i]);
        if (yo !== turno) return;
        if (!bien) { o.callar(); return di('muda'); }
      }
      desde = ahora(); di('cuenta');
      const tic = () => {
        if (yo !== turno) return;
        if (ahora() - desde >= total) return sale();
        di('cuenta'); id = pon(tic, Math.max(16, 1000 - (ahora() - desde) % 1000));
      };
      id = pon(tic, 1000);
    }
    function sale() { if (fase === 'enviada') return; corta(); di('enviada'); o.enviar([...textos]); }
    function espera() { if (fase === 'enviada') return; corta(); di('espera'); }
    return {
      lee, espera, yaMismo: sale,
      /** Cambia una pieza y vuelve a empezar: se lee todo otra vez y la cuenta sale de cero. */
      cambia(i, texto) { if (fase === 'enviada') return; textos[i] = texto; return lee(); },
      /** Lo que oyó el micrófono. Devuelve lo entendido, por si la pantalla tiene que resolver un cambio. */
      oye(oido) {
        if (fase === 'enviada' || fase === 'quieta') return null;
        const e = entiende(oido, fase === 'lee' ? textos[pieza] : '');
        if (e && e.tipo !== 'ya') espera(); else if (e) sale();
        return e;
      },
      avance: () => fase === 'cuenta' ? O.entre((ahora() - desde) / total) : fase === 'enviada' ? 1 : 0,
      cierra: () => { corta(); fase = 'enviada'; },
      get fase() { return fase; }, get pieza() { return pieza; }, get faltan() { return faltan(); }, get textos() { return [...textos]; }
    };
  }

  O.orden = { limpia, entiende, partes, salida, SEGUNDOS: 3, SEGUNDOS_LECTOR: 8 };
})(typeof window !== 'undefined' ? window : globalThis);
