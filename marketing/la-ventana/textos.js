// Dibuja cada frase como PNG transparente, a tamaño final, en textos/<h|v>/. También el logotipo, con sus medidas exactas.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), A = (...p) => path.join(__dirname, ...p);
const f = (n, a) => `@font-face{font-family:${n};src:url(data:font/woff2;base64,${fs.readFileSync(A('../../lurveta-new/m', a + '.woff2')).toString('base64')}) format('woff2');font-weight:100 900;font-style:${a.endsWith('-i') ? 'italic' : 'normal'}}`;
const css = f('S', 'serif') + f('S', 'serif-i') + f('O', 'outfit') + `body{margin:0;background:transparent;color:#F4F1EC;font-family:S;letter-spacing:-.012em;line-height:.98}i{color:#F7AE62}div{display:inline-block;padding:40px;white-space:pre}.o{font-family:O;letter-spacing:.002em;line-height:1.45;font-weight:400}.t{color:#1C0C04}.t i{color:#1C0C04}`;
// nombre: [texto, px en 4K horizontal, px en vertical 1080, clase, texto vertical]
const T = {
  hora: ['2:47 a. m.', 230, 128], duermen: ['Todos duermen.', 230, 128], tuno: ['<i>Tú no.</i>', 230, 128],
  idea: ['Una idea\n<i>no te deja dormir.</i>', 190, 112], carpeta: ['Y se queda\n<i>en una carpeta.</i>', 176, 108],
  mil: ['Hay mil sitios donde dejarla.', 190, 108, '', 'Hay mil sitios\ndonde dejarla.'], ninguno: ['<i>Ninguno es su casa.</i>', 190, 108],
  ysi: ['¿Y si tuviera <i>dónde vivir?</i>', 210, 116, '', '¿Y si tuviera\n<i>dónde vivir?</i>'], esto: ['Esto es <i>Lurveta.</i>', 210, 128],
  apoya: ['Tu comunidad <i>te apoya.</i>', 190, 118, '', 'Tu comunidad\n<i>te apoya.</i>'], noventa: ['El 90 % de cada apoyo <i>es para ti.</i>', 190, 112, '', 'El 90 % de cada\napoyo <i>es para ti.</i>'],
  nota: ['Para retirar: 18 años, 100 seguidores, correo confirmado y un mínimo de 500 Lurs ganados (US$10).', 50, 28, 'o', 'Para retirar: 18 años, 100 seguidores, correo confirmado\ny un mínimo de 500 Lurs ganados (US$10).'],
  tuyo: ['Y lo que creas <i>sigue siendo tuyo.</i>', 190, 112, '', 'Y lo que creas\n<i>sigue siendo tuyo.</i>'],
  empieza: ['Lurveta acaba de empezar.', 180, 104, '', 'Lurveta\nacaba de empezar.'], esperan: ['<i>Y hay ventanas esperando.</i>', 180, 104, '', '<i>Y hay ventanas\nesperando.</i>'],
  enciende: ['Enciende\n<i>la tuya.</i>', 330, 170, 't'], crea: ['Todo lo que se crea', 230, 112], vive: ['vive <i>aquí.</i>', 250, 150],
  url: ['Enciende tu ventana en <i>lurveta.com</i>', 176, 92, '', 'Enciende tu ventana en\n<i>lurveta.com</i>'], gratis: ['Crear tu cuenta es gratis. Para mayores de 18 años.', 68, 38, 'o'],
};
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 3840, height: 1200 } });
  for (const v of ['h', 'v']) {
    fs.mkdirSync(A('textos', v), { recursive: true });
    for (const [n, [t, a, c, k = '', tv]] of Object.entries(T)) {
      await p.setContent(`<style>${css}</style><div class="${k}" style="font-size:${v === 'h' ? a : c}px;${v === 'v' ? 'text-align:center' : ''}">${v === 'v' ? tv || t : t}</div>`); await p.evaluate(() => document.fonts.ready);
      await p.locator('div').screenshot({ path: A('textos', v, n + '.png'), omitBackground: true });
    }
    // el logotipo entero, a la escala a la que la cámara deja el edificio (409,4 unidades = 66 % u 80 % del ancho); solo se ve la palabra
    const w = v === 'h' ? 3840 * .66 : 1080 * .8, s = fs.readFileSync(A('../../public/icons/logo-lurveta.svg'), 'utf8').replace('<svg', `<svg style="display:block;width:${w}px"`);
    await p.setContent(`<style>body{margin:0;background:transparent}</style>${s}`); await p.locator('svg').screenshot({ path: A('textos', v, 'logo.png'), omitBackground: true });
  }
  await b.close();
})();
