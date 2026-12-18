// ══════════════════════════════════════════════════
// HERO CAROUSEL — muestra los 10 primeros items
// ══════════════════════════════════════════════════
let heroItems = [];
let heroIdx = 0;
let heroTimer = null;
let heroTouchStartX = 0;
let heroAutoplayPaused = false;
const HERO_MS = 5000;      // cada portada se muestra 5 s (la barra de progreso de la hoja de estilos usa el mismo tiempo)
let heroUltimoGesto = 0;   // último deslizamiento: el «click» que lo sigue no abre nada

function initHeroCarousel(items, isVideoMode) {
  // El carrusel hero de gran formato se retira del catálogo. Las filas y el carrusel editorial independiente siguen activos.
  heroStop(); heroItems = [];
  const removedHero = document.getElementById('hero-carousel');
  if (removedHero) removedHero.style.display = 'none';
  if (removedHero?.dataset.enabled !== 'true') return;
  // Controlador conservado para compatibilidad con módulos existentes.
  // En modo video: top 10 más vistos. En modo normal: primeros 6
  heroItems = items.slice(0, isVideoMode ? 10 : 6);
  if(heroItems.length < 2) {
    // Ocultar carousel cuando no hay suficientes items
    const carousel = document.getElementById('hero-carousel');
    if(carousel) carousel.style.display = 'none';
    return;
  }
  
  const carousel = document.getElementById('hero-carousel');
  const track    = document.getElementById('hero-track');
  const dotsEl   = document.getElementById('hero-dots');
  
  carousel.style.display = 'block';
  // Marcar visualmente el carousel según el modo
  carousel.classList.toggle('hero-video-mode', !!isVideoMode);
  track.innerHTML = '';
  dotsEl.innerHTML = '';

  heroItems.forEach((item, i) => {
    const slide = document.createElement('div');
    slide.className = 'hero-slide' + (isVideoMode ? ' hero-slide--video' : '');
    slide.dataset.id = item._id;

    const isYT  = isYouTubeUrl(item.image);
    const isMp4 = ugEsVideoArchivo(item.image);
    let mediaSrc = item.image;
    if(isYT) mediaSrc = getYouTubeThumbnail(item.image);

    const lk = item.likesCount || 0;
    const vistas = vistasVideo(item);

    // Insignia: «Mod recomendado», «App recomendada»… (el carrusel muestra lo mejor del catálogo)
    const badgeHTML = isVideoMode
      ? `<div class="hero-badge hero-badge--video"><ion-icon name="play-circle"></ion-icon> Video destacado</div>`
      : `<div class="hero-badge">${escH(heroInsignia(item.category))}</div>`;
    const dls = item.descargasEfectivas || 0;

    // Tipo de video (Tutorial, Gameplay, etc.)
    const vidTypeHTML = isVideoMode && item.videoType
      ? `<div class="hero-vid-type">${escH(item.videoType)}</div>`
      : '';

    slide.innerHTML = `
      <img src="${escH(cldOpt(mediaSrc, CLD_DESTACADA))}"${cldSrcset(mediaSrc, UG_SS_GRANDE, '(min-width: 1100px) 1100px, 100vw')} alt="${escH(item.title)}" loading="${i===0?'eager':'lazy'}"${i===0?' fetchpriority="high"':''} decoding="async"
           onerror="this.onerror=null;this.src=window.UG_PH">
      ${isYT || isMp4 || isVideoMode ? '<div class="yt-play-badge large"><ion-icon name="play-circle"></ion-icon></div>' : ''}
      <div class="hero-top">${badgeHTML}</div>
      <div class="hero-info">
        ${vidTypeHTML}
        <div class="hero-title">${escH(item.title)}</div>
        <div class="hero-meta">
          <span class="hero-user">por @${escH(item.usuario||'Cloud')}${getBadge(item.usuario)}</span>
          ${isVideoMode && vistas ? `<span class="hero-dl"><ion-icon name="eye-outline"></ion-icon>${fmt(vistas)}</span>` : ''}
          ${!isVideoMode && dls ? `<span class="hero-dl"><ion-icon name="cloud-download-outline"></ion-icon>${fmt(dls)}</span>` : ''}
          ${lk ? `<span class="hero-dl"><ion-icon name="heart"></ion-icon>${fmt(lk)}</span>` : ''}
        </div>
        <span class="hero-cta" aria-hidden="true">${isVideoMode ? 'Ver video<ion-icon name="play"></ion-icon>' : 'Descargar gratis<ion-icon name="download-outline"></ion-icon>'}</span>
      </div>`;

    // Click: se abre la entrada que se VE (heroIdx), no la que pase bajo el dedo durante el deslizamiento
    slide.addEventListener('click', () => {
      if(Date.now() - heroUltimoGesto < 450) return;   // el toque era parte de un deslizamiento o llegó a mitad del cambio
      if(i !== heroIdx) return heroGoTo(i);   // tocar la tarjeta que asoma al lado la trae al frente
      const item = heroItems[heroIdx] || heroItems[i];
      if(isVideoMode) {
        const tileEl = document.querySelector(`.game-tile--video[data-id="${item._id}"]`);
        if(tileEl) {
          tileEl.scrollIntoView({ behavior:'smooth', block:'center' });
          setTimeout(() => expandVideoCard(tileEl, item), 400);
        } else {
          openDetail(item);
        }
      } else {
        openDetail(item);
      }
    });
    // Teclado: cada portada se enfoca y se abre con Enter o Espacio (mismo camino que el toque)
    slide.tabIndex = 0; slide.setAttribute('role', 'button'); slide.setAttribute('aria-label', `${item.title || 'Publicación'} · de @${item.usuario || 'Cloud'}`);
    slide.addEventListener('keydown', e => { if (e.target === slide && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); slide.click(); } });
    track.appendChild(slide);

    // Dot
    const dot = document.createElement('span');
    dot.className = 'hero-dot' + (i===0?' active':'');
    dot.setAttribute('role', 'button'); dot.tabIndex = 0; dot.setAttribute('aria-label', `Ir a la portada ${i + 1}`);
    dot.addEventListener('click', (e) => { e.stopPropagation(); heroGoTo(i); });
    dot.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); heroGoTo(i); } });
    dotsEl.appendChild(dot);
  });

  heroGoTo(0);
  heroStartAutoplay();

  // Flechas
  document.getElementById('hero-prev').onclick = (e) => { e.stopPropagation(); heroPrev(); };
  document.getElementById('hero-next').onclick = (e) => { e.stopPropagation(); heroNext(); };

  // Swipe táctil: se registra UNA sola vez. Antes se sumaba un par de oyentes en cada repintado de la
  // portada y un deslizamiento saltaba 2, 3 o 4 entradas (y un toque abría otra publicación).
  if(carousel.dataset.gestos) return;
  carousel.dataset.gestos = '1';
  addEventListener('resize', heroColocar, { passive:true });
  carousel.addEventListener('touchstart', e => {
    heroTouchStartX = e.touches[0].clientX;
    heroAutoplayPaused = true;
  }, {passive:true});
  carousel.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - heroTouchStartX;
    if(Math.abs(dx) > 40) { heroUltimoGesto = Date.now(); dx < 0 ? heroNext() : heroPrev(); }
    const hizoGesto = Math.abs(dx) > 40;
    setTimeout(() => { heroAutoplayPaused = false; if(!hizoGesto && document.getElementById('hero-track')) heroGoTo(heroIdx); }, 3000);   // tras un toque sin deslizar, el ciclo y la barra vuelven a empezar juntos
  }, {passive:true});
}

function heroGoTo(idx) {
  heroIdx = ((idx % heroItems.length) + heroItems.length) % heroItems.length;
  heroUltimoGesto = Date.now();   // durante la transición (.55 s) el toque no abre la entrada que va pasando
  heroColocar();
  document.querySelectorAll('.hero-dot').forEach((d,i) => {
    d.classList.remove('active');
    if(i===heroIdx) { void d.offsetWidth; d.classList.add('active'); }   // reinicia la barra de progreso aunque ya fuera la activa
  });
  document.querySelectorAll('.hero-slide').forEach((sl,i) => sl.classList.toggle('is-on', i===heroIdx));   // zoom lento de la portada activa
  if(heroTimer) heroStartAutoplay();   // la barra de progreso y el cambio automático arrancan juntos, también tras un toque
}
// Desplaza la pista hasta la tarjeta activa (mide la tarjeta: la siguiente asoma por el lado)
function heroColocar() {
  const track = document.getElementById('hero-track'), s = track?.children[heroIdx], s0 = track?.children[0];
  if (track) track.style.transform = s && s0 ? `translateX(-${s.offsetLeft - s0.offsetLeft}px)` : `translateX(-${heroIdx * 100}%)`;
}
const HERO_INSIGNIAS = { mod: 'Mod recomendado', juego: 'Juego recomendado', juegos: 'Juego recomendado', app: 'App recomendada', apps: 'App recomendada',
  software: 'Software recomendado', herramientas: 'Herramienta recomendada', optimizacion: 'Optimización recomendada', ajustes: 'Ajustes recomendados' };
function heroInsignia(cat) {
  const k = String(cat || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return HERO_INSIGNIAS[k] || (cat ? `${cat} · recomendado` : 'Recomendado');
}
function heroNext() { heroGoTo(heroIdx + 1); }
function heroPrev() { heroGoTo(heroIdx - 1); }

function heroStartAutoplay() {
  if (!heroItems.length) { heroStop(); return; }
  if(heroTimer) clearInterval(heroTimer);
  heroTimer = setInterval(() => {
    // No animar si la página no es visible
    if(!heroAutoplayPaused && !document.hidden) heroNext();
  }, HERO_MS);
}

function heroStop() {
  if(heroTimer) { clearInterval(heroTimer); heroTimer = null; }
}

// ── LAZY VIDEO LOADER ─────────────────────────────────────
// Solo carga y reproduce videos cuando entran al viewport
let _vidObserver = null;
function initLazyVideos() {
  if(!('IntersectionObserver' in window)) {
    document.querySelectorAll('video.lazy-vid[data-src]').forEach(v=>{
      if(v.dataset.loaded) return;
      v.dataset.loaded='1'; v.src=v.dataset.src; v.play().catch(()=>{});
    });
    return;
  }
  if(!_vidObserver) {
    _vidObserver = new IntersectionObserver((entries)=>{
      entries.forEach(e=>{
        const v = e.target;
        if(e.isIntersecting) {
          if(!v.dataset.loaded && v.dataset.src) {
            v.dataset.loaded='1'; v.src=v.dataset.src; v.play().catch(()=>{});
          } else if(v.dataset.loaded) { v.play().catch(()=>{}); }
        } else { if(v.dataset.loaded) v.pause(); }
      });
    },{rootMargin:'150px'});
  }
  document.querySelectorAll('video.lazy-vid[data-src]').forEach(v=>{
    if(!v.dataset.observed){ v.dataset.observed='1'; _vidObserver.observe(v); }
  });
}

// ── RENDER — todo de una vez, sin scroll infinito ────────
function render(list, reset=true) {
  const out = document.getElementById('output');
  const skel = document.getElementById('skeleton');
  if(skel) skel.remove();
  if(currentObserver){ currentObserver.disconnect(); currentObserver=null; }
  if(!reset) return;
  if (window.R2?.orden) list = window.R2.ordenar(list);   // «Ver todo» de una sección: su mismo orden
  if(typeof _vidObserver!=='undefined'&&_vidObserver){ _vidObserver.disconnect(); _vidObserver=null; }
  out.innerHTML='';
  if(list.length>0 && typeof initHeroCarousel==='function') {
    const isVideoMode = activeCategory === 'Video';
    const carouselSource = isVideoMode
      ? [...list].filter(i=>i.category==='Video').sort((a,b)=>(b.likesCount||0)-(a.likesCount||0))
      : [...list].filter(i=>i.category!=='Video').sort((a,b)=>(b.likesCount||0)-(a.likesCount||0));
    initHeroCarousel(carouselSource, isVideoMode);
  }
  if(!list.length) {
    heroStop(); const hero = document.getElementById('hero-carousel'); if (hero) hero.style.display = 'none';
    out.innerHTML=`<div class="empty-state">
      <ion-icon name="cloud-offline-outline"></ion-icon>
      <h3>Sin resultados</h3>
      <p>No hay coincidencias en la nube.</p>
      <button type="button" class="empty-action empty-action--nexus" id="empty-ask-nexus"><span>✦</span> Pregúntale a Nexa</button>
      <button type="button" class="empty-action" onclick="switchTab('profile');setTimeout(()=>window.pfOpenPublish&&pfOpenPublish(),300)">Subir ahora</button>
    </div>`;
    const qBusq = document.getElementById('buscador')?.value?.trim();
    document.getElementById('empty-ask-nexus')?.addEventListener('click', () =>
      nexusPreguntar(qBusq ? `Busco "${qBusq}" en Lurveta y no aparece. ¿Hay algo parecido o qué me recomiendas?` : '¿Qué me recomiendas descargar hoy en Lurveta?'));
    return;
  }
  const frag = document.createDocumentFragment();
  // Rediseño 02: el inicio conserva sus secciones al elegir una categoría; Explorar es el catálogo completo, sin secciones
  const sinBusqueda = !document.getElementById('buscador')?.value?.trim();
  const enPortada = sinBusqueda && (window.R2 ? !window.R2.explora && activeCategory !== 'Video' : !activeCategory);
  const conFilas = enPortada && window.UGUX?.filas ? window.UGUX.filas(frag, list) : 0;
  list.forEach((item, idx) => {
    if(idx === 0 && conFilas && window.R2?.catalogoCabecera) frag.appendChild(window.R2.catalogoCabecera(list.length, window.UGUX?.personalizado?.()));
    else if(idx === 0 && conFilas) {
      const sh = document.createElement('div');
      sh.className = 'section-header';
      sh.innerHTML = window.UGUX?.personalizado?.()
        ? `<span class="section-title">✦ Para ti</span><span class="section-count">Nexa lo ordena según tus gustos</span>`
        : `<span class="section-title">${activeCategory && typeof catLabel === 'function' ? escH(window.R2?.nombreCat?.(activeCategory) || catLabel(activeCategory)) : 'Todo el catálogo'}</span><span class="section-count">${list.length} publicaciones</span>`;
      frag.appendChild(sh);
    }
    if(idx > 0 && idx % 12 === 0) {
      const sh = document.createElement('div');
      sh.className = 'section-header';
      sh.innerHTML = `<span class="section-title">Más Contenido</span><span class="section-count">${list.length} publicaciones</span>`;
      frag.appendChild(sh);
    }
    frag.appendChild(createTile(item, false));
  });
  out.appendChild(frag);
  initLazyVideos();
}


