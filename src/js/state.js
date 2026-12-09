/* Core application state, payload initialization, safe storage, and Browser History SSOT. */

const Atlas = {};

Atlas.NS = 'http://www.w3.org/2000/svg';
Atlas.ATTRS = ['node', 'edge', 'actor', 'step', 'slot', 'route'];
Atlas.SELECTOR = Atlas.ATTRS.map((a) => '[data-' + a + ']').join(',');
Atlas.initialHash = location.hash;

Atlas.$ = (id) => document.getElementById(id);

Atlas.esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));

Atlas.readStore = (k, d) => {
  try {
    const raw = localStorage.getItem('os-atlas-' + k);
    return raw === null ? d : JSON.parse(raw) ?? d;
  } catch {
    return d;
  }
};

Atlas.save = (k, v) => {
  try {
    localStorage.setItem('os-atlas-' + k, JSON.stringify(v));
  } catch {}
};

Atlas.setStatus = (msg) => {
  const el = Atlas.$('status');
  if (el) el.textContent = msg;
};

Atlas.initData = () => {
  const payloadEl = Atlas.$('atlas-payload');
  const payload = JSON.parse(payloadEl ? payloadEl.textContent : '{}');
  Atlas.C = payload.curriculum || {
    title: 'OS Atlas',
    subtitle: '',
    parts: [],
    order: [],
    nav: {},
    parentMap: {},
    layerSets: {},
  };
  const rawEls = payload.elements;
  Atlas.E = rawEls && typeof rawEls === 'object' && rawEls.version && rawEls.records
    ? rawEls.records
    : (rawEls || {});
  Atlas.views = payload.views || [];
  Atlas.V = Object.fromEntries(Atlas.views.map((v) => [v.id, v]));
  Atlas.labs = payload.labs || [];
  Atlas.labByView = Object.fromEntries(Atlas.labs.map((l) => [l.view, l]));
  Atlas.ref = payload.reference || {};

  const firstId = Atlas.C.order?.[0] || Atlas.views[0]?.id || '';
  Atlas.state = {
    view: Atlas.V[firstId] || null,
    selected: null,
    step: 0,
    trail: [],
    tab: 'overview',
    mode: 'part',
    filter: 'all',
    hist: [],
    cursor: -1,
    navIndex: 0,
    navMax: 0,
    pos: { x: 0, y: 0, z: 1 },
    size: { w: 1, h: 1 },
    fitScale: 1,
    lastCanvasSize: null,
    playing: null,
    lastTransition: 0,
    wheelIntent: { key: null, n: 0 },
    drillStack: [],
    mixedAnswers: {},
    lastModalTrigger: null,
    mini: null,
    read: new Set(Atlas.readStore('read', [])),
    marks: new Set(Atlas.readStore('marks', [])),
    completedLabs: new Set(Atlas.readStore('labs', [])),
    dark: Boolean(Atlas.readStore('dark', false)),
  };
};

Atlas.viewNodeIds = (v) =>
  (v?.nodes || []).map((n) => (typeof n === 'string' ? n : n.id));

Atlas.viewHasNode = (v, key) => Atlas.viewNodeIds(v).includes(key);

Atlas.viewParticipants = (v) =>
  (v?.participants || []).map((p) => (typeof p === 'string' ? { label: p } : p));

Atlas.viewColumns = (v) => v?.columns || v?.bands || [];

Atlas.viewSlot = (v, slotId) => {
  for (const col of Atlas.viewColumns(v)) {
    for (const slot of col.slots || []) {
      if (slot.id === slotId) return { col, slot };
    }
  }
  return null;
};

Atlas.elementName = (key) => Atlas.E[key]?.name || key;

Atlas.viewTitle = (id) => Atlas.V[id]?.title || id;

Atlas.ancestors = (id) => {
  const pmap = Atlas.C.parentMap || {};
  const chain = [];
  let cur = id;
  while (pmap[cur] && !chain.includes(pmap[cur]) && pmap[cur] !== id) {
    cur = pmap[cur];
    chain.unshift(cur);
  }
  return chain;
};

Atlas.hasParent = (id) =>
  Boolean(Atlas.state.trail.length || Atlas.C.parentMap?.[id]);

Atlas.matchingViews = (elKey) =>
  Atlas.views
    .filter((v) => {
      if (Atlas.viewHasNode(v, elKey)) return true;
      if (v.typ === 'layout') {
        return Atlas.viewColumns(v).some((col) =>
          (col.slots || []).some((s) => s.element === elKey)
        );
      }
      if (v.typ === 'sequence') {
        return Atlas.viewParticipants(v).some((p) => p.element === elKey);
      }
      return false;
    })
    .map((v) => v.id);

Atlas.findViewSlotByElement = (v, elKey) => {
  for (const col of Atlas.viewColumns(v)) {
    for (const slot of col.slots || []) {
      if (slot.element === elKey) return slot.id;
    }
  }
  return null;
};

Atlas.drillTargetFor = (pick, v = Atlas.state.view) => {
  if (!pick || !v) return null;
  let target = null;
  if (pick.type === 'node') {
    target = Atlas.E[pick.key]?.drill || Atlas.C.nav?.[pick.key] || null;
  } else if (pick.type === 'actor') {
    const p = Atlas.viewParticipants(v)[+pick.key];
    const elKey = p?.element;
    target = p?.drill || (elKey ? (Atlas.E[elKey]?.drill || Atlas.C.nav?.[elKey]) : null);
  } else if (pick.type === 'slot') {
    const slot = Atlas.viewSlot(v, pick.key)?.slot;
    const elKey = slot?.element;
    target = slot?.drill || (elKey ? (Atlas.E[elKey]?.drill || Atlas.C.nav?.[elKey]) : null);
  }
  return target && Atlas.V[target] && target !== v.id ? target : null;
};

Atlas.selectionLabel = (pick, v = Atlas.state.view) => {
  if (!pick || !v) return '';
  if (pick.type === 'node') return Atlas.elementName(pick.key);
  if (pick.type === 'edge') {
    const edge = v.edges?.[+pick.key];
    return edge?.labelKo || edge?.label || '관계 ' + (+pick.key + 1);
  }
  if (pick.type === 'step') return Atlas.state.step + 1 + '단계';
  if (pick.type === 'actor') {
    const p = Atlas.viewParticipants(v)[+pick.key];
    return p?.label || '참여자 ' + (+pick.key + 1);
  }
  if (pick.type === 'slot') {
    return Atlas.viewSlot(v, pick.key)?.slot?.label || pick.key;
  }
  if (pick.type === 'route') {
    const rt = v.routes?.[+pick.key];
    return rt?.label || '경로 ' + (+pick.key + 1);
  }
  return '';
};

Atlas.updateDocTitle = () => {
  const v = Atlas.state.view;
  if (!v) return;
  const label = Atlas.selectionLabel(Atlas.state.selected, v);
  const selSuffix = label ? ' · ' + label : '';
  const appTitle = Atlas.C.title || 'OS Atlas';
  document.title = v.title + selSuffix + ' (' + v.id + ') · ' + appTitle;
};

Atlas.buildHash = () => {
  const v = Atlas.state.view;
  if (!v) return '';
  const d = Atlas.state.selected;
  return (
    '#' +
    v.id +
    (d ? '/' + d.type + '/' + encodeURIComponent(d.key) : '') +
    (v.typ === 'sequence' && d && d.type !== 'step' ? '/' + Atlas.state.step : '')
  );
};

Atlas.historySnapshot = () => {
  const st = Atlas.state;
  return {
    atlas: true,
    id: st.view.id,
    selected: st.selected ? { ...st.selected } : null,
    step: st.step,
    trail: [...st.trail],
    tab: st.tab,
    histIndex: st.cursor,
    navIndex: st.navIndex,
  };
};

Atlas.syncHistoryButtons = () => {
  const st = Atlas.state;
  const backBtn = Atlas.$('back');
  const fwdBtn = Atlas.$('forward');
  if (backBtn) backBtn.disabled = !(st.navIndex > 0 || st.cursor > 0);
  if (fwdBtn) fwdBtn.disabled = !(st.navIndex < st.navMax || st.cursor < st.hist.length - 1);
};

Atlas.syncHash = (push = false) => {
  Atlas.updateDocTitle();
  const hash = Atlas.buildHash();
  const st = Atlas.state;
  try {
    if (push && hash !== location.hash) {
      const nextNav = st.navIndex + 1;
      history.pushState({ ...Atlas.historySnapshot(), navIndex: nextNav }, '', hash);
      st.navIndex = nextNav;
      st.navMax = nextNav;
      if (st.cursor >= 0) st.hist = st.hist.slice(0, st.cursor + 1);
    } else {
      history.replaceState(Atlas.historySnapshot(), '', hash);
    }
  } catch {}
  Atlas.syncHistoryButtons();
};

Atlas.restoreHash = (hash = location.hash) => {
  if (!hash || hash === '#') return null;
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  const parts = raw.split('/');
  let id = '';
  try {
    id = decodeURIComponent(parts[0] || '');
  } catch {
    return null;
  }
  const v = Atlas.V[id];
  if (!v) return null;

  const type = parts[1] || '';
  const rawKey = parts[2];
  const stepPart = parts[3];
  let k = '';
  try {
    k = decodeURIComponent(rawKey !== undefined ? rawKey : type);
  } catch {
    return { id, selected: null, step: 0 };
  }

  let d = null;
  if (type === 'node' && Atlas.viewHasNode(v, k)) {
    d = { type, key: k };
  } else if (type === 'edge' && /^\d+$/.test(k) && v.edges?.[+k]) {
    d = { type, key: k };
  } else if (type === 'step' && /^\d+$/.test(k) && v.steps?.[+k]) {
    d = { type, key: k };
  } else if (type === 'actor' && /^\d+$/.test(k) && v.participants?.[+k]) {
    d = { type, key: k };
  } else if (type === 'slot' && Atlas.viewSlot(v, k)) {
    d = { type, key: k };
  } else if (type === 'route' && /^\d+$/.test(k) && v.routes?.[+k]) {
    d = { type, key: k };
  } else if (rawKey === undefined && type && Atlas.viewHasNode(v, k)) {
    d = { type: 'node', key: k };
  }

  const rawStep = d?.type === 'step' ? +d.key : Number(stepPart ?? 0);
  const step = Number.isFinite(rawStep) && v.steps?.length
    ? Math.max(0, Math.min(v.steps.length - 1, rawStep))
    : 0;
  return { id, selected: d, step };
};

Atlas.record = () => {
  const st = Atlas.state;
  if (st.cursor >= 0 && st.view) {
    st.hist[st.cursor] = {
      id: st.view.id,
      trail: [...st.trail],
      pos: { ...st.pos },
      selected: st.selected ? { ...st.selected } : null,
      step: st.step,
      tab: st.tab,
      navIndex: st.navIndex,
    };
  }
};

Atlas.stop = () => {
  const st = Atlas.state;
  if (st.playing) {
    clearInterval(st.playing);
    st.playing = null;
  }
  const playBtn = Atlas.$('play');
  if (playBtn) playBtn.textContent = '▶ 재생';
};

Atlas.setStep = (n, show = true, opts = {}) => {
  const st = Atlas.state;
  const v = st.view;
  if (!v || v.typ !== 'sequence' || !v.steps?.length) return;
  st.step = Math.max(0, Math.min(v.steps.length - 1, n));
  const stepObj = v.steps[st.step];
  const parts = Atlas.viewParticipants(v);
  const fromLabel = parts[+stepObj.from]?.label || String(stepObj.from);
  const toLabel = parts[+stepObj.to]?.label || String(stepObj.to);
  const labelText = stepObj.labelKo || stepObj.label || '';

  const player = Atlas.$('player');
  if (player) player.hidden = false;
  const stepLabel = Atlas.$('step-label');
  if (stepLabel) stepLabel.textContent = `${st.step + 1} / ${v.steps.length}`;
  const scrub = Atlas.$('scrub');
  if (scrub) {
    scrub.max = String(v.steps.length - 1);
    scrub.value = String(st.step);
  }
  const prevBtn = Atlas.$('prevstep');
  if (prevBtn) prevBtn.disabled = st.step === 0;
  const nextBtn = Atlas.$('nextstep');
  if (nextBtn) nextBtn.disabled = st.step === v.steps.length - 1;
  const stepDesc = Atlas.$('step-desc');
  if (stepDesc) stepDesc.textContent = `${fromLabel} → ${toLabel} · ${labelText}`;

  st.selected = { type: 'step', key: String(st.step) };
  if (st.cursor >= 0 && st.hist[st.cursor]?.id === v.id) {
    st.hist[st.cursor].step = st.step;
    st.hist[st.cursor].selected = { ...st.selected };
  }

  Atlas.applySelection();
  Atlas.renderStateStrip();
  if (show) {
    Atlas.renderDetail();
    const dc = Atlas.$('detail-content');
    if (dc) dc.scrollTop = 0;
  }
  if (!opts.deferHash) Atlas.syncHash(false);
};

Atlas.select = (pick, show = true, opts = {}) => {
  const st = Atlas.state;
  st.selected = pick ? { ...pick } : null;
  st.tab = 'overview';
  if (st.cursor >= 0 && st.hist[st.cursor]?.id === st.view?.id) {
    st.hist[st.cursor].selected = st.selected ? { ...st.selected } : null;
  }
  Atlas.applySelection();
  Atlas.renderDetail();
  const dc = Atlas.$('detail-content');
  if (dc) dc.scrollTop = 0;
  if (show && Atlas.shell) {
    Atlas.shell.classList.remove('hide-detail', 'maximized');
    if (innerWidth <= 720) Atlas.shell.classList.add('hide-side');
  }
  Atlas.syncPanelAria();
  if (!opts.fromPopstate) {
    Atlas.syncHash(Boolean(show && pick && !opts.replace));
  } else {
    Atlas.updateDocTitle();
  }
};

Atlas.go = (id, opts = {}) => {
  if (!Atlas.V[id]) return;
  const st = Atlas.state;
  if (opts.drill && st.view) {
    st.drillStack.push({
      id: st.view.id,
      trail: [...st.trail],
      pos: { ...st.pos },
      selected: st.selected ? { ...st.selected } : null,
      step: st.step,
      tab: st.tab,
    });
  } else if (!opts.history && !opts.parentRestore) {
    st.drillStack = [];
  }

  if (
    !opts.history &&
    !(st.hist[st.cursor]?.id === id && !opts.selected && !st.selected && !opts.drill)
  ) {
    Atlas.record();
    st.hist = st.hist.slice(0, st.cursor + 1);
    st.hist.push({ id });
    st.cursor = st.hist.length - 1;
  }

  Atlas.stop();
  const prevId = st.view?.id;
  st.view = Atlas.V[id];
  st.trail = opts.trail ?? (opts.drill && prevId ? [...st.trail, prevId] : []);
  st.selected = opts.selected ? { ...opts.selected } : null;
  st.tab = opts.tab || 'overview';
  st.step = 0;

  if (Atlas.canvas) Atlas.canvas.hidden = false;
  Atlas.renderHeader();
  Atlas.renderNav();
  Atlas.renderDiagram();

  if (opts.pos) {
    st.pos = { ...opts.pos };
    Atlas.transform();
  }

  if (st.view.typ === 'sequence') {
    Atlas.setStep(opts.step || 0, false, { deferHash: true });
    if (opts.selected && opts.selected.type !== 'step') {
      st.selected = { ...opts.selected };
      Atlas.applySelection();
    } else if (!opts.selected && !(opts.step > 0)) {
      st.selected = null;
      Atlas.applySelection();
    }
  } else {
    const player = Atlas.$('player');
    if (player) player.hidden = true;
    Atlas.applySelection();
  }

  Atlas.renderStateStrip();
  Atlas.renderDetail();
  const dc = Atlas.$('detail-content');
  if (dc) dc.scrollTop = 0;

  if (Atlas.shell && innerWidth <= 720) {
    Atlas.shell.classList.add('hide-side');
  }
  Atlas.syncPanelAria();

  if (!opts.fromPopstate) {
    Atlas.syncHash(!opts.history && !opts.replace);
  } else {
    Atlas.updateDocTitle();
  }

  if (
    opts.drill &&
    Atlas.world &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    Atlas.world.animate?.([{ opacity: 0.25 }, { opacity: 1 }], { duration: 220 });
  }
  Atlas.setStatus('');
};

Atlas.back = (delta) => {
  const st = Atlas.state;
  if (st.cursor + delta < 0 || st.cursor + delta >= st.hist.length) return;
  Atlas.record();
  st.cursor += delta;
  const h = st.hist[st.cursor];
  if (Number.isInteger(h.navIndex)) st.navIndex = h.navIndex;
  Atlas.go(h.id, {
    history: true,
    trail: h.trail || [],
    pos: h.pos,
    selected: h.selected,
    step: h.step,
    tab: h.tab,
  });
};

Atlas.parent = () => {
  const st = Atlas.state;
  const popped = st.drillStack.pop();
  if (popped && popped.id === st.trail.at(-1)) {
    Atlas.go(popped.id, { ...popped, parentRestore: true });
    return;
  }
  if (st.trail.length) {
    const nextTrail = st.trail.slice();
    const target = nextTrail.pop();
    Atlas.go(target, { trail: nextTrail });
  } else if (st.view && Atlas.C.parentMap?.[st.view.id]) {
    Atlas.go(Atlas.C.parentMap[st.view.id]);
  }
};

Atlas.restoreFromBrowser = (rawState) => {
  const st = Atlas.state;
  if (rawState?.atlas && Atlas.V[rawState.id]) {
    if (st.view && rawState.id !== st.view.id) {
      Atlas.record();
    }
    if (Number.isInteger(rawState.navIndex)) {
      st.navIndex = rawState.navIndex;
      if (st.navIndex > st.navMax) st.navMax = st.navIndex;
    }
    if (Number.isInteger(rawState.histIndex) && st.hist[rawState.histIndex]?.id === rawState.id) {
      st.cursor = rawState.histIndex;
    }
    if (st.view && rawState.id === st.view.id) {
      st.tab = rawState.tab || 'overview';
      if (st.view.typ === 'sequence') {
        Atlas.setStep(rawState.step || 0, false, { deferHash: true });
        if (rawState.selected && rawState.selected.type !== 'step') {
          st.selected = { ...rawState.selected };
        } else if (!rawState.selected && !(rawState.step > 0)) {
          st.selected = null;
        }
        Atlas.applySelection();
        Atlas.renderDetail();
        Atlas.renderStateStrip();
        Atlas.updateDocTitle();
        if (!rawState.selected && innerWidth <= 720 && Atlas.shell) {
          Atlas.shell.classList.add('hide-detail');
          Atlas.syncPanelAria();
        }
      } else {
        Atlas.select(rawState.selected || null, Boolean(rawState.selected), { fromPopstate: true });
        if (!rawState.selected && innerWidth <= 720 && Atlas.shell) {
          Atlas.shell.classList.add('hide-detail');
          Atlas.syncPanelAria();
        }
      }
      Atlas.renderHeader();
      Atlas.syncHistoryButtons();
      return;
    }
    const savedPos = st.hist[st.cursor]?.id === rawState.id ? st.hist[st.cursor].pos : undefined;
    Atlas.go(rawState.id, {
      history: true,
      fromPopstate: true,
      selected: rawState.selected || null,
      step: rawState.step || 0,
      trail: rawState.trail || [],
      tab: rawState.tab || 'overview',
      pos: savedPos,
    });
    Atlas.syncHistoryButtons();
    return;
  }

  const parsed = Atlas.restoreHash(location.hash);
  if (parsed) {
    Atlas.go(parsed.id, {
      history: true,
      fromPopstate: true,
      selected: parsed.selected,
      step: parsed.step,
    });
    Atlas.syncHistoryButtons();
  } else {
    const firstId = Atlas.C.order?.[0] || Atlas.views[0]?.id;
    if (firstId) Atlas.go(firstId, { replace: true });
  }
};
