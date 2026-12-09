/* Interactive SVG canvas: mount, pan/zoom, semantic drilldown, minimap, and SVG keyboard a11y. */

Atlas.getPick = (target) => {
  const world = Atlas.world;
  if (!world) return null;
  const g = target?.closest?.(Atlas.SELECTOR);
  if (!g || !world.contains(g)) return null;
  const type = Atlas.ATTRS.find((a) => g.hasAttribute('data-' + a));
  return type ? { type, key: g.dataset[type] } : null;
};

Atlas.transform = () => {
  const st = Atlas.state;
  const world = Atlas.world;
  const canvas = Atlas.canvas;
  if (!world || !canvas) return;
  world.style.transform = `translate(${st.pos.x}px,${st.pos.y}px) scale(${st.pos.z})`;
  const zv = Atlas.$('zoom-value');
  if (zv) {
    const pct = Math.round((st.pos.z / Math.max(0.01, st.fitScale)) * 100);
    zv.textContent = pct + '%';
  }
  const minimap = Atlas.$('minimap');
  if (st.mini && minimap) {
    const r = minimap.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      const s = Math.min(r.width / st.size.w, r.height / st.size.h);
      const ox = (r.width - st.size.w * s) / 2;
      const oy = (r.height - st.size.h * s) / 2;
      const l = Math.max(0, Math.min(st.size.w, -st.pos.x / st.pos.z));
      const t = Math.max(0, Math.min(st.size.h, -st.pos.y / st.pos.z));
      const rr = Math.max(l, Math.min(st.size.w, (canvas.clientWidth - st.pos.x) / st.pos.z));
      const bb = Math.max(t, Math.min(st.size.h, (canvas.clientHeight - st.pos.y) / st.pos.z));
      Object.assign(st.mini.style, {
        left: ox + l * s + 'px',
        top: oy + t * s + 'px',
        width: (rr - l) * s + 'px',
        height: (bb - t) * s + 'px',
      });
    }
  }
};

Atlas.computeFitScale = (w, h) => {
  const sz = Atlas.state.size;
  return Math.min(
    Math.max(80, w - 36) / Math.max(1, sz.w),
    Math.max(80, h - 92) / Math.max(1, sz.h),
    1.65
  );
};

Atlas.fit = () => {
  const canvas = Atlas.canvas;
  const st = Atlas.state;
  if (!canvas) return;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (!w || !h) return;
  st.lastCanvasSize = { w, h };
  st.fitScale = Atlas.computeFitScale(w, h);
  st.pos.z = st.fitScale;
  st.pos.x = (w - st.size.w * st.pos.z) / 2;
  st.pos.y = (h - st.size.h * st.pos.z) / 2;
  Atlas.transform();
};

Atlas.zoom = (factor, cx, cy) => {
  const canvas = Atlas.canvas;
  const st = Atlas.state;
  if (!canvas) return;
  const x = cx ?? canvas.clientWidth / 2;
  const y = cy ?? canvas.clientHeight / 2;
  const z = Math.min(st.fitScale * 10, Math.max(st.fitScale * 0.28, st.pos.z * factor));
  const r = z / st.pos.z;
  st.pos.x = x - (x - st.pos.x) * r;
  st.pos.y = y - (y - st.pos.y) * r;
  st.pos.z = z;
  Atlas.transform();
};

Atlas.resizeViewport = () => {
  const canvas = Atlas.canvas;
  const st = Atlas.state;
  if (!canvas) return;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (!w || !h) return;
  if (!st.lastCanvasSize) {
    Atlas.fit();
    return;
  }
  if (w === st.lastCanvasSize.w && h === st.lastCanvasSize.h) return;
  st.pos.x += (w - st.lastCanvasSize.w) / 2;
  st.pos.y += (h - st.lastCanvasSize.h) / 2;
  st.lastCanvasSize = { w, h };
  st.fitScale = Atlas.computeFitScale(w, h);
  Atlas.transform();
};

Atlas.renderDiagram = () => {
  const st = Atlas.state;
  const v = st.view;
  const world = Atlas.world;
  if (!v || !world) return;

  world.innerHTML = v.svg || '';
  const svg = world.querySelector('svg');
  if (!svg) return;

  const vb = svg.viewBox?.baseVal;
  const width = vb && vb.width ? vb.width : Number(svg.getAttribute('width')) || 800;
  const height = vb && vb.height ? vb.height : Number(svg.getAttribute('height')) || 500;
  st.size = { w: width, h: height };
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));

  for (const g of svg.querySelectorAll(Atlas.SELECTOR)) {
    if (!g.hasAttribute('tabindex')) g.setAttribute('tabindex', '0');
    if (!g.hasAttribute('role')) g.setAttribute('role', 'button');
    const type = Atlas.ATTRS.find((a) => g.hasAttribute('data-' + a));
    const key = g.dataset[type];
    if (!g.hasAttribute('aria-label')) {
      g.setAttribute('aria-label', Atlas.selectionLabel({ type, key }, v) || key);
    }
  }

  const minimap = Atlas.$('minimap');
  if (minimap) {
    const copy = svg.cloneNode(true);
    copy.removeAttribute('width');
    copy.removeAttribute('height');
    copy.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
    copy.querySelectorAll('.hit').forEach((n) => n.remove());
    copy.querySelectorAll('[tabindex]').forEach((n) => n.removeAttribute('tabindex'));
    copy.querySelectorAll('[role]').forEach((n) => n.removeAttribute('role'));
    copy.querySelectorAll('[aria-label]').forEach((n) => n.removeAttribute('aria-label'));
    minimap.innerHTML = '';
    minimap.append(copy);
    const win = document.createElement('div');
    win.className = 'window';
    minimap.append(win);
    st.mini = win;
  }

  const legend = Atlas.$('legend');
  if (legend) {
    legend.textContent =
      v.typ === 'graph'
        ? '실선: 호출·데이터·저장 / 점선: 관측·논리 경계 / 항목·선 클릭: 해설'
        : v.typ === 'sequence'
          ? '번호 순서: 단계별 동작 흐름 / 참여자·화살표 클릭: 해설'
          : '영역·슬롯·경로 클릭: 공간 배치 해설';
  }

  Atlas.fit();
};

Atlas.applySelection = () => {
  const st = Atlas.state;
  const v = st.view;
  const world = Atlas.world;
  if (!v || !world) return;
  const d = st.selected;

  const activeNodes = new Set();
  if (v.typ === 'graph') {
    if (d?.type === 'node') {
      activeNodes.add(d.key);
      for (const edge of v.edges || []) {
        if (edge.source === d.key || edge.target === d.key) {
          activeNodes.add(edge.source);
          activeNodes.add(edge.target);
        }
      }
    } else if (d?.type === 'edge') {
      const edge = v.edges?.[+d.key];
      if (edge) {
        activeNodes.add(edge.source);
        activeNodes.add(edge.target);
      }
    }
  }

  const activeSlots = new Set();
  if (v.typ === 'layout') {
    if (d?.type === 'slot') {
      activeSlots.add(d.key);
      for (const rt of v.routes || []) {
        if (rt.fromSlot === d.key || rt.toSlot === d.key) {
          activeSlots.add(rt.fromSlot);
          activeSlots.add(rt.toSlot);
        }
      }
    } else if (d?.type === 'route') {
      const rt = v.routes?.[+d.key];
      if (rt) {
        activeSlots.add(rt.fromSlot);
        activeSlots.add(rt.toSlot);
      }
    }
  }

  for (const g of world.querySelectorAll(Atlas.SELECTOR)) {
    const type = Atlas.ATTRS.find((a) => g.hasAttribute('data-' + a));
    const key = g.dataset[type];
    const same = Boolean(d && d.type === type && d.key === key);
    let selectedFlag = same;
    let dim = false;

    if (v.typ === 'graph' && d) {
      if (type === 'node') dim = !activeNodes.has(key);
      else if (type === 'edge') {
        const edge = v.edges?.[+key];
        dim = d.type === 'node'
          ? !edge || (edge.source !== d.key && edge.target !== d.key)
          : !same;
      }
    } else if (v.typ === 'sequence') {
      if (d?.type === 'actor') {
        if (type === 'actor') dim = !same;
        else if (type === 'step') {
          const stepObj = v.steps?.[+key];
          dim = !stepObj || (stepObj.from !== +d.key && stepObj.to !== +d.key);
        }
      } else if (type === 'step') {
        const isCurrent = +key === st.step;
        selectedFlag = isCurrent;
        dim = !isCurrent;
      }
    } else if (v.typ === 'layout' && d) {
      if (type === 'slot') dim = !activeSlots.has(key);
      else if (type === 'route') {
        const rt = v.routes?.[+key];
        dim = d.type === 'slot'
          ? !rt || (rt.fromSlot !== d.key && rt.toSlot !== d.key)
          : !same;
      }
    }

    g.classList.toggle('selected', selectedFlag);
    g.classList.toggle('dim', dim);
  }
};

Atlas.drill = (d) => {
  const target = Atlas.drillTargetFor(d, Atlas.state.view);
  if (!target) return false;
  Atlas.state.lastTransition = Date.now();
  Atlas.go(target, { drill: true });
  return true;
};

Atlas.initCanvasEvents = () => {
  const canvas = Atlas.canvas;
  const world = Atlas.world;
  const st = Atlas.state;
  if (!canvas || !world) return;

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      const d = Atlas.getPick(e.target);
      const f = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.045 : 0.0025));
      const hasDrill = Boolean(d && Atlas.drillTargetFor(d, st.view));
      const intentKey = hasDrill ? d.type + ':' + d.key : null;

      if (e.deltaY < 0 && intentKey) {
        if (st.wheelIntent.key === intentKey) st.wheelIntent.n++;
        else st.wheelIntent = { key: intentKey, n: 1 };
      } else {
        st.wheelIntent = { key: null, n: 0 };
      }

      if (Atlas.$('semantic')?.checked && Date.now() - st.lastTransition > 700) {
        if (e.deltaY < 0 && intentKey && st.pos.z / st.fitScale > 1.65 && st.wheelIntent.n >= 2) {
          st.wheelIntent = { key: null, n: 0 };
          if (Atlas.drill(d)) return;
        }
        if (e.deltaY > 0 && st.pos.z / st.fitScale < 0.5 && Atlas.hasParent(st.view?.id)) {
          st.lastTransition = Date.now();
          Atlas.parent();
          return;
        }
      }

      Atlas.zoom(f, e.clientX - r.left, e.clientY - r.top);
    },
    { passive: false }
  );

  const pointers = new Map();
  let moved = false;
  let startPick = null;
  let lastTap = { t: 0, key: '' };

  const distance = () => {
    const p = [...pointers.values()];
    return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (e.target.closest('#zoom-controls, #minimap, #mobile-read-cta')) return;
    const r = canvas.getBoundingClientRect();
    pointers.set(e.pointerId, { x: e.clientX - r.left, y: e.clientY - r.top });
    if (pointers.size === 1) {
      moved = false;
      startPick = Atlas.getPick(e.target);
    } else {
      moved = true;
    }
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {}
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    const r = canvas.getBoundingClientRect();
    const old = pointers.get(e.pointerId);
    const p = { x: e.clientX - r.left, y: e.clientY - r.top };
    const before = pointers.size === 2 ? distance() : 0;
    pointers.set(e.pointerId, p);

    if (pointers.size === 2) {
      const pts = [...pointers.values()];
      const f = distance() / Math.max(1, before);
      const cx = (pts[0].x + pts[1].x) / 2;
      const cy = (pts[0].y + pts[1].y) / 2;
      const hit = Atlas.getPick(document.elementFromPoint(r.left + cx, r.top + cy));
      if (Atlas.$('semantic')?.checked && Date.now() - st.lastTransition > 850) {
        if (f > 1 && st.pos.z / st.fitScale > 1.9 && hit && Atlas.drill(hit)) {
          moved = true;
          return;
        }
        if (f < 1 && st.pos.z / st.fitScale < 0.48 && Atlas.hasParent(st.view?.id)) {
          st.lastTransition = Date.now();
          Atlas.parent();
          moved = true;
          return;
        }
      }
      Atlas.zoom(f, cx, cy);
      moved = true;
      return;
    }

    const dx = p.x - old.x;
    const dy = p.y - old.y;
    if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
    if (moved) {
      st.pos.x += dx;
      st.pos.y += dy;
      canvas.classList.add('dragging');
      Atlas.transform();
    }
  });

  const pointerEnd = (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size) return;
    canvas.classList.remove('dragging');
    if (!moved && e.type === 'pointerup') {
      if (startPick) {
        const d = startPick;
        const k = d.type + ':' + d.key;
        const now = Date.now();
        if (now - lastTap.t < 360 && lastTap.key === k && Atlas.drill(d)) {
          lastTap = { t: 0, key: '' };
          return;
        }
        lastTap = { t: now, key: k };
        if (d.type === 'step') Atlas.setStep(+d.key);
        else Atlas.select(d);
      } else {
        Atlas.select(null, false);
      }
    }
  };

  canvas.addEventListener('pointerup', pointerEnd);
  canvas.addEventListener('pointercancel', pointerEnd);

  world.addEventListener('keydown', (e) => {
    const d = Atlas.getPick(e.target);
    if (!d) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (e.shiftKey && Atlas.drill(d)) return;
      if (d.type === 'step') Atlas.setStep(+d.key);
      else Atlas.select(d);
    } else if (e.key === ' ') {
      e.preventDefault();
    }
  });

  world.addEventListener('keyup', (e) => {
    const d = Atlas.getPick(e.target);
    if (!d || e.key !== ' ') return;
    e.preventDefault();
    if (e.shiftKey && Atlas.drill(d)) return;
    if (d.type === 'step') Atlas.setStep(+d.key);
    else Atlas.select(d);
  });

  Atlas.$('minimap')?.addEventListener('click', (e) => {
    const minimap = Atlas.$('minimap');
    if (!minimap) return;
    const r = minimap.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const s = Math.min(r.width / st.size.w, r.height / st.size.h);
    const x = (e.clientX - r.left - (r.width - st.size.w * s) / 2) / s;
    const y = (e.clientY - r.top - (r.height - st.size.h * s) / 2) / s;
    st.pos.x = canvas.clientWidth / 2 - x * st.pos.z;
    st.pos.y = canvas.clientHeight / 2 - y * st.pos.z;
    Atlas.transform();
  });
};
