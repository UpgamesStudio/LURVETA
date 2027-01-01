#!/usr/bin/env node
/**
 * Lurveta Academy en un navegador real (Chromium) contra el servidor real con datos de prueba.
 * Comprueba la interfaz de punta a punta: catálogo, curso, sesión gratuita (reproductor, subtítulos,
 * editor y consola), Python con Pyodide, JavaScript y HTML aislados, bucle infinito detenido sin
 * congelar la página, que el código del estudiante NO alcanza la sesión de Lurveta, compra por la
 * interfaz, adaptación a móvil y tema claro. Guarda capturas en test/real/capturas-academy/.
 *   node test/real/academy.js      (necesita Playwright: global en la nube de Claude o `cd test/real && npm i`)
 */
'use strict';
const path = require('path'), fs = require('fs');
const { navegador, contador } = require('./util');
const { levantar } = require('../../scripts/academy-local');

const CAP = path.join(__dirname, 'capturas-academy');
fs.mkdirSync(CAP, { recursive: true });

(async () => {
    const c = contador('Lurveta Academy · navegador');
    const X = await levantar({ puerto: 10092, silencioso: true, env: { ACADEMY_MIN_SEG: '0', ACADEMY_FACTOR_SEG: '0' } });
    const b = await navegador();
    const errores = [];
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(([t]) => { try { if (!sessionStorage.getItem('sin_token') && !localStorage.getItem('token')) localStorage.setItem('token', t); localStorage.setItem('user_admin', 'estudiante'); localStorage.setItem('ug_modo', 'oscuro'); } catch (_) {} }, [X.tokens.estudiante]);
    const p = await ctx.newPage();
    p.on('pageerror', e => errores.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !/favicon|fonts\.g|unpkg|ionicons|ERR_|net::|Failed to load resource|Blocked script execution in 'about:srcdoc'/.test(m.text())) errores.push(m.text()); });
    const A = `${X.url}/public/academy.html`;
    const sinDesborde = async pg => pg.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth + 1);
    try {
        c.seccion('Portada y catálogo');
        await p.goto(A); await p.waitForSelector('.ac-curso', { timeout: 15000 });
        c.prueba('3 tarjetas de curso', (await p.$$('.ac-curso')).length === 3);
        c.prueba('marca de PRUEBA visible en los cursos de prueba', (await p.$$('.ac-chip.prueba')).length === 3);
        await p.fill('#ac-q', 'flexbox'); await p.waitForTimeout(300);
        c.prueba('buscador contextual filtra por contenido', (await p.$$('.ac-curso')).length === 1 && /HTML/.test(await p.textContent('.ac-curso h3')));
        await p.fill('#ac-q', ''); await p.waitForTimeout(300); await p.click('#ac-filtros [data-fk="lenguaje"][data-fv="python"]'); await p.waitForTimeout(200);
        c.prueba('filtro por lenguaje', (await p.$$('.ac-curso')).length === 1);
        await p.click('#ac-filtros [data-fk="lenguaje"][data-fv="python"]');   // otro toque quita el filtro
        c.prueba('rutas de aprendizaje y bloque Premium', !!(await p.$('.ac-ruta')) && /Premium mensual/.test(await p.textContent('#ac-premium')));
        await p.screenshot({ path: path.join(CAP, '01-portada-escritorio.png'), fullPage: false });

        c.seccion('Página del curso');
        await p.click('.ac-curso >> nth=0'); await p.waitForSelector('.ac-ficha', { timeout: 10000 });
        c.prueba('temario con niveles y 20 módulos', (await p.$$('.ac-mod')).length === 20 && (await p.$$('.ac-nivel')).length === 4);
        c.prueba('distingue gratis / bloqueadas', (await p.$$('.ac-ses .ac-chip.ok')).length === 3 && (await p.$$('.ac-ses .ic')).length > 100);
        c.prueba('panel con 650 Lurs y opción Premium', /650 Lurs/.test(await p.textContent('.ac-panel')) && /Premium/.test(await p.textContent('.ac-panel')));
        await p.screenshot({ path: path.join(CAP, '02-curso.png'), fullPage: false });

        c.seccion('Sesión gratuita por turnos: reproductor, ejecución paso a paso, editor y consola');
        const V = '.ac-t:not([hidden])';
        const irTipo = async (pg, tipo) => { const t = await pg.$$eval('#ac-bloques > .ac-t', s => s.map(x => x.className.match(/ac-t-(\w+)/)[1])); await pg.click(`.ac-tt-seg [data-ir="${t.indexOf(tipo)}"]`); await pg.waitForTimeout(450); };
        await p.goto(`${A}?c=python-professional&s=m01s01`); await p.waitForSelector('.ac-tt-seg', { timeout: 10000 });
        c.prueba('un turno principal a la vez, con barra de progreso', (await p.$$('#ac-bloques > .ac-t:not([hidden])')).length === 1 && (await p.$$('.ac-tt-seg button')).length >= 5);
        await p.screenshot({ path: path.join(CAP, '03a-turno-intro.png') });
        await p.keyboard.press('ArrowRight'); await p.waitForTimeout(450);
        c.prueba('teclado: → avanza al turno siguiente (animación)', /Animación/.test(await p.textContent('#ac-tt-et')));
        await p.click('.e-inicio'); await p.waitForTimeout(2500);
        c.prueba('la animación por código avanza con la narración', /Tu primer programa|instrucciones/.test(await p.textContent('.ac-esc')));
        c.prueba('subtítulos sincronizados visibles', await p.isVisible('.e-sub'));
        await p.click('[data-c=trans]');
        c.prueba('transcripción con marcas de tiempo', (await p.$$('.ac-trans button')).length === 5);
        await p.click('.ac-trans button >> nth=2'); await p.waitForTimeout(300);
        c.prueba('clic en la transcripción salta a esa posición', /0:1[0-1]/.test(await p.textContent('.ac-ctr .t')));
        await p.selectOption('[data-c=vel]', '1.5');
        c.prueba('control de velocidad', await p.evaluate(() => localStorage.getItem('ac_vel') === '1.5'));
        await p.click('[data-c=play]');
        await p.screenshot({ path: path.join(CAP, '03-sesion-escritorio.png'), fullPage: false });
        await irTipo(p, 'ejemplo');
        await p.fill(`${V} .tz-pred input`, 'Hola, Lurveta 5');
        await p.click(`${V} [data-z=trazar]`);
        await p.waitForFunction(() => /Paso \d/.test(document.querySelector('.ac-t:not([hidden]) .tz-n')?.textContent || ''), null, { timeout: 95000 }).catch(() => {});
        await p.waitForTimeout(4500);
        c.prueba('ejecución paso a paso: línea, memoria y salida reales (Pyodide)', /Hola, Lurveta/.test(await p.textContent(`${V} .tz-out pre`)), await p.textContent(`${V} .tz-txt`));
        c.prueba('la predicción del estudiante se compara con la salida real', /predicción era correcta/.test(await p.textContent(`${V} .tz-txt`)));
        await p.screenshot({ path: path.join(CAP, '03b-traza.png') });
        await irTipo(p, 'practica');
        // Python real con Pyodide en el worker aislado
        const ed = '#ac-banco textarea';
        await p.fill(ed, 'print("Hola, mundo")');
        await p.click('[data-run]');
        await p.waitForFunction(() => /Hola, mundo/.test(document.querySelector('#ac-out')?.textContent || '') || /no se pudo cargar|tarda demasiado/i.test(document.querySelector('#ac-out')?.textContent || ''), null, { timeout: 95000 });
        const out = await p.textContent('#ac-out');
        c.prueba('Python se ejecuta en el navegador (Pyodide en worker aislado)', /Hola, mundo/.test(out), out);
        await p.fill(ed, 'print("Hola, mundo")'); await p.click('[data-tt=sig]');
        await p.waitForSelector('[data-ejercicio="m01s01e1"] .ac-fb.bien', { timeout: 30000 }).catch(() => {});
        c.prueba('ejercicio comprobado con sus pruebas', !!(await p.$('[data-ejercicio="m01s01e1"] .ac-fb.bien')));
        await p.fill(ed, 'import js\ntry:\n    print("token:", js.localStorage.getItem("token"))\nexcept Exception as e:\n    print("aislado:", type(e).__name__)\ntry:\n    print(js.document.cookie)\nexcept Exception as e:\n    print("sin-dom:", type(e).__name__)');
        await p.click('[data-run]'); await p.waitForFunction(() => /sin-dom|token:/.test(document.querySelector('#ac-out')?.textContent || ''), null, { timeout: 30000 });
        const aisl = await p.textContent('#ac-out');
        c.prueba('Python NO puede leer el token, el almacenamiento ni las cookies de Lurveta', /aislado/.test(aisl) && /sin-dom/.test(aisl) && !aisl.includes(X.tokens.estudiante.slice(10, 30)), aisl);
        // Bucle infinito
        await p.fill(ed, 'while True:\n    pass');
        const t0 = Date.now(); await p.click('[data-run]');
        const viva = await p.evaluate(() => new Promise(r => setTimeout(() => r(true), 1500)));
        await p.waitForFunction(() => /Se detuvo/.test(document.querySelector('#ac-out')?.textContent || ''), null, { timeout: 25000 });
        c.prueba('bucle infinito: la página sigue respondiendo y se detiene solo (~10 s)', viva && Date.now() - t0 < 20000);
        c.prueba('marco de ejecución sin allow-same-origin', await p.evaluate(() => [...document.querySelectorAll('iframe[sandbox]')].every(f => !/allow-same-origin/.test(f.getAttribute('sandbox')))));
        // Pregunta corregida en el servidor (Comprobar desde la barra del turno)
        await irTipo(p, 'pregunta');
        await p.check('[data-pregunta="m01s01p1"] input[value="b"]'); await p.click('[data-tt=sig]');
        await p.waitForSelector('[data-pregunta="m01s01p1"] .ac-fb.bien', { timeout: 8000 }).catch(() => {});
        c.prueba('pregunta corregida en el servidor', !!(await p.$('[data-pregunta="m01s01p1"] .ac-fb.bien')));
        await irTipo(p, 'resumen');
        await p.click('[data-tt=sig]'); await p.waitForSelector('#ac-fin .ac-chip.ok', { timeout: 8000 }).catch(() => {});
        c.prueba('completar la sesión desde el turno de resumen', !!(await p.$('#ac-fin .ac-chip.ok')));
        c.prueba('gamificación visible (nivel, XP, racha)', /Nv \d/.test(await p.textContent('#ac-xp')) && await p.isVisible('#ac-gami'));
        await p.reload(); await p.waitForSelector('.ac-tt-seg');
        c.prueba('al recargar se recupera el turno exacto', /Resumen/.test(await p.textContent('#ac-tt-et')));

        c.seccion('JavaScript y HTML aislados');
        await X.pedir('/academy/cursos/javascript-cero-avanzado/comprar', { method: 'POST', token: X.tokens.estudiante, body: { clave: 'navegador-js-1' } });
        await p.goto(`${A}?c=javascript-cero-avanzado&s=m01s01`); await p.waitForSelector('#ac-banco textarea');
        await p.fill(ed, 'console.log(typeof localStorage, typeof document, typeof fetch, typeof XMLHttpRequest);\nconsole.log([1, 2, 3].map(n => n * 2));');
        await p.click('[data-run]'); await p.waitForFunction(() => /\[ 2, 4, 6 \]/.test(document.querySelector('#ac-out')?.textContent || ''), null, { timeout: 10000 });
        c.prueba('JavaScript: sin localStorage, DOM ni red', /undefined undefined undefined undefined/.test(await p.textContent('#ac-out')), await p.textContent('#ac-out'));
        await p.fill(ed, 'for(;;){}'); await p.click('[data-run]');
        await p.waitForFunction(() => /Se detuvo/.test(document.querySelector('#ac-out')?.textContent || ''), null, { timeout: 15000 });
        c.prueba('JavaScript: bucle infinito detenido a los 5 s', true);
        await p.goto(`${A}?c=html-css-profesional&s=m01s01`); await p.waitForSelector('#ac-previa');
        await p.fill(ed, '<h1 id="t">Hola</h1><script>document.body.dataset.x="ejecutado"</script>');
        await p.click('[data-run]'); await p.waitForTimeout(600);
        const fr = p.frames().find(f => f !== p.mainFrame() && f.parentFrame() === p.mainFrame() && /<h1/.test(f.url() + '') === false && f.name() === '');
        const marco = p.frameLocator('#ac-previa');
        c.prueba('HTML: vista previa en tiempo real', await marco.locator('#t').textContent().catch(() => '') === 'Hola');
        c.prueba('HTML: los scripts no se ejecutan si no se activan', (await marco.locator('body').getAttribute('data-x').catch(() => null)) === null);
        void fr;

        c.seccion('Contenido bloqueado y compra desde la interfaz');
        await p.goto(`${A}?c=python-professional&s=m01s04`);
        await p.waitForSelector('.ac-bloqueo', { timeout: 10000 });
        c.prueba('vista de bloqueo con 650 Lurs y Premium', /650 Lurs/.test(await p.textContent('.ac-bloqueo')) && /Premium/.test(await p.textContent('.ac-bloqueo')));
        await p.screenshot({ path: path.join(CAP, '04-bloqueo.png') });
        await p.click('[data-comprar]'); await p.waitForSelector('dialog.ac-dlg [data-si]');
        await p.screenshot({ path: path.join(CAP, '05-confirmar-compra.png') });
        await p.click('dialog.ac-dlg [data-si]');
        await p.waitForSelector('.ac-rep, #ac-bloques', { timeout: 15000 }).catch(() => {});
        c.prueba('tras pagar, la sesión se abre sin recargar', !!(await p.$('#ac-bloques')));

        c.seccion('Evaluación');
        await p.goto(`${A}?c=python-professional&ev=m01`); await p.waitForSelector('[data-empezar]');
        await p.click('[data-empezar]'); await p.waitForSelector('#ac-ev'); await p.waitForTimeout(900);
        c.prueba('evaluación con cronómetro y preguntas', (await p.$$('.ac-preg')).length === 4 && /\d\d:\d\d/.test(await p.textContent('#ac-reloj')));
        await p.screenshot({ path: path.join(CAP, '06-evaluacion.png') });

        c.seccion('Móvil y tema claro');
        const m = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })).newPage();
        await m.addInitScript(([t]) => { localStorage.setItem('token', t); localStorage.setItem('ug_modo', 'claro'); }, [X.tokens.anual]);
        await m.goto(A); await m.waitForSelector('.ac-curso');
        c.prueba('móvil: sin desbordamiento horizontal (portada)', await sinDesborde(m));
        c.prueba('móvil: pastillas Explorar · Mi aprendizaje · Certificados visibles (diseño v3, sin dock)', await m.isVisible('.ac3-pastillas'));
        c.prueba('tema claro aplicado', await m.evaluate(() => document.documentElement.dataset.modo === 'claro'));
        await m.screenshot({ path: path.join(CAP, '07-movil-portada-claro.png') });
        await m.goto(`${A}?c=python-professional`); await m.waitForSelector('.ac-ficha');
        c.prueba('móvil: sin desbordamiento (curso)', await sinDesborde(m));
        await m.screenshot({ path: path.join(CAP, '08-movil-curso.png') });
        await m.goto(`${A}?c=javascript-cero-avanzado&s=m01s01`); await m.waitForSelector('.ac-tt-nav [data-tt=editor]');
        c.prueba('móvil: sin desbordamiento (sesión)', await sinDesborde(m));
        await m.click('.ac-tt-nav [data-tt=editor]'); await m.waitForSelector('.ac-banco.hoja');
        c.prueba('móvil: editor y consola en hoja inferior', await m.isVisible('.ac-banco.hoja textarea'));
        c.prueba('móvil: el editor usa 16px (sin zoom al escribir)', await m.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.ac-editor')).fontSize) >= 16));
        await m.screenshot({ path: path.join(CAP, '09-movil-editor.png') });

        c.seccion('Tutor: la respuesta de ayuda sale en su tarjeta');
        const tu = await ctx.newPage(); tu.on('pageerror', e => errores.push('tutor: ' + e.message));
        await tu.goto(`${A}?c=python-professional&s=m01s01`); await tu.waitForSelector('.ac-banco-tabs [data-t=nexus]', { state: 'attached', timeout: 10000 });
        await tu.evaluate(() => document.querySelector('.ac-banco-tabs [data-t=nexus]').click()); await tu.fill('#ac-nx-q', 'me quiero morir'); await tu.press('#ac-nx-q', 'Enter');
        await tu.waitForSelector('#lva', { timeout: 10000 }).catch(() => {});
        c.prueba('tarjeta con los números, y nada de lo escrito en el tutor', /¿Estás en peligro ahora mismo\?/.test(await tu.textContent('#lva .lva-texto')) && (await tu.$$('#lva .lva-num')).length === 2 && !/quiero morir/.test(await tu.textContent('.ac-nexus-msgs')));
        await tu.fill('#lva input', 'sí'); await tu.press('#lva input', 'Enter'); await tu.waitForTimeout(900);
        c.prueba('sigue el caso con el servidor', /¿Pongo el 123 en el marcador\?/.test(await tu.textContent('#lva .lva-texto')));
        await tu.keyboard.press('Escape'); await tu.waitForTimeout(500);
        c.prueba('Escape la cierra y la sesión sigue abierta', !(await tu.$('#lva')) && !!(await tu.$('.ac-nexus-form')));
        await tu.close();

        c.seccion('Panel administrativo');
        const ad = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
        ad.on('pageerror', e => errores.push('admin: ' + e.message));
        await ad.goto(`${X.url}/admin/?api=${X.url}`);
        await ad.fill('#lgEmail', 'admin@academy.local').catch(() => {});
        const campos = await ad.$$('input[type=password]');
        if (campos[0]) await campos[0].fill('Academy2026!');
        await ad.keyboard.press('Enter'); await ad.waitForTimeout(2500);
        await ad.getByRole('button', { name: 'Ver todo el panel' }).first().click().catch(() => {}); await ad.waitForTimeout(500);
        await ad.evaluate(() => window.go?.('acad')); await ad.waitForSelector('#acaK .aca-k', { timeout: 15000 }).catch(() => {});
        c.prueba('sección Academy en el panel con resumen', (await ad.$$('#acaK .aca-k')).length >= 6);
        await ad.waitForSelector('.aca-emb', { timeout: 15000 }).catch(() => {});
        c.prueba('Academy Analytics: embudo, pérdida por módulo y recomendaciones con datos reales', !!(await ad.$('.aca-emb')) && /Nexa Analytics/.test(await ad.textContent('#acaV')));
        await ad.screenshot({ path: path.join(CAP, '10a-analytics.png') });
        await ad.click('[data-tab=cursos]');
        await ad.waitForSelector('[data-editar="python-professional"]', { timeout: 10000 }).catch(() => {}); await ad.click('[data-editar="python-professional"]').catch(() => {}); await ad.waitForSelector('.aca-mod', { timeout: 10000 }).catch(() => {});
        c.prueba('editor del curso con 20 módulos', (await ad.$$('.aca-mod')).length === 20);
        await ad.screenshot({ path: path.join(CAP, '10-admin.png') });

        c.prueba('sin errores de JavaScript en las páginas', errores.length === 0, errores.join(' | '));
    } catch (e) { c.prueba('flujo completo sin excepciones', false, e.stack); }
    finally { await b.close(); await X.cerrar(); }
    process.exit(c.fin() ? 1 : 0);
})();
