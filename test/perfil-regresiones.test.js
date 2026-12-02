'use strict';
// Regresiones del perfil restaurado: sin navegador, base de datos ni red.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const perfil = fs.readFileSync('public/js/06-perfil.js', 'utf8');
const ajustes = fs.readFileSync('public/js/10-ajustes-sesion.js', 'utf8');
const nodes = new Map();
const make = () => ({
    style: {}, value: '', textContent: '', innerHTML: '',
    classList: { toggle() {} },
    removeAttribute(key) { delete this[key]; },
    replaceChildren(child) { this.firstChild = child; }
});
const get = id => { if (!nodes.has(id)) nodes.set(id, make()); return nodes.get(id); };
const ctx = {
    document: { getElementById: get, createElement: make },
    window: {}, cldOpt: x => x, CLD_AVATAR: '', CLD_BANNER: '',
    LS: { get: () => null }, console,
    fetch: async () => { throw new Error('Unexpected fetch'); }
};
const end = perfil.indexOf('// ── Inner tab switching');
const endBanner = ajustes.indexOf('function pfPreviewBanner');
assert.ok(end > 0 && endBanner > 0);
vm.createContext(ctx);
vm.runInContext(perfil.slice(0, end) + '\n' + ajustes.slice(0, endBanner), ctx);
async function run() {
    const photo = 'https://example.com/avatar.jpg';
    ctx.pfMostrarAvatar(photo);
    assert.equal(get('pf-avatar-img').src, photo);
    assert.equal(get('pf-input-avatar-url').value, photo);
    get('pf-avatar-img').onerror();
    assert.equal(get('pf-avatar-img').style.display, 'none');
    ctx.pfMostrarAvatar('');
    assert.equal(get('pf-avatar-img').src, undefined);
    assert.equal(get('pf-input-avatar-url').value, '');
    assert.equal(get('pf-avatar-icon').style.display, '');
    ctx.pfMostrarBio('Hola');
    assert.equal(get('pf-bio-count').textContent, '4');
    ctx.pfMostrarBio('');
    assert.equal(get('pf-bio').textContent, 'Sin biografía');
    assert.equal(get('pf-input-bio').value, '');
    assert.equal(get('pf-bio-count').textContent, '0');
    ctx.pfApplyBanner(photo);
    assert.equal(get('pf-input-banner-url').value, photo);
    ctx.pfApplyBanner('');
    assert.equal(get('pf-input-banner-url').value, '');
    assert.equal(get('pf-cover').style.backgroundImage, '');
    let resolveOld;
    ctx.fetch = () => new Promise(resolve => { resolveOld = resolve; });
    vm.runInContext("pfUser = 'prueba'", ctx);
    const pending = ctx.pfLoadUserData();
    ctx.pfInvalidarPerfil();
    ctx.pfMostrarBio('Guardado reciente');
    resolveOld({ ok: true, json: async () => ({ usuario: { bio: 'Respuesta anterior' } }) });
    await pending;
    assert.equal(get('pf-bio').textContent, 'Guardado reciente');
    console.log('Perfil: avatar, portada, biografía y respuesta obsoleta: OK');
}
run().catch(e => { console.error(e); process.exitCode = 1; });
