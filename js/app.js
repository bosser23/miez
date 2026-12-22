/* Katzen-Galerie – Frontend ohne Framework und ohne Build-Schritt.
 *
 * Datenquelle: data/gallery.json (wird von tools/build_gallery.py erzeugt).
 * Navigation:  #/                 Albenübersicht
 *              #/<album>          Fotoraster eines Albums
 *              #/<album>/<nr>     Großansicht (nr beginnt bei 0)
 * Die Hash-Adressen funktionieren auf GitHub Pages ohne Server-Konfiguration,
 * und die Zurück-Taste von Android schließt erst die Großansicht, dann das Album.
 */
(() => {
  'use strict';

  const $ = (sel) => document.querySelector(sel);

  const view = $('#view');
  const titleEl = $('#title');
  const subtitleEl = $('#subtitle');
  const backEl = $('#back');
  const footerEl = $('#footer');

  const lb = $('#lightbox');
  const stage = $('#lb-stage');
  const img = $('#lb-img');
  const captionEl = $('#lb-caption');
  const countEl = $('#lb-count');
  const saveEl = $('#lb-save');
  const hdEl = $('#lb-hd');

  /* Themes: Namen und Farben der Statusleiste [hell, dunkel] – muss zu css/style.css passen */
  const THEMES = {
    ozean:  { label: 'Ozean',  bar: ['#0b2a5b', '#071a3d'] },
    himmel: { label: 'Himmel', bar: ['#3d9cf0', '#16356b'] },
    nacht:  { label: 'Nacht',  bar: ['#050b1f', '#050b1f'] },
  };
  const params = new URLSearchParams(location.search);
  const forcedTheme = params.get('theme');

  function applyTheme(id) {
    if (!THEMES[id]) id = 'ozean';
    document.documentElement.dataset.theme = id;
    document.querySelectorAll('meta[name="theme-color"]').forEach((m, i) => { m.content = THEMES[id].bar[i] || THEMES[id].bar[0]; });
    document.querySelectorAll('#theme-switch button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.theme === id)));
  }

  // Vorschau-Leiste zum Ausprobieren: index.html?vorschau
  if (params.has('vorschau')) {
    const nav = $('#theme-switch');
    nav.hidden = false;
    nav.innerHTML = Object.entries(THEMES).map(([id, t]) => `<button type="button" data-theme="${id}">${t.label}</button>`).join('');
    nav.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      applyTheme(b.dataset.theme);
      const url = new URL(location.href);
      url.searchParams.set('theme', b.dataset.theme);
      history.replaceState(null, '', url);
    });
  }
  applyTheme(forcedTheme || document.documentElement.dataset.theme);

  const CAMERA_NAME = /^(IMG|PXL|DSC|DSCN|MVIMG|VID|PHOTO|P)[_\-\s]?\d/i;

  let data = null;
  let folder = null;       // aktuell geöffnetes Album
  let lbIndex = -1;        // -1 = Großansicht geschlossen
  let lbPushed = false;    // Großansicht wurde per Klick geöffnet (eigener History-Eintrag)
  let rendered = false;    // wurde schon eine Ansicht aufgebaut?

  /* ---------- Hilfsfunktionen ---------- */

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const showName = (p) => p.name && !CAMERA_NAME.test(p.name);
  const hashFor = (f, i) => `#/${encodeURIComponent(f.id)}${i == null ? '' : '/' + i}`;

  function parseHash() {
    const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
    const idx = parts[1] != null ? parseInt(parts[1], 10) : null;
    return { folderId: parts[0] || null, index: Number.isInteger(idx) ? idx : null };
  }

  /* ---------- Start ---------- */

  fetch('data/gallery.json', { cache: 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then((d) => {
      data = d;
      document.title = d.title || document.title;
      if (!forcedTheme && d.theme) applyTheme(d.theme);
      footerEl.textContent = d.footer || '';
      window.addEventListener('hashchange', route);
      route();
    })
    .catch(() => {
      view.innerHTML = '<p class="status">Die Galerie konnte nicht geladen werden. ' +
        'Beim lokalen Testen die Seite über <code>python -m http.server</code> öffnen, ' +
        'nicht direkt als Datei.</p>';
    });

  // Bilder blenden ein, sobald sie geladen sind
  view.addEventListener('load', (e) => {
    if (e.target.tagName === 'IMG') e.target.classList.add('loaded');
  }, true);

  function markLoaded() {
    view.querySelectorAll('img').forEach((i) => { if (i.complete && i.naturalWidth) i.classList.add('loaded'); });
  }

  /* ---------- Routing ---------- */

  function route() {
    if (!data) return;
    const { folderId, index } = parseHash();
    const f = folderId ? data.folders.find((x) => x.id === folderId) : null;

    if (folderId && !f) { location.replace('#/'); return; }

    if (!rendered || f !== folder) {
      rendered = true;
      folder = f;
      f ? renderAlbum(f) : renderHome();
      window.scrollTo(0, 0);
    }

    if (f && index !== null && index >= 0 && index < f.photos.length) showLightbox(index);
    else hideLightbox();
  }

  /* ---------- Ansichten ---------- */

  function renderHome() {
    document.body.dataset.view = 'home';
    backEl.hidden = true;
    titleEl.textContent = data.title || 'Fotos';
    subtitleEl.textContent = data.subtitle || '';

    if (!data.folders.length) {
      view.innerHTML = '<p class="status">Noch keine Fotos vorhanden.</p>';
      return;
    }

    view.innerHTML = '<div class="albums">' + data.folders.map((f) => `
      <a class="album" href="${esc(hashFor(f))}" style="--c:${esc(f.color || '')}">
        <img src="${esc(f.cover)}" alt="" decoding="async">
        <span class="meta">
          <h2>${esc(f.name)}</h2>
          <p class="count">${plural(f.photos.length, 'Foto', 'Fotos')}</p>
          ${f.description ? `<p class="desc">${esc(f.description)}</p>` : ''}
        </span>
      </a>`).join('') + '</div>';
    markLoaded();
  }

  function renderAlbum(f) {
    document.body.dataset.view = 'album';
    backEl.hidden = false;
    titleEl.textContent = f.name;
    subtitleEl.textContent = f.description || plural(f.photos.length, 'Foto', 'Fotos');

    view.innerHTML = '<div class="grid">' + f.photos.map((p, i) => `
      <button class="tile" type="button" data-i="${i}" style="--c:${esc(p.color)}"
              aria-label="${esc(showName(p) ? p.name : 'Foto ' + (i + 1))}">
        <img src="${esc(p.thumb)}" alt="" width="${p.width}" height="${p.height}" loading="lazy" decoding="async">
      </button>`).join('') + '</div>';
    markLoaded();
  }

  view.addEventListener('click', (e) => {
    const tile = e.target.closest('.tile');
    if (!tile || !folder) return;
    lbPushed = true;                              // eigener History-Eintrag für die Zurück-Taste
    location.hash = hashFor(folder, +tile.dataset.i);
  });

  /* ---------- Großansicht ---------- */

  let scale = 1, tx = 0, ty = 0;

  function applyTransform(animate) {
    img.style.transition = animate ? 'transform .2s ease' : 'none';
    img.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`;
  }
  function clampPan() {
    const mx = Math.max(0, (img.offsetWidth * scale - stage.clientWidth) / 2);
    const my = Math.max(0, (img.offsetHeight * scale - stage.clientHeight) / 2);
    tx = Math.min(mx, Math.max(-mx, tx));
    ty = Math.min(my, Math.max(-my, ty));
  }
  function resetZoom() { scale = 1; tx = ty = 0; applyTransform(false); }

  let loadToken = 0;

  function showLightbox(i, dir) {
    const p = folder.photos[i];
    lbIndex = i;
    lb.hidden = false;
    document.documentElement.classList.add('lb-open');
    resetZoom();

    countEl.textContent = `${i + 1} / ${folder.photos.length}`;
    captionEl.textContent = showName(p) ? p.name : '';
    saveEl.href = p.src;
    saveEl.setAttribute('download', p.src.split('/').pop());
    hdEl.hidden = !p.original;                    // HD-Knopf nur, wenn ein Original veröffentlicht ist
    if (p.original) {
      hdEl.href = p.original;
      hdEl.setAttribute('download', p.original.split('/').pop());
    }

    // Erst die kleine Vorschau (liegt meist schon im Cache), dann das große Bild
    const token = ++loadToken;
    img.alt = showName(p) ? p.name : '';
    img.src = p.thumb;
    img.classList.add('loading');
    if (dir) { img.removeAttribute('data-dir'); void img.offsetWidth; img.dataset.dir = dir > 0 ? 'next' : 'prev'; }
    else img.removeAttribute('data-dir');

    const big = new Image();
    big.onload = () => { if (token === loadToken) { img.src = p.src; img.classList.remove('loading'); } };
    big.src = p.src;

    // Nachbarn vorladen
    [1, -1].forEach((d) => {
      const n = folder.photos[(i + d + folder.photos.length) % folder.photos.length];
      if (n) new Image().src = n.src;
    });
  }

  function hideLightbox() {
    if (lbIndex < 0) return;
    lbIndex = -1;
    lbPushed = false;
    loadToken++;
    lb.hidden = true;
    lb.classList.remove('ui-hidden');
    img.removeAttribute('src');
    document.documentElement.classList.remove('lb-open');
  }

  function closeLightbox() {
    if (lbIndex < 0) return;
    if (lbPushed) history.back();                 // löst hashchange aus -> hideLightbox
    else { history.replaceState(null, '', hashFor(folder)); route(); }
  }

  function navigate(d) {
    if (lbIndex < 0) return;
    const n = folder.photos.length;
    const next = (lbIndex + d + n) % n;
    history.replaceState(null, '', hashFor(folder, next));   // kein neuer History-Eintrag
    showLightbox(next, d);
  }

  $('#lb-close').addEventListener('click', closeLightbox);
  $('#lb-prev').addEventListener('click', () => navigate(-1));
  $('#lb-next').addEventListener('click', () => navigate(1));

  document.addEventListener('keydown', (e) => {
    if (lbIndex < 0) return;
    if (e.key === 'Escape') closeLightbox();
    else if (e.key === 'ArrowLeft') navigate(-1);
    else if (e.key === 'ArrowRight') navigate(1);
  });

  /* ---------- Gesten: Wischen, Zoomen (zwei Finger), Doppeltippen ---------- */

  const ptrs = new Map();
  let g = null;
  let lastTap = 0;
  let tapTimer = 0;

  const pinchDist = () => {
    const [a, b] = [...ptrs.values()];
    return Math.hypot(a.x - b.x, a.y - b.y) || 1;
  };

  stage.addEventListener('pointerdown', (e) => {
    stage.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 1) {
      g = { x0: e.clientX, y0: e.clientY, tx0: tx, ty0: ty, dx: 0, dy: 0, moved: false, multi: false };
    } else if (ptrs.size === 2 && g) {
      g.multi = true; g.d0 = pinchDist(); g.s0 = scale;
    }
  });

  stage.addEventListener('pointermove', (e) => {
    if (!g || !ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (ptrs.size >= 2) {
      scale = Math.min(5, Math.max(1, g.s0 * pinchDist() / g.d0));
      clampPan(); applyTransform(false); g.moved = true;
      return;
    }

    g.dx = e.clientX - g.x0;
    g.dy = e.clientY - g.y0;
    if (Math.abs(g.dx) > 8 || Math.abs(g.dy) > 8) g.moved = true;

    if (scale > 1) {                              // gezoomt: Bild verschieben
      tx = g.tx0 + g.dx; ty = g.ty0 + g.dy;
      clampPan(); applyTransform(false);
    } else if (!g.multi && Math.abs(g.dx) > Math.abs(g.dy)) {   // nicht gezoomt: Wischen
      img.style.transition = 'none';
      img.style.transform = `translate3d(${g.dx}px, 0, 0)`;
    }
  });

  function endPointer(e, cancelled) {
    if (!ptrs.delete(e.pointerId) || !g) return;

    if (ptrs.size > 0) {                          // ein Finger bleibt liegen: neu ansetzen
      const rest = [...ptrs.values()][0];
      Object.assign(g, { x0: rest.x, y0: rest.y, tx0: tx, ty0: ty });
      return;
    }

    const { dx, dy, moved, multi } = g;
    g = null;
    if (scale < 1.05) { scale = 1; tx = ty = 0; }

    const swiped = !cancelled && !multi && scale === 1 && moved &&
                   Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.2;
    if (swiped) { applyTransform(false); navigate(dx < 0 ? 1 : -1); return; }

    applyTransform(true);
    if (!cancelled && !moved && !multi) handleTap(e);
  }

  stage.addEventListener('pointerup', (e) => endPointer(e, false));
  stage.addEventListener('pointercancel', (e) => endPointer(e, true));

  function handleTap(e) {
    const now = Date.now();
    if (now - lastTap < 300) {                    // Doppeltippen: Zoom ein/aus
      clearTimeout(tapTimer);
      lastTap = 0;
      if (scale > 1) { scale = 1; tx = ty = 0; }
      else {
        const r = stage.getBoundingClientRect();
        const ox = e.clientX - (r.left + r.width / 2);
        const oy = e.clientY - (r.top + r.height / 2);
        scale = 2.5; tx = -(scale - 1) * ox; ty = -(scale - 1) * oy;
        clampPan();
      }
      applyTransform(true);
    } else {                                      // Einzeltippen: Bedienelemente ein/aus
      lastTap = now;
      tapTimer = setTimeout(() => lb.classList.toggle('ui-hidden'), 300);
    }
  }
})();
