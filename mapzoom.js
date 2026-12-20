// Smoother quest map zoom, mainly for phones.
// - Pinch with two fingers to zoom the map only (not the whole page).
// - Ctrl + scroll or a trackpad pinch zooms on a computer.
// - Floating -, + and Fit buttons on the map; zoom keeps the spot you are looking at in place.
// - Zooming no longer redraws the map, so the Map view menu stays open.
// Works the same in every theme: only the look comes from the theme.
(() => {
  const MIN = 0.15;
  const MAX = 2;
  let firstOpen = true;

  const getZoom = () => { try { return mapZoom; } catch { return 1; } };
  const setZoom = (z) => { try { mapZoom = z; } catch {} };
  const clamp = (z) => Math.min(MAX, Math.max(MIN, z));

  function parts() {
    const v = document.getElementById('mapViewport');
    const sizer = document.getElementById('mapSizer');
    const stage = document.getElementById('mapStage');
    if (!v || !sizer || !stage) return null;
    return { v, sizer, stage, w: parseFloat(stage.style.width) || stage.offsetWidth, h: parseFloat(stage.style.height) || stage.offsetHeight };
  }

  // Lay out the stage for zoom z, without redrawing it.
  function layoutAt(p, z) {
    const vw = p.v.clientWidth;
    const width = p.w * z;
    const left = Math.max(0, (vw - width) / 2);
    p.stage.style.transform = 'scale(' + z + ')';
    p.stage.style.margin = '0';
    p.stage.style.marginLeft = left + 'px';
    p.sizer.style.width = Math.max(width + left * 2, vw) + 'px';
    p.sizer.style.minWidth = '0';
    p.sizer.style.height = p.h * z + 'px';
    const label = document.getElementById('zoomLabel');
    if (label) label.textContent = Math.round(z * 100) + '%';
    const float = p.v.parentElement && p.v.parentElement.querySelector('.map-zoom-level');
    if (float) float.textContent = Math.round(z * 100) + '%';
    return left;
  }

  // Zoom to z, keeping the map point under (fx, fy) in the viewport where it is.
  function zoomTo(z, fx, fy) {
    const p = parts();
    if (!p) return;
    const old = getZoom();
    z = clamp(z);
    const oldLeft = parseFloat(p.stage.style.marginLeft) || 0;
    if (fx == null) fx = p.v.clientWidth / 2;
    if (fy == null) fy = p.v.clientHeight / 2;
    const mapX = (p.v.scrollLeft + fx - oldLeft) / old;
    const mapY = (p.v.scrollTop + fy) / old;
    setZoom(z);
    const left = layoutAt(p, z);
    p.v.scrollLeft = mapX * z + left - fx;
    p.v.scrollTop = mapY * z - fy;
  }

  function fit() {
    const p = parts();
    if (!p) return;
    // With main quests wrapped into rows, fit the width and scroll down for the rest,
    // so the cards stay readable.
    const z = clamp(window.nexttwigMapRows ? Math.min(p.v.clientWidth / p.w, 1) : Math.min(p.v.clientWidth / p.w, p.v.clientHeight / p.h, 1));
    setZoom(z);
    layoutAt(p, z);
    p.v.scrollLeft = 0;
    p.v.scrollTop = 0;
  }

  function enhance() {
    const p = parts();
    if (!p) return;
    const v = p.v;

    // The Map view menu is gone: its zoom buttons repeat the floating ones,
    // and Fold now sits on the floating controls.
    const collapse = document.getElementById('collapseMap');
    const foldMap = collapse && collapse.onclick;
    const details = document.querySelector('.map-view-controls');
    if (details) details.remove();

    // Floating controls on the map.
    let frame = v.parentElement;
    if (!frame.classList.contains('map-frame')) {
      frame = document.createElement('div');
      frame.className = 'map-frame';
      v.before(frame);
      frame.append(v);
    }
    const float = document.createElement('div');
    float.className = 'map-zoom-float';
    float.innerHTML = '<button type="button" class="map-zoom-out" aria-label="Zoom out">−</button>'
      + '<span class="map-zoom-level" aria-hidden="true"></span>'
      + '<button type="button" class="map-zoom-in" aria-label="Zoom in">+</button>'
      + '<button type="button" class="map-zoom-fit" aria-label="Fit the whole map">Fit</button>'
      + '<button type="button" class="map-zoom-fold" aria-label="Fold the map back to the top">Fold</button>';
    frame.append(float);
    float.querySelector('.map-zoom-out').onclick = () => zoomTo(getZoom() / 1.25);
    float.querySelector('.map-zoom-in').onclick = () => zoomTo(getZoom() * 1.25);
    float.querySelector('.map-zoom-fit').onclick = fit;
    const foldBtn = float.querySelector('.map-zoom-fold');
    if (foldMap) foldBtn.onclick = foldMap; else foldBtn.remove();

    layoutAt(p, clamp(getZoom()));

    // When the page first opens, center the map on the selected card.
    if (firstOpen) {
      firstOpen = false;
      const centerSelected = () => {
        const q = parts();
        const node = q && q.v.querySelector('.map-node.selected');
        if (!node) return;
        const z = clamp(getZoom());
        const left = parseFloat(q.stage.style.marginLeft) || 0;
        q.v.scrollLeft = (node.offsetLeft + node.offsetWidth / 2) * z + left - q.v.clientWidth / 2;
      };
      setTimeout(centerSelected, 80);
      window.addEventListener('load', () => setTimeout(centerSelected, 80), { once: true });
    }

    // Two-finger pinch on the map zooms the map only.
    let pinch = null;
    let frameReq = 0;
    const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const mid = (t) => {
      const r = v.getBoundingClientRect();
      return { x: (t[0].clientX + t[1].clientX) / 2 - r.left, y: (t[0].clientY + t[1].clientY) / 2 - r.top };
    };
    v.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) {
        pinch = { d: dist(e.touches), z: getZoom() };
        e.preventDefault();
      }
    }, { passive: false });
    v.addEventListener('touchmove', (e) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const d = dist(e.touches);
      const m = mid(e.touches);
      cancelAnimationFrame(frameReq);
      frameReq = requestAnimationFrame(() => zoomTo(pinch.z * (d / pinch.d), m.x, m.y));
    }, { passive: false });
    const endPinch = (e) => { if (e.touches.length < 2) pinch = null; };
    v.addEventListener('touchend', endPinch);
    v.addEventListener('touchcancel', endPinch);
    // Safari's own page-zoom gesture events.
    for (const type of ['gesturestart', 'gesturechange']) v.addEventListener(type, (e) => e.preventDefault(), { passive: false });

    // Ctrl + scroll, or a trackpad pinch, zooms on a computer.
    v.addEventListener('wheel', (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const r = v.getBoundingClientRect();
      zoomTo(getZoom() * Math.exp(-e.deltaY / 300), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
  }

  if (typeof renderTree === 'function') {
    const drawMap = renderTree;
    // eslint-disable-next-line no-global-assign
    renderTree = function () {
      const result = drawMap.apply(this, arguments);
      try { enhance(); } catch {}
      return result;
    };
    try { enhance(); } catch {}
  }
})();
