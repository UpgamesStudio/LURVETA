// ── Economía ──
// ── polling state ──
let _ecoPollingTimer = null;

function _animateValue(el, from, to, decimals, prefix, duration) {
  if (!el) return;
  const start = performance.now();
  const diff = to - from;
  if (diff === 0) { el.textContent = prefix + to.toFixed(decimals); return; }
  function step(now) {
    const elapsed = now - start;
    const progress = Math.min(elapsed / duration, 1);
    const ease = 1 - Math.pow(1 - progress, 3);
    const current = from + diff * ease;
    el.textContent = prefix + current.toFixed(decimals);
    if (progress < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

async function pfLoadEconomia() {
  const token = LS.get('token');
  if(!token) return;
  try {
    const res = await fetch(`${PF_API}/economia/mi-saldo`,{
      headers:{ Authorization:`Bearer ${token}` }
    });
    if(!res.ok) return;
    const d = await res.json();
    if(d.success) {
      // Saldo — 4 decimales con animacion
      // Todo en UpCoins: total gastable + desglose (retirables = ganados como creador)
      const uc = d.upcoins || { total: (d.monedas || 0) + (d.saldo || 0) / 0.02, ganadas: (d.saldo || 0) / 0.02, compradas: d.monedas || 0, retenidas: (d.saldoRetenido || 0) / 0.02 };
      const saldoEl = document.getElementById('pf-saldo-display');
      const prevSaldo = parseFloat(saldoEl.dataset.val || '0');
      const newSaldo = uc.compradas + uc.ganadas;
      // Siempre el mismo valor truncado (como la cabecera): con 866,73 toFixed(0) mostraba 867 y luego 866 en cada sondeo
      const alvo = newSaldo < 100 ? Math.floor(newSaldo * 100) / 100 : Math.floor(newSaldo);
      saldoEl.dataset.val = alvo;
      _animateValue(saldoEl, prevSaldo, alvo, newSaldo < 100 ? 2 : 0, '', 800);   // la moneda la dibuja el diseño (lurveta-economia.css)
      setTimeout(() => { saldoEl.textContent = alvo.toLocaleString('es-CO', { maximumFractionDigits: 2 }); }, 850);   // separadores del español (1.234 · 12,5)   // igual que la cabecera (sin redondear hacia arriba)
      const fx = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
      fx('eco-retirables', (uc.ganadas || 0).toLocaleString('es-CO', { maximumFractionDigits: 2 }));
      fx('eco-retirables-usd', `≈ US$${(d.saldo || 0).toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
      fx('eco-monedas', (uc.compradas || 0).toLocaleString('es-CO'));
      fx('eco-retenido', (uc.retenidas || 0).toLocaleString('es-CO', { maximumFractionDigits: 2 }));
      ecoPintarRetencion(uc.retenidas || 0, d.retencion);
      ecoPintarPubPendiente(d.publicidadPendienteUsd || 0);
      // Shield H23: el servidor dice qué política aplica; los textos de ayuda la siguen (no es un control de seguridad)
      if (d.retencion && d.retencion.soloPublicidad) {
        document.querySelectorAll('[data-h23-texto]').forEach(e => { e.textContent = e.dataset.h23Texto; });
        document.querySelectorAll('[data-h23-title]').forEach(e => { e.title = e.dataset.h23Title; });
      }
      window.LVE?.saldo?.(d, uc);   // barra de distribución, meta de retiro y estado (lurveta-economia.js)
      window.ugContadorUC?.(uc.total);

      // Descargas totales con animacion
      const dlEl = document.getElementById('pf-descargas-totales');
      const prevDl = parseInt(dlEl.dataset.val || '0', 10);
      const newDl = d.descargasTotales || 0;
      dlEl.dataset.val = newDl;
      _animateValue(dlEl, prevDl, newDl, 0, '', 600);

      // Juegos con ganancias con animacion
      const jgEl = document.getElementById('pf-juegos-elegibles');
      const prevJg = parseInt(jgEl.dataset.val || '0', 10);
      const newJg = d.juegosElegibles || 0;
      jgEl.dataset.val = newJg;
      _animateValue(jgEl, prevJg, newJg, 0, '', 600);

      ecoCobroPintar(d.metodoCobro, d.esperaCobroHasta);
      document.getElementById('pf-estado-verificacion').style.display = d.isVerificado && d.verificadoNivel >= 1 ? 'none' : 'flex';
      document.getElementById('pf-solicitud-pendiente').style.display = d.solicitudPagoPendiente ? 'flex' : 'none';
      const btnP = document.getElementById('pf-btn-solicitar-pago');
      const habilitado = !!d.puedeRetirar && !d.solicitudPagoPendiente;
      btnP.disabled = !habilitado;
      btnP.classList.toggle('enabled', habilitado);

      // ── Dashboard update ──
      if (document.documentElement.dataset.experiencia === 'business') ecoUpdateDashboard(d);
    }
  } catch(e) { console.error('pfLoadEconomia', e); }
}

function pfStartEcoPolling() {
  pfStopEcoPolling();
  pfLoadEconomia();
  _ecoPollingTimer = setInterval(pfLoadEconomia, 8000);
}

function pfStopEcoPolling() {
  if(_ecoPollingTimer) { clearInterval(_ecoPollingTimer); _ecoPollingTimer = null; }
}

/* ═══════════════════════════════════════════════════════════
   CREATOR STUDIO DASHBOARD — RENDERING ENGINE
═══════════════════════════════════════════════════════════ */
let _ecoPeriodDays  = 7;
// Estadísticas reales de /economia/mis-estadisticas (declaradas aquí: las usa la gráfica)
let _ecoStats = null, _ecoStatsT = 0, _ecoStatsDias = 0, _ecoStatsCargando = false, _ecoPsOrden = 'descargas';
let _ecoLastData    = null;
let _ecoChartTimer  = null;

function ecoSetPeriod(days, btn) {
  _ecoPeriodDays = days;
  ecoCargarStats(true);
  document.querySelectorAll('.eco-period-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  if (_ecoLastData) ecoUpdateDashboard(_ecoLastData);
}

function ecoUpdateDashboard(d) {
  _ecoLastData = d;
  // user_admin es un string plano con el nombre de usuario
  const username = LS.get('user_admin', '');

  // Mis publicaciones: las del servidor (incluye pendientes) o, mientras cargan, las del catálogo
  const allMyContent = _ecoMias();
  ecoCargarStats();

  const totalDl       = d.descargasTotales || 0;
  const saldo         = d.saldo || 0;
  const juegosEleg    = d.juegosElegibles  || 0;
  const totalContent  = allMyContent.length;

  // ── Saldo progress ring toward $10 ──
  const ringPct = Math.min(saldo / 10, 1);
  const circumference = 314.16; // 2π×50
  const ringEl  = document.getElementById('eco-ring-fill');
  const pctEl   = document.getElementById('eco-ring-pct');
  if (ringEl) ringEl.style.strokeDashoffset = circumference * (1 - ringPct);
  if (pctEl)  pctEl.textContent = Math.round(ringPct * 100) + '%';

  // ── Trend badge ──
  const trendTxt = document.getElementById('eco-trend-txt');
  if (trendTxt) trendTxt.textContent = totalDl > 0 ? `${pfFmt(totalDl)} aperturas de descarga en total` : 'Aún sin descargas';

  // ── RPM (revenue per download) ──
  const rpmEl = document.getElementById('eco-kpi-rpm');
  if (rpmEl) rpmEl.textContent = totalDl > 0 ? (saldo / totalDl / 0.02).toLocaleString('es-CO', { maximumFractionDigits: 3 }) + ' UC' : '0 UC';   // UpCoins ganados por apertura (promedio histórico)

  // ── Content subtitle ──
  const ctEl = document.getElementById('eco-kpi-content-total');
  if (ctEl) ctEl.textContent = `de ${totalContent} publicaciones`;

  // ── Followers ──
  const flEl = document.getElementById('eco-kpi-followers');
  // (antes usaba `userObj`, que no existía → ReferenceError y el panel se cortaba aquí)
  if (flEl) {
    flEl.textContent = document.getElementById('pf-stat-followers')?.textContent || '0';
    if (username) fetch(`${PF_API}/usuarios/stats-seguimiento/${encodeURIComponent(username)}`)
      .then(r => r.ok ? r.json() : null)
      .then(sd => { if (sd?.stats) flEl.textContent = pfFmt(sd.stats.seguidores || 0); })
      .catch(() => {});
  }

  // ── Period delta for KPI ──
  const dlDeltaEl = document.getElementById('eco-kpi-dl-delta');
  if (dlDeltaEl) {
    // Real (antes: total × días / 365, una estimación)
    dlDeltaEl.textContent = _ecoStats ? `${pfFmt(_ecoStats.totales.descargas)} en ${_ecoStats.dias} días` : '…';
  }

  // ── Chart badge ──
  const chartBadge = document.getElementById('eco-chart-badge');
  if (chartBadge) chartBadge.textContent = pfFmt(totalDl) + ' aperturas';

  // ── Render sub-sections ──
  ecoDrawChart(totalDl, _ecoPeriodDays);
  ecoRenderLeaderboard(allMyContent);
  ecoRenderHealth(allMyContent);
  ecoRenderCategories(allMyContent);
  ecoRenderFunnel(totalDl, juegosEleg, saldo);
  ecoRenderGoals(saldo, totalDl, totalContent, juegosEleg);
  ecoRenderContentTable(allMyContent);
  window.LVE?.periodo?.();
}

/* ── Colores del tema (Lurveta One) para dibujar en canvas ── */
function ecoTema() {
  const v = getComputedStyle(document.getElementById('economia-view') || document.documentElement);
  const g = (n, d) => (v.getPropertyValue(n) || '').trim() || d;
  const claro = document.documentElement.dataset.modo === 'claro';
  return { ok: claro ? '#08734e' : '#71edba', ok2: claro ? '#2fa476' : '#2fd37f', info: claro ? '#205994' : '#9bc8ff', txt: g('--lv-text', claro ? '#12151a' : '#eef5f3'), mut: g('--lv-muted', claro ? '#4a515d' : '#9eadaf'), bd: claro ? 'rgba(18,21,26,.08)' : 'rgba(219,249,240,.08)', fondo: claro ? '#ffffff' : '#172229', claro };
}
const ECO_CAT_COL = { Juego: '#71edba', Mod: '#f5b86b', Apps: '#9bc8ff', Video: '#ff8fb1', Software: '#c4a7ff', Ajustes: '#f4c451', Optimizacion: '#ff9b8a' };
const ECO_CAT_IC = { Juego: 'game-controller-outline', Mod: 'construct-outline', Apps: 'apps-outline', Video: 'play-circle-outline', Software: 'code-slash-outline', Ajustes: 'options-outline', Optimizacion: 'speedometer-outline' };
let _ecoChartSel = -1;

/* ── Gráfica: área suavizada + tendencia, con lectura por día al tocar ── */
function ecoDrawChart(totalDl, periodDays) {
  const canvas = document.getElementById('eco-bar-chart');
  if (!canvas) return;
  const T = ecoTema(), dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = canvas.parentElement.offsetWidth || 320, H = W < 560 ? 190 : 240;
  canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Datos REALES por día (/economia/mis-estadisticas)
  const serie = _ecoStats?.serie || [];
  const n = serie.length || 30;
  const counts = serie.length ? serie.map(x => x.d || 0) : Array(n).fill(0);
  const maxVal = Math.max(...counts, 4) * 1.15;
  const padL = 36, padR = 10, padT = 14, padB = 26, cw = W - padL - padR, ch = H - padT - padB;
  const X = i => padL + (n === 1 ? cw / 2 : i * cw / (n - 1)), Y = v => padT + ch - (v / maxVal) * ch;
  ctx.clearRect(0, 0, W, H);
  ctx.font = `500 10.5px Inter, system-ui, sans-serif`; ctx.textAlign = 'right'; ctx.fillStyle = T.mut;
  for (let i = 0; i <= 3; i++) {
    const v = maxVal * (1 - i / 3), y = padT + ch * i / 3;
    ctx.strokeStyle = T.bd; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
    ctx.fillText(v >= 1000 ? (v / 1000).toFixed(1) + 'K' : Math.round(v), padL - 8, y + 3.5);
  }
  const curva = pts => { ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], mx = (x0 + x1) / 2; ctx.bezierCurveTo(mx, y0, mx, y1, x1, y1); } };
  const pts = counts.map((v, i) => [X(i), Y(v)]);
  const grad = ctx.createLinearGradient(0, padT, 0, padT + ch);
  grad.addColorStop(0, T.claro ? 'rgba(8,115,78,.28)' : 'rgba(113,237,186,.36)'); grad.addColorStop(1, 'rgba(113,237,186,0)');
  ctx.beginPath(); curva(pts); ctx.lineTo(X(n - 1), padT + ch); ctx.lineTo(X(0), padT + ch); ctx.closePath(); ctx.fillStyle = grad; ctx.fill();
  ctx.beginPath(); curva(pts); ctx.strokeStyle = T.ok; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.stroke();
  const ma = counts.map((_, i) => { const s = counts.slice(Math.max(0, i - 2), i + 3); return s.reduce((a, b) => a + b, 0) / s.length; });
  ctx.beginPath(); curva(ma.map((v, i) => [X(i), Y(v)])); ctx.strokeStyle = T.info; ctx.globalAlpha = .75; ctx.lineWidth = 1.5; ctx.setLineDash([4, 5]); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
  // Fechas
  ctx.fillStyle = T.mut; ctx.textAlign = 'center';
  const fecha = i => { const d = serie[i]?.dia ? new Date(serie[i].dia + 'T12:00:00') : new Date(Date.now() - (n - 1 - i) * 864e5); return d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }).replace('.', ''); };
  (n > 2 ? [0, Math.floor((n - 1) / 2), n - 1] : [0, n - 1]).forEach(i => ctx.fillText(fecha(i), Math.min(W - padR - 18, Math.max(padL + 18, X(i))), H - 7));
  // Lectura del día elegido
  const sel = _ecoChartSel >= 0 && _ecoChartSel < n ? _ecoChartSel : -1;
  if (sel >= 0) {
    const x = X(sel), y = Y(counts[sel]), s = serie[sel] || {};
    ctx.strokeStyle = T.ok; ctx.globalAlpha = .35; ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + ch); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI * 2); ctx.fillStyle = T.fondo; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = T.ok; ctx.stroke();
    const l1 = fecha(sel), l2 = `${pfFmt(s.d || 0)} aperturas`, l3 = `${pfFmt(s.v || 0)} vistas · ${((s.g || 0) / 0.02).toLocaleString('es-CO', { maximumFractionDigits: 1 })} UC`;
    ctx.font = '600 11.5px Inter, system-ui, sans-serif';
    const bw = Math.max(...[l1, l2, l3].map(t => ctx.measureText(t).width)) + 22, bh = 60, bx = Math.min(W - padR - bw, Math.max(padL, x - bw / 2)), by = Math.max(2, y - bh - 14);
    ctx.fillStyle = T.claro ? 'rgba(18,21,26,.92)' : 'rgba(238,245,243,.96)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx, by, bw, bh, 10) : ctx.rect(bx, by, bw, bh); ctx.fill();
    ctx.fillStyle = T.claro ? '#fff' : '#08231a'; ctx.textAlign = 'left';
    ctx.font = '700 12px Inter, system-ui, sans-serif'; ctx.fillText(l1, bx + 11, by + 18);
    ctx.font = '500 11.5px Inter, system-ui, sans-serif'; ctx.fillText(l2, bx + 11, by + 35); ctx.fillText(l3, bx + 11, by + 51);
  }
  if (!canvas._lvc) {
    canvas._lvc = true;
    const elegir = e => { const r = canvas.getBoundingClientRect(), nn = (_ecoStats?.serie || []).length || 30; const i = Math.round((e.clientX - r.left - padL) / ((r.width - padL - padR) / Math.max(1, nn - 1))); _ecoChartSel = Math.max(0, Math.min(nn - 1, i)); ecoDrawChart(0, _ecoPeriodDays); };
    canvas.addEventListener('pointermove', elegir); canvas.addEventListener('pointerdown', elegir);
    canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { _ecoChartSel = -1; ecoDrawChart(0, _ecoPeriodDays); } });
  }
  // Indicador grande del periodo
  const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
  const tot = counts.reduce((a, b) => a + b, 0);
  set('lvc-k-dl', _ecoStats ? pfFmt(tot) : '—');
  const sp = document.getElementById('lvc-spark-d');
  if (sp && serie.length) {
    const m = Math.max(...counts, 1), p = counts.map((v, i) => `${(i / Math.max(1, n - 1) * 100).toFixed(2)},${(30 - v / m * 26).toFixed(2)}`).join(' ');
    sp.innerHTML = `<polyline points="0,32 ${p} 100,32" fill="currentColor" fill-opacity=".14" stroke="none"/><polyline points="${p}" fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke"/>`;
  }
  const sub = document.getElementById('lvc-chart-sub'); if (sub && _ecoStats) sub.textContent = `Últimos ${_ecoStats.dias} días${periodDays > 90 || periodDays === 0 ? ' (se guardan hasta 90 días por día)' : ''} · toca la gráfica para ver cada día`;
}

/* ── Lo que más rinde ── */
function ecoRenderLeaderboard(items) {
  const el = document.getElementById('eco-leaderboard');
  if (!el) return;
  if (!items.length) { el.innerHTML = `<div class="lvc-empty"><ion-icon name="albums-outline" aria-hidden="true"></ion-icon><p>Cuando publiques, aquí verás tus publicaciones con más descargas.</p></div>`; return; }
  const sorted = [...items].sort((a, b) => (b.descargasEfectivas || 0) - (a.descargasEfectivas || 0)).slice(0, 5);
  const maxDl = sorted[0]?.descargasEfectivas || 1;
  el.innerHTML = `<ol class="lvc-rank">${sorted.map((item, i) => {
    const dl = item.descargasEfectivas || 0, cat = item.category || item.categoria || '';
    const img = /^https:\/\//.test(item.image || '') ? `<img src="${ugEsc(item.image)}" alt="" loading="lazy" onerror="this.remove()">` : '';
    return `<li><button type="button" onclick="ecoAbrir('${ugEsc(String(item._id || ''))}')">
      <span class="lvc-rank-n">${i + 1}</span>
      <span class="lvc-thumb" style="--c:${ECO_CAT_COL[cat] || '#9eadaf'}"><ion-icon name="${ECO_CAT_IC[cat] || 'cube-outline'}" aria-hidden="true"></ion-icon>${img}</span>
      <span class="lvc-rank-b"><b>${ugEsc(item.title || item.titulo || 'Sin título')}</b><small>${ugEsc(catLabel(cat))}</small><span class="lvc-bar"><i style="width:${Math.max(3, dl / maxDl * 100)}%;background:${ECO_CAT_COL[cat] || '#9eadaf'}"></i></span></span>
      <span class="lvc-rank-v"><b>${pfFmt(dl)}</b><small>aperturas</small></span></button></li>`;
  }).join('')}</ol>`;
}

/* ── Salud ── */
function ecoRenderHealth(items) {
  const totalReports = items.reduce((s, i) => s + (i.reportes || 0), 0);
  const totalDl = items.reduce((s, i) => s + (i.descargasEfectivas || 0), 0);
  const activeCount = items.filter(i => (i.descargasEfectivas || 0) > 0).length;
  const caidosCount = items.filter(i => (i.reportes || 0) > 0).length;
  let score = items.length === 0 ? 0 : 100;
  if (totalDl > 0) score -= Math.min(50, (totalReports / totalDl) * 600);
  score = Math.max(0, Math.round(score));
  const grade = score >= 95 ? 'A+' : score >= 85 ? 'A' : score >= 75 ? 'B+' : score >= 65 ? 'B' : score >= 50 ? 'C' : 'D';
  const T = ecoTema(), gradeColor = score >= 85 ? T.ok : score >= 60 ? '#e8b23a' : '#ff7b8a';
  const arcLen = 163.4, gaugeEl = document.getElementById('eco-gauge-arc');
  if (gaugeEl) { gaugeEl.style.strokeDasharray = arcLen; gaugeEl.style.strokeDashoffset = arcLen - (score / 100) * arcLen; gaugeEl.style.stroke = gradeColor; }
  const vEl = document.getElementById('eco-health-val'), gEl = document.getElementById('eco-health-grade');
  if (vEl) vEl.textContent = items.length ? score : '—';
  if (gEl) { gEl.textContent = items.length ? `Nota ${grade}` : 'Sin publicaciones'; gEl.style.color = gradeColor; }
  const rEl = document.getElementById('eco-h-reports'), aEl = document.getElementById('eco-h-active'), cEl = document.getElementById('eco-h-caidos');
  if (rEl) { rEl.textContent = totalReports; rEl.className = `eco-hv eco-hv--${totalReports === 0 ? 'good' : totalReports < 3 ? 'warn' : 'bad'}`; }
  if (aEl) { aEl.textContent = `${activeCount}/${items.length}`; aEl.className = 'eco-hv eco-hv--good'; }
  if (cEl) { cEl.textContent = caidosCount; cEl.className = `eco-hv eco-hv--${caidosCount === 0 ? 'good' : 'bad'}`; }
}

/* ── Catálogo por categoría: barra apilada + leyenda ── */
function ecoRenderCategories(items) {
  const el = document.getElementById('eco-cat-list');
  if (!el) return;
  if (!items.length) { el.innerHTML = `<div class="lvc-empty sm"><p>Aún no tienes publicaciones.</p></div>`; return; }
  const cats = {};
  items.forEach(i => { const c = i.category || i.categoria || 'Otro'; cats[c] = (cats[c] || 0) + 1; });
  const total = items.length, sorted = Object.entries(cats).sort((a, b) => b[1] - a[1]);
  el.innerHTML = `<div class="lvc-stackbar" role="img" aria-label="Publicaciones por categoría">${sorted.map(([c, n]) => `<i style="flex:${n};background:${ECO_CAT_COL[c] || '#9eadaf'}"></i>`).join('')}</div>
    <ul class="lvc-catlist">${sorted.map(([c, n]) => `<li><span class="lvc-dot" style="background:${ECO_CAT_COL[c] || '#9eadaf'}"></span><span>${ugEsc(catLabel(c))}</span><b>${n}</b><small>${Math.round(n / total * 100)}%</small></li>`).join('')}</ul>`;
}

/* ── Conversion Funnel ── */
function ecoRenderFunnel(totalDl, elegibles, saldo) {
  // Vistas, descargas y apoyos reales del periodo (antes: vistas = descargas × 4,2 inventado)
  const t = _ecoStats?.totales || { vistas: 0, descargas: 0, apoyos: 0 };
  const estViews = t.vistas, estInteract = t.descargas;
  totalDl = t.apoyos;
  const maxV = Math.max(estViews, estInteract, 1);

  const set = (id, val) => { const e = document.getElementById(id); if (e) e.textContent = val; };
  const setW = (id, pct) => { const e = document.getElementById(id); if (e) e.style.width = pct + '%'; };

  set('eco-rv-views',    pfFmt(estViews));
  set('eco-rv-interact', pfFmt(estInteract));
  set('eco-rv-dl',       pfFmt(totalDl));
  set('eco-rv-earn',     pfFmt(elegibles));

  setW('eco-rb-views',    (estViews / maxV) * 100);
  setW('eco-rb-interact', (estInteract / maxV) * 100);
  setW('eco-rb-dl',       (totalDl / maxV) * 100);
  setW('eco-rb-earn',     (elegibles / Math.max(_ecoMias().length, 1)) * 100);

  const cvrEl = document.getElementById('eco-cvr');
  if (cvrEl) cvrEl.textContent = estViews > 0 ? ((estInteract / estViews) * 100).toFixed(1) + '%' : '—%';
  const nota = document.getElementById('eco-funnel-nota');
  if (nota) nota.textContent = _ecoStats ? `Datos reales de los últimos ${_ecoStats.dias} días` : 'Cargando datos…';
}

/* ── Hitos ── */
function ecoRenderGoals(saldo, totalDl, totalContent, elegibles) {
  const el = document.getElementById('eco-goals');
  if (!el) return;
  const uc = v => Math.floor(v / 0.02).toLocaleString('es-CO');
  const goals = [
    { ic: 'sparkles-outline', label: 'Primer UpCoin ganado', target: 0.02, curr: saldo, fmt: v => uc(v) + ' UC' },
    { ic: 'eye-outline', label: '50 aperturas de descarga', target: 50, curr: totalDl, fmt: v => pfFmt(v) },
    { ic: 'albums-outline', label: '5 publicaciones', target: 5, curr: totalContent, fmt: v => v },
    { ic: 'trending-up-outline', label: '100 aperturas de descarga', target: 100, curr: totalDl, fmt: v => pfFmt(v) },
    { ic: 'cash-outline', label: 'Retiro disponible (500 UC)', target: 10, curr: saldo, fmt: v => uc(v) + ' UC' },
    { ic: 'layers-outline', label: '10 publicaciones', target: 10, curr: totalContent, fmt: v => v },
    { ic: 'star-outline', label: '500 aperturas de descarga', target: 500, curr: totalDl, fmt: v => pfFmt(v) },
    { ic: 'flame-outline', label: '1.000 aperturas de descarga', target: 1000, curr: totalDl, fmt: v => pfFmt(v) },
    { ic: 'ribbon-outline', label: '10 contenidos monetizados', target: 10, curr: elegibles, fmt: v => v },
    { ic: 'diamond-outline', label: '5.000 aperturas de descarga', target: 5000, curr: totalDl, fmt: v => pfFmt(v) },
  ].map(g => ({ ...g, pct: Math.min(100, g.curr / g.target * 100) }));
  const hechos = goals.filter(g => g.pct >= 100), pend = goals.filter(g => g.pct < 100);
  const n = document.getElementById('lvc-goals-n'); if (n) n.textContent = `${hechos.length} de ${goals.length} logrados`;
  const fila = (g, prox) => `<li class="${g.pct >= 100 ? 'done' : prox ? 'next' : ''}">
    <span class="lvc-goal-ic" style="--p:${g.pct}"><ion-icon name="${g.pct >= 100 ? 'checkmark' : g.ic}" aria-hidden="true"></ion-icon></span>
    <span class="lvc-goal-b"><b>${g.label}</b><small>${g.pct >= 100 ? 'Logrado' : `${g.fmt(g.curr)} de ${g.fmt(g.target)}`}</small></span>
    ${g.pct < 100 ? `<span class="lvc-goal-p">${Math.floor(g.pct)}%</span>` : ''}</li>`;
  el.innerHTML = `<ul class="lvc-goal-list">${pend.slice(0, 3).map((g, i) => fila(g, i === 0)).join('')}${hechos.slice(-2).reverse().map(g => fila(g)).join('')}</ul>`;
}

/* ── All Content Table ── */
function ecoRenderContentTable(items) {
  const el       = document.getElementById('eco-content-table');
  const countEl  = document.getElementById('eco-table-count');
  if (!el) return;
  if (countEl) countEl.textContent = items.length + ' items';

  if (!items.length) {
    el.innerHTML = `<div class="eco-empty-mini"><ion-icon name="albums-outline"></ion-icon><p>Aún no tienes publicaciones</p></div>`;
    return;
  }

  const sorted = [...items].sort((a, b) => (b.descargasEfectivas || 0) - (a.descargasEfectivas || 0));
  const maxDl  = sorted[0]?.descargasEfectivas || 1;
  const colors = { Juego:'var(--g)', Mod:'#ff9800', Apps:'var(--cy)', Video:'#ff4c8b', Software:'#a78bfa', Ajustes:'#ffd700', Optimizacion:'#ff6b6b' };
  const catShort = c => ({ Juego:'JUG', Mod:'MOD', Apps:'APP', Video:'VID', Software:'SW', Ajustes:'HER', Optimizacion:'OPT' }[c] || ugEsc(String(catLabel(c)).slice(0, 3).toUpperCase()));

  el.innerHTML = `
    <div class="eco-table-header">
      <span>CONTENIDO</span><span style="text-align:center">CAT.</span><span style="text-align:center">DL</span><span style="text-align:center">REP.</span>
    </div>
    <div class="eco-table-body">
      ${sorted.map(item => {
        const dl  = item.descargasEfectivas || 0;
        const rep = item.reportes || 0;
        const col = colors[item.categoria] || '#888';
        return `<div class="eco-table-row">
          <div class="eco-table-title-col">
            <div class="eco-table-title">${ugEsc(item.title || item.titulo || '—')}</div>
            <div class="eco-table-bar-wrap"><div class="eco-table-bar" style="width:${(dl/maxDl)*100}%;background:${col}"></div></div>
          </div>
          <div class="eco-table-cat" style="color:${col}">${catShort(item.category || item.categoria)}</div>
          <div class="eco-table-dl">${pfFmt(dl)}</div>
          <div class="eco-table-reps ${rep > 0 ? 'eco-reps-warn' : ''}">${rep}</div>
        </div>`;
      }).join('')}
    </div>`;
}

/* ── Re-draw chart on resize ── */
window.addEventListener('resize', () => {
  clearTimeout(_ecoChartTimer);
  _ecoChartTimer = setTimeout(() => {
    if (_ecoLastData) ecoDrawChart(_ecoLastData.descargasTotales || 0, _ecoPeriodDays);
  }, 200);
});
function pfFmt(n) {
  if(!n) return '0';
  if(n>=1e6) return (n/1e6).toFixed(1)+'M';
  if(n>=1e3) return (n/1e3).toFixed(1)+'K';
  return n.toString();
}
// ── MÉTODO DE COBRO (PayPal, Mercado Pago) ──
let _ecoCobroCfg = null;
function ecoCobroPintar(m, espera) {
  const box = document.getElementById('eco-cobro'); if (!box || box.dataset.editando) return;
  const marca = { paypal: ['PayPal', 'P', 'pp'], mercadopago: ['Mercado Pago', 'MP', 'mp'] }[m?.tipo] || ['Cuenta', '', 'ot'];
  box.innerHTML = m
    ? `<div class="eco-cobro-act"><span class="eco-cobro-ic ${marca[2]}" aria-hidden="true">${marca[1]}</span><div><b>${escH(marca[0])}</b><small>${escH(String(m.resumen || '').replace(/^(PayPal|Mercado Pago)\s*·\s*/i, ''))}</small>${espera ? `<small class="espera"><ion-icon name="lock-closed-outline" aria-hidden="true"></ion-icon>Por seguridad podrás retirar desde el ${new Date(espera).toLocaleString('es-CO')}</small>` : '<small class="ok"><ion-icon name="checkmark-circle" aria-hidden="true"></ion-icon>Aquí te enviamos tus retiros</small>'}</div><button type="button" class="eco-cobro-btn" onclick="ecoCobroEditar()">Cambiar</button></div>`
    : `<div class="eco-cobro-vacio"><span class="eco-cobro-ic ot" aria-hidden="true"><ion-icon name="wallet-outline"></ion-icon></span><p>Aún no has dicho dónde quieres recibir tu dinero.</p><button type="button" class="eco-cobro-btn p" onclick="ecoCobroEditar()">Configurar método de cobro</button></div>`;
}
async function ecoCobroEditar() {
  const box = document.getElementById('eco-cobro'); if (!box) return;
  try { if (!_ecoCobroCfg) _ecoCobroCfg = await (await fetch(`${PF_API}/economia/metodo-cobro`, { headers: { Authorization: `Bearer ${LS.get('token')}` } })).json(); }
  catch (_) { toast('❌ Error de conexión'); return; }
  const c = _ecoCobroCfg; box.dataset.editando = '1';
  const opt = (arr, sel) => arr.map(x => `<option ${x === sel ? 'selected' : ''}>${escH(x)}</option>`).join('');
  const campos = {
    paypal: `<input name="email" type="email" placeholder="Email de tu cuenta PayPal" autocomplete="email">`,
    mercadopago: `<input name="cuenta" placeholder="Email o celular de tu cuenta Mercado Pago"><input name="titular" placeholder="Nombre del titular">`,
  };
  box.innerHTML = `<div class="eco-cobro-form">
    <div class="eco-cobro-tipos">${c.tipos.map((t, i) => `<button type="button" data-t="${t.id}" class="${i === 0 ? 'on' : ''}">${escH(t.nombre)}</button>`).join('')}</div>
    <div class="eco-cobro-campos"></div>
    <input name="password" type="password" placeholder="Tu contraseña de Lurveta (para confirmar)" autocomplete="current-password">
    <p class="eco-cobro-nota">Tus datos se guardan cifrados y solo se usan para enviarte tus retiros. Si cambias un método ya configurado, por seguridad los retiros quedan en espera ${c.esperaHoras} h y te avisamos por email.
      <b>No se puede pagar a un número de tarjeta</b>: si tienes tarjeta débito, usa PayPal o Mercado Pago.</p>
    <div class="eco-cobro-acc"><button type="button" class="eco-cobro-btn" data-a="cancelar">Cancelar</button><button type="button" class="eco-cobro-btn p" data-a="guardar">Guardar</button></div></div>`;
  let tipo = c.tipos[0].id;
  const pintarCampos = () => { box.querySelector('.eco-cobro-campos').innerHTML = campos[tipo]; };
  pintarCampos();
  box.querySelectorAll('.eco-cobro-tipos button').forEach(b => b.onclick = () => { tipo = b.dataset.t; box.querySelectorAll('.eco-cobro-tipos button').forEach(x => x.classList.toggle('on', x === b)); pintarCampos(); });
  box.querySelector('[data-a="cancelar"]').onclick = () => { delete box.dataset.editando; pfLoadEconomia(); };
  box.querySelector('[data-a="guardar"]').onclick = async e => {
    const datos = {}; box.querySelectorAll('.eco-cobro-campos [name]').forEach(x => datos[x.name] = x.value);
    const password = box.querySelector('[name="password"]').value;
    if (!password) { toast('⚠️ Escribe tu contraseña para confirmar'); return; }
    e.target.disabled = true;
    try {
      const r = await fetch(`${PF_API}/economia/metodo-cobro`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${LS.get('token')}` }, body: JSON.stringify({ tipo, datos, password }) });
      const d = await r.json();
      if (d.success) { toast('✅ ' + d.mensaje); delete box.dataset.editando; ecoCobroPintar(d.metodo, d.esperaHasta); pfLoadEconomia(); }
      else { toast('❌ ' + (d.error || 'Error')); e.target.disabled = false; }
    } catch (_) { toast('❌ Error de conexión'); e.target.disabled = false; }
  };
}
async function pfSolicitarPago() {
  const ok = await customConfirm({
    icon: '💸',
    title: 'Solicitar pago',
    msg: '¿Confirmas que deseas retirar tus UpCoins ganados? Te pagamos su valor en dinero al método de cobro que configuraste, normalmente en 24-72 h hábiles.',
    okText: 'Solicitar',
    okDanger: false
  });
  if(!ok) return;
  const token = LS.get('token');
  try {
    const res = await fetch(`${PF_API}/economia/solicitar-pago`,{
      method:'POST', headers:{ Authorization:`Bearer ${token}` }
    });
    const d = await res.json();
    if(d.success) { toast('✅ '+d.mensaje); pfLoadEconomia(); }
    else toast('❌ '+(d.error||'Error'));
  } catch(e) { toast('❌ Error de conexión'); }
}

// ── TARJETAS ──────────────────────────────────────────────
let _tarjetaFormVisible = false;

function _detectarTipoTarjeta(num) {
  const n = num.replace(/\D/g,'');
  if (/^4/.test(n)) return 'visa';
  if (/^5[1-5]/.test(n) || /^2(2[2-9]|[3-6]\d|7[01]\d|720)/.test(n)) return 'mastercard';
  if (/^3[47]/.test(n)) return 'amex';
  return 'otro';
}

function _luhnCheck(num) {
  const digits = num.replace(/\D/g,'').split('').reverse().map(Number);
  const sum = digits.reduce((acc, d, i) => {
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
    return acc + d;
  }, 0);
  return sum % 10 === 0;
}

function _onCardNumInput(input) {
  const raw = input.value.replace(/\D/g,'').substring(0, 16);
  input.value = raw.replace(/(.{4})/g,'$1 ').trim();
  const tipo = _detectarTipoTarjeta(raw);
  const tipoEl = document.getElementById('pf-tarjeta-tipo-detected');
  if (tipoEl) {
    const names = { visa:'VISA', mastercard:'MC', amex:'AMEX', otro:'' };
    tipoEl.textContent = names[tipo] || '';
    tipoEl.className = `pf-tipo-badge pf-tipo-badge--${tipo}`;
  }
}

function pfMostrarFormTarjeta() {
  const form = document.getElementById('pf-form-tarjeta');
  if (!form) return;
  _tarjetaFormVisible = !_tarjetaFormVisible;
  form.style.display = _tarjetaFormVisible ? 'block' : 'none';
  const btn = document.getElementById('pf-btn-add-tarjeta');
  if (btn) btn.innerHTML = _tarjetaFormVisible
    ? '<ion-icon name="close-outline"></ion-icon> CANCELAR'
    : '<ion-icon name="add-circle-outline"></ion-icon> AGREGAR';
  if (_tarjetaFormVisible) {
    setTimeout(() => form.scrollIntoView({ behavior:'smooth', block:'nearest' }), 100);
  }
}

async function pfLoadTarjetas() {
  const token = LS.get('token');
  if (!token) return;
  const list = document.getElementById('pf-tarjetas-list');
  if (!list) return;
  try {
    const res = await fetch(`${PF_API}/economia/mis-tarjetas`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) return;
    const d = await res.json();
    if (!d.success || !d.tarjetas?.length) {
      list.innerHTML = `<div class="pf-tarjetas-empty">
        <ion-icon name="card-outline"></ion-icon>
        <p>No tienes tarjetas registradas</p>
      </div>`;
      return;
    }
    const logos = { visa:'VISA', mastercard:'MC', amex:'AMEX', otro:'···' };
    const propLabel = { cobros:'↓ Cobros', pagos:'↑ Pagos', ambos:'↕ Ambos' };
    list.innerHTML = d.tarjetas.map(t => `
      <div class="pf-tarjeta-card${t.esPrincipal ? ' principal' : ''}" data-id="${t._id}">
        <div class="pf-tarjeta-left">
          <div class="pf-tarjeta-logo pf-tarjeta-logo--${ugEsc(t.tipo)}">${logos[t.tipo]||'···'}</div>
          <div class="pf-tarjeta-info">
            <div class="pf-tarjeta-num">•••• •••• •••• ${ugEsc(t.ultimos4)}</div>
            <div class="pf-tarjeta-titular">${ugEsc(t.titular)}</div>
            <div class="pf-tarjeta-meta">
              <span class="pf-tarjeta-exp">Exp: ${ugEsc(t.mesExp)}/${ugEsc(t.anioExp)}</span>
              <span class="pf-tarjeta-prop pf-tarjeta-prop--${ugEsc(t.proposito)}">${propLabel[t.proposito]||'↕ Ambos'}</span>
            </div>
            ${t.alias ? `<div class="pf-tarjeta-alias">${ugEsc(t.alias)}</div>` : ''}
          </div>
        </div>
        <div class="pf-tarjeta-actions">
          ${!t.esPrincipal
            ? `<button class="pf-tarjeta-btn principal-btn" onclick="pfSetTarjetaPrincipal('${t._id}')" title="Principal"><ion-icon name="star-outline"></ion-icon></button>`
            : `<span class="pf-tarjeta-principal-badge" title="Tarjeta principal"><ion-icon name="star"></ion-icon></span>`
          }
          <button class="pf-tarjeta-btn del-btn" onclick="pfEliminarTarjeta('${t._id}')" title="Eliminar"><ion-icon name="trash-outline"></ion-icon></button>
        </div>
      </div>`).join('');
  } catch(e) {
    list.innerHTML = `<div class="pf-tarjetas-empty" style="color:#ff4343"><p>Error al cargar tarjetas</p></div>`;
  }
}

async function pfGuardarTarjeta() {
  const numEl   = document.getElementById('pf-input-card-num');
  const titEl   = document.getElementById('pf-input-card-tit');
  const mesEl   = document.getElementById('pf-input-card-mes');
  const anioEl  = document.getElementById('pf-input-card-anio');
  const propEl  = document.getElementById('pf-input-card-prop');
  const aliasEl = document.getElementById('pf-input-card-alias');
  if (!numEl) return;

  const rawNum  = numEl.value.replace(/\D/g,'');
  const titular = titEl.value.trim();
  const mes     = mesEl.value.trim();
  const anio    = anioEl.value.trim();
  const prop    = propEl.value;
  const alias   = aliasEl.value.trim();

  if (rawNum.length < 13 || rawNum.length > 19) { toast('⚠️ Número de tarjeta inválido'); return; }
  if (!_luhnCheck(rawNum)) { toast('⚠️ Número de tarjeta incorrecto'); return; }
  if (!titular) { toast('⚠️ Ingresa el nombre del titular'); return; }
  const mesN = parseInt(mes, 10);
  if (!mes || mesN < 1 || mesN > 12) { toast('⚠️ Mes inválido (01-12)'); return; }
  const anioN = parseInt(anio, 10);
  const now = new Date();
  const nowYear = now.getFullYear() % 100;
  const nowMonth = now.getMonth() + 1;
  if (!anio || anioN < nowYear || (anioN === nowYear && mesN < nowMonth)) { toast('⚠️ Tarjeta vencida'); return; }

  const ultimos4 = rawNum.slice(-4);
  const tipo = _detectarTipoTarjeta(rawNum);
  const token = LS.get('token');

  const btn = document.getElementById('pf-btn-guardar-tarjeta');
  if (btn) { btn.disabled = true; btn.textContent = 'Guardando…'; }

  try {
    const res = await fetch(`${PF_API}/economia/agregar-tarjeta`, {
      method: 'POST',
      headers: { 'Content-Type':'application/json', Authorization:`Bearer ${token}` },
      body: JSON.stringify({ ultimos4, titular, mesExp: mes.padStart(2,'0'), anioExp: anio, tipo, proposito: prop, alias })
    });
    const d = await res.json();
    if (d.success) {
      toast('✅ Tarjeta registrada');
      numEl.value=''; titEl.value=''; mesEl.value=''; anioEl.value=''; aliasEl.value=''; propEl.value='ambos';
      const tipoEl = document.getElementById('pf-tarjeta-tipo-detected');
      if (tipoEl) { tipoEl.textContent=''; tipoEl.className='pf-tipo-badge'; }
      if (_tarjetaFormVisible) pfMostrarFormTarjeta();
      await pfLoadTarjetas();
    } else {
      toast('❌ '+(d.error||'Error al guardar'));
    }
  } catch(e) {
    toast('❌ Error de conexión');
  } finally {
    if (btn) { btn.disabled=false; btn.innerHTML='<ion-icon name="save-outline"></ion-icon> GUARDAR TARJETA'; }
  }
}

async function pfEliminarTarjeta(tarjetaId) {
  const ok = await customConfirm({
    icon: '🗑️',
    title: 'Eliminar tarjeta',
    msg: '¿Confirmas que deseas eliminar esta tarjeta?',
    okText: 'Eliminar',
    okDanger: true
  });
  if (!ok) return;
  const token = LS.get('token');
  try {
    const res = await fetch(`${PF_API}/economia/eliminar-tarjeta/${tarjetaId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    });
    const d = await res.json();
    if (d.success) { toast('✅ Tarjeta eliminada'); pfLoadTarjetas(); }
    else toast('❌ '+(d.error||'Error'));
  } catch(e) { toast('❌ Error de conexión'); }
}

async function pfSetTarjetaPrincipal(tarjetaId) {
  const token = LS.get('token');
  try {
    const res = await fetch(`${PF_API}/economia/tarjeta-principal/${tarjetaId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` }
    });
    const d = await res.json();
    if (d.success) { toast('⭐ Tarjeta principal actualizada'); pfLoadTarjetas(); }
    else toast('❌ '+(d.error||'Error'));
  } catch(e) { toast('❌ Error de conexión'); }
}

// ── Settings Modal ──
// Editar perfil: 3 grupos (Perfil · Estilo · Cuenta) con vista previa en vivo.
// pfOpenSettings('avatar'|'portada'|'bio'|'links'|'nombre'|'email'|'pass'|'repair'|'estilo') sigue funcionando.
const PFX_GRUPO = { avatar: 'perfil', portada: 'perfil', bio: 'perfil', links: 'perfil', estilo: 'estilo', nombre: 'cuenta', email: 'cuenta', pass: 'cuenta', repair: 'cuenta' };
function pfOpenSettings(tab) {
  document.getElementById('pf-settingsModal').classList.add('show');
  document.body.style.overflow='hidden';
  pfSwitchSettings(typeof tab === 'string' ? tab : 'avatar');
  pfxVista();
}
function pfCloseSettings() {
  document.getElementById('pf-settingsModal').classList.remove('show');
  document.body.style.overflow='';
}
function pfxGrupo(g) {
  document.querySelectorAll('#pf-settingsModal .pfx-tabs [data-g]').forEach(b => { const on = b.dataset.g === g; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  document.querySelectorAll('#pf-settingsModal .pfx-grupo').forEach(x => x.classList.toggle('on', x.dataset.g === g));
  if (g === 'estilo') window.UGX?.tienda?.(pfxGrupo.tipo || 'pack', document.getElementById('pfx-estilo'));   // abre en Packs (si no hay, en Marcos)
}
function pfSwitchSettings(type, el) {
  const g = PFX_GRUPO[type] || 'perfil';
  pfxGrupo(g);
  const card = document.getElementById(`pf-settings-${type}`);
  if (card?.classList.contains('pfx-plegable')) card.classList.add('abierto');
  if (card && type !== 'avatar') setTimeout(() => card.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  else document.querySelector('#pf-settingsModal .pf-modal-sheet')?.scrollTo({ top: 0 });
}
function pfxPlegar(b) { b.closest('.pfx-plegable')?.classList.toggle('abierto'); }
document.querySelectorAll('#pf-settingsModal .pfx-tabs [data-g]').forEach(b => b.addEventListener('click', () => pfxGrupo(b.dataset.g)));
/** Vista previa: foto, portada o fondo, color del nombre e insignias, tal como te ven los demás. */
async function pfxVista() {
  const yo = LS.get('user_admin', ''); if (!yo) return;
  const av = document.getElementById('pfx-vista-av'), nom = document.getElementById('pfx-vista-nombre'), fondo = document.getElementById('pfx-vista-fondo');
  if (!av) return;
  const img = document.getElementById('pf-avatar-img'), foto = img && img.style.display !== 'none' ? img.getAttribute('src') : '';
  nom.textContent = '@' + yo;
  document.getElementById('pfx-vista-bio').textContent = (document.getElementById('pf-bio')?.textContent || '').replace(/^Sin biografía$/, '').slice(0, 90);
  const banner = document.getElementById('pf-cover')?.style.backgroundImage || '';
  const mio = await window.UGX?.cargarMio?.().catch(() => null), est = mio?.estilo || {};
  window.UGX?.pintarAvatar?.(av, { avatar: foto, estilo: est }, (yo[0] || '?').toUpperCase());
  window.UGX?.aplicarEstilo?.(est, { nombre: nom, fondo });
  fondo.style.backgroundImage = !est.fondo && /url\(/.test(banner) ? banner : '';
  document.getElementById('pfx-vista-ins').innerHTML = window.UGX?.insigniasHTML?.(est.insignias) || '';
}
window.pfxVista = pfxVista;
function pfUpdateAvatarPreview() {
  const url = document.getElementById('pf-input-avatar-url').value;
  const prev = document.getElementById('pf-preview-avatar');
  if(PF_BANNER_RE.test(url.trim())) { prev.innerHTML=''; const pi=document.createElement('img'); pi.alt='Avatar'; pi.onerror=()=>{ if(prev.firstChild===pi) prev.innerHTML='<ion-icon name="person"></ion-icon>'; }; pi.src=url.trim(); prev.appendChild(pi); }
  else prev.innerHTML='<ion-icon name="person"></ion-icon>';
}
async function pfSaveAvatar() {
  const url = document.getElementById('pf-input-avatar-url').value.trim();
  if(!PF_BANNER_RE.test(url)) { toast('⚠️ Ingresa una URL HTTPS de avatar válida'); return; }
  try {
    const _avatarToken = LS.get('token');
    const res = await fetch(`${PF_API}/usuarios/update-avatar`,{
      method:'PUT',
      headers:{'Content-Type':'application/json','Authorization':`Bearer ${_avatarToken}`},
      body: JSON.stringify({ nuevaFoto:url })
    });
    const d = await res.json().catch(() => ({}));
    if(res.ok && d.success) {
      toast('✅ Avatar actualizado');
      pfInvalidarPerfil();
      pfMostrarAvatar(d.avatar || url);
      pfCloseSettings();
    } else { toast('❌ ' + (d.error || 'Error al actualizar avatar')); }
  } catch(e) { toast('❌ Error de conexión'); }
}

