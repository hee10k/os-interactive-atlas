/* Application bootstrap: sidebar navigation, header/breadcrumb/layerbar updates, ARIA synchronization, keyboard shortcuts, and public window.OSAtlas API. */

Atlas.syncPanelAria = () => {
  const shell = Atlas.shell;
  if (!shell) return;
  const mob = innerWidth <= 720;
  const max = shell.classList.contains('maximized');
  const sideOpen = !max && !shell.classList.contains('hide-side');
  const detOpen = !max && !shell.classList.contains('hide-detail');
  Atlas.$('menu')?.setAttribute('aria-expanded', String(sideOpen));
  Atlas.$('detail-toggle')?.setAttribute('aria-expanded', String(detOpen));
  Atlas.$('maximize')?.setAttribute('aria-pressed', String(max));
  const scrim = Atlas.$('mobile-scrim');
  if (scrim) scrim.hidden = !(mob && sideOpen);
};

Atlas.matchesNavFilter = (id, filter) => {
  const lab = Atlas.labByView[id];
  if (filter === 'lab') return Boolean(lab);
  if (filter === 'portable') return Boolean(lab && ['로컬 셸', 'Linux·Docker'].includes(lab.env));
  if (filter === 'sim') return Boolean(lab?.sim);
  return true;
};

Atlas.renderNav = () => {
  const st = Atlas.state;
  const navEl = Atlas.$('nav');
  const order = Atlas.C.order || [];
  const partMap = Object.fromEntries((Atlas.C.parts || []).map((p) => [p.id, p.title]));
  const filterLabels = {
    lab: '실습·시뮬레이터 목록',
    portable: '로컬·Docker 실습',
    sim: '모의 시뮬레이터',
  };

  let ids = order.filter((id) => Atlas.V[id] && Atlas.matchesNavFilter(id, st.filter));
  if (st.mode === 'type' && st.filter === 'all') {
    const withLab = ids.filter((id) => Atlas.labByView[id]);
    const withoutLab = ids.filter((id) => !Atlas.labByView[id]);
    ids = [...withLab, ...withoutLab];
  }

  const groups = {};
  for (const id of ids) {
    const v = Atlas.V[id];
    let groupName;
    if (st.filter !== 'all') {
      groupName = filterLabels[st.filter] || '필터 결과';
    } else if (st.mode === 'part') {
      groupName = partMap[v.part] || v.part || '전체';
    } else {
      groupName = Atlas.labByView[id] ? '실습 · 시뮬레이터' : '이론 · 구조 도식';
    }
    (groups[groupName] ??= []).push(v);
  }

  if (navEl) {
    const html = Object.entries(groups)
      .map(([groupName, vs]) => {
        const isLabGroup =
          st.filter !== 'all' || groupName === '실습 · 시뮬레이터';
        const labSubset = vs.filter((v) => Atlas.labByView[v.id]);
        const sub = isLabGroup && labSubset.length
          ? `${vs.length} · 완료 ${labSubset.filter((v) => st.completedLabs.has(v.id)).length}/${labSubset.length}`
          : String(vs.length);
        const open = isLabGroup || vs.some((v) => v.id === st.view?.id) ? 'open' : '';

        return (
          `<details ${open}><summary>${Atlas.esc(groupName)} · ${Atlas.esc(sub)}</summary>` +
          vs
            .map((v) => {
              const active = v.id === st.view?.id;
              const lab = Atlas.labByView[v.id];
              const done = st.read.has(v.id);
              const labDone = lab && st.completedLabs.has(v.id);
              return (
                `<button type="button" class="navitem ${active ? 'active' : ''}" data-go="${Atlas.esc(v.id)}" ${active ? 'aria-current="page"' : ''}>` +
                `<span class="id">${Atlas.esc(v.id)}</span>` +
                `<span>${Atlas.esc(v.title)}</span>` +
                (lab?.env ? `<span class="os-env">${Atlas.esc(lab.env)}</span>` : '') +
                (labDone ? '<span class="os-done" title="실습 완료">실습✓</span>' : '') +
                (done ? '<span class="done" title="학습 완료" aria-label="완료">✓</span>' : '') +
                '</button>'
              );
            })
            .join('') +
          '</details>'
        );
      })
      .join('');
    navEl.innerHTML = html || '<p class="source-note">조건에 맞는 도식이 없습니다.</p>';
  }

  const readCount = order.filter((id) => st.read.has(id)).length;
  const totalLabs = Atlas.labs?.length || 0;
  const doneLabs = (Atlas.labs || []).filter((l) => st.completedLabs.has(l.view)).length;
  const progressEl = Atlas.$('progress');
  if (progressEl) {
    progressEl.textContent =
      readCount +
      '/' +
      order.length +
      (totalLabs ? ' · 실습 ' + doneLabs + '/' + totalLabs : '');
  }

  const curId = st.view?.id;
  const readmark = Atlas.$('readmark');
  if (readmark && curId) {
    const isRead = st.read.has(curId);
    readmark.textContent = isRead ? '✓ 학습 완료됨' : '✓ 학습 완료';
    readmark.setAttribute('aria-pressed', String(isRead));
  }

  const star = Atlas.$('star');
  if (star && curId) {
    const isMarked = st.marks.has(curId);
    star.textContent = isMarked ? '★' : '☆';
    star.setAttribute('aria-pressed', String(isMarked));
    star.setAttribute('aria-label', isMarked ? '북마크 해제' : '현재 도식 북마크');
  }
};

Atlas.resolveLayerSet = (v) => {
  const sets = Atlas.C.layerSets || {};
  if (!v) return null;
  if (Array.isArray(sets[v.id]) && sets[v.id].length) return sets[v.id];
  const prefix = v.id.split('-')[0];
  if (Array.isArray(sets[prefix]) && sets[prefix].length) return sets[prefix];
  for (const list of Object.values(sets)) {
    if (Array.isArray(list) && list.some(([id]) => id === v.id)) return list;
  }
  return null;
};

Atlas.renderHeader = () => {
  const st = Atlas.state;
  const v = st.view;
  if (!v) return;
  const order = Atlas.C.order || [];
  const seqIdx = order.indexOf(v.id);

  const titleEl = Atlas.$('title');
  if (titleEl) titleEl.textContent = v.title;

  const scopeEl = Atlas.$('scope');
  if (scopeEl) {
    scopeEl.textContent =
      (seqIdx >= 0 ? seqIdx + 1 + ' / ' + order.length + ' · ' : '') +
      (v.scope ? v.scope + ' · ' : '') +
      v.id;
  }

  const crumbEl = Atlas.$('crumb');
  if (crumbEl) {
    const c = st.trail.length ? st.trail : Atlas.ancestors(v.id);
    crumbEl.innerHTML =
      c
        .filter((id) => id !== v.id && Atlas.V[id])
        .map(
          (id) =>
            '<button type="button" data-go="' +
            Atlas.esc(id) +
            '">' +
            Atlas.esc(Atlas.viewTitle(id)) +
            '</button> › '
        )
        .join('') +
      '<strong>' +
      Atlas.esc(v.title) +
      '</strong>';
  }

  const parentBtn = Atlas.$('parent');
  if (parentBtn) parentBtn.disabled = !Atlas.hasParent(v.id);
  Atlas.syncHistoryButtons();

  const layersEl = Atlas.$('layers');
  if (layersEl) {
    const layerSet = Atlas.resolveLayerSet(v);
    if (layerSet?.length) {
      layersEl.hidden = false;
      layersEl.innerHTML = layerSet
        .filter(([id]) => Atlas.V[id])
        .map(
          ([id, label]) =>
            '<button type="button" data-go="' +
            Atlas.esc(id) +
            '" class="' +
            (id === v.id ? 'active' : '') +
            '" ' +
            (id === v.id ? 'aria-current="page"' : '') +
            '>' +
            Atlas.esc(label) +
            '</button>'
        )
        .join('');
    } else {
      layersEl.hidden = true;
      layersEl.innerHTML = '';
    }
  }

  const statsEl = Atlas.$('stats');
  if (statsEl) {
    if (v.typ === 'graph') {
      statsEl.textContent = `${(v.nodes || []).length} 요소 · ${(v.edges || []).length} 관계`;
    } else if (v.typ === 'sequence') {
      statsEl.textContent = `${(v.participants || []).length} 참여자 · ${(v.steps || []).length} 단계`;
    } else {
      statsEl.textContent = `${Atlas.viewColumns(v).length} 영역 · ${(v.routes || []).length} 경로`;
    }
  }

  const mcta = Atlas.$('mobile-read-cta');
  if (mcta) {
    mcta.textContent =
      '해설 읽기' + (seqIdx >= 0 ? ` (${seqIdx + 1}/${order.length})` : '') + ' ↑';
  }
};

Atlas.playSequence = () => {
  const st = Atlas.state;
  const v = st.view;
  if (!v || v.typ !== 'sequence' || !v.steps?.length) return;
  if (st.playing) {
    Atlas.stop();
    return;
  }
  if (st.step >= v.steps.length - 1) Atlas.setStep(0);
  const playBtn = Atlas.$('play');
  if (playBtn) playBtn.textContent = 'Ⅱ 일시정지';
  const speed = Math.max(0.25, Number(Atlas.$('speed')?.value || 1));
  st.playing = setInterval(() => {
    if (st.step >= v.steps.length - 1) {
      Atlas.stop();
      return;
    }
    Atlas.setStep(st.step + 1);
  }, 2200 / speed);
};

Atlas.resolveFindPick = (viewId, key) => {
  const tv = Atlas.V[viewId];
  if (!tv) return null;
  if (Atlas.viewHasNode(tv, key)) return { type: 'node', key };
  if (tv.typ === 'layout') {
    if (Atlas.viewSlot(tv, key)) return { type: 'slot', key };
    const slotId = Atlas.findViewSlotByElement(tv, key);
    if (slotId) return { type: 'slot', key: slotId };
  }
  if (tv.typ === 'sequence') {
    const actorIdx = Atlas.viewParticipants(tv).findIndex((p) => p.element === key);
    if (actorIdx >= 0) return { type: 'actor', key: String(actorIdx) };
  }
  return null;
};

Atlas.bindEvents = () => {
  const st = Atlas.state;
  const shell = Atlas.shell;

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const d = btn.dataset;

    if (d.go) {
      const dlg = Atlas.$('modal');
      if (dlg?.open) dlg.close();
      Atlas.go(d.go);
      return;
    }
    if (d.seqGo) {
      if (st.view) {
        st.read.add(st.view.id);
        Atlas.save('read', [...st.read]);
      }
      Atlas.go(d.seqGo);
      return;
    }
    if (d.drill) {
      Atlas.go(d.drill, { drill: true });
      return;
    }
    if (d.tab) {
      st.tab = d.tab;
      Atlas.renderDetail();
      return;
    }
    if (d.nodeSelect !== undefined) {
      Atlas.select({ type: 'node', key: d.nodeSelect });
      return;
    }
    if (d.edgeSelect !== undefined) {
      Atlas.select({ type: 'edge', key: d.edgeSelect });
      return;
    }
    if (d.stepSelect !== undefined) {
      Atlas.setStep(+d.stepSelect, true);
      return;
    }
    if (d.slotSelect !== undefined) {
      Atlas.select({ type: 'slot', key: d.slotSelect });
      return;
    }
    if (d.routeSelect !== undefined) {
      Atlas.select({ type: 'route', key: d.routeSelect });
      return;
    }
    if (d.find) {
      const [id, k] = d.find.split('|');
      const dlg = Atlas.$('modal');
      if (dlg?.open) dlg.close();
      const pick = Atlas.resolveFindPick(id, k);
      if (id === st.view?.id) {
        Atlas.select(pick, true);
      } else {
        Atlas.go(id, { selected: pick });
        if (shell) {
          shell.classList.remove('hide-detail', 'maximized');
          Atlas.syncPanelAria();
        }
      }
      return;
    }
    if (d.findRel) {
      const [id, typ, idx] = d.findRel.split('|');
      const dlg = Atlas.$('modal');
      if (dlg?.open) dlg.close();
      if (typ === 'step') {
        if (id === st.view?.id) {
          Atlas.setStep(+idx, true);
        } else {
          Atlas.go(id, { step: +idx, selected: { type: 'step', key: String(+idx) } });
        }
      } else if (id === st.view?.id) {
        Atlas.select({ type: typ, key: idx }, true);
      } else {
        Atlas.go(id, { selected: { type: typ, key: idx } });
      }
      if (shell) {
        shell.classList.remove('hide-detail', 'maximized');
        Atlas.syncPanelAria();
      }
      return;
    }
    if (d.lab) {
      Atlas.openLab(d.lab);
      return;
    }
    if (d.diagGuide !== undefined) {
      Atlas.openDiagGuide();
      return;
    }
    if (d.prepGuide !== undefined) {
      Atlas.openPrepGuide();
      return;
    }
    if (d.termModal) {
      Atlas.openTermModal(d.termModal);
      return;
    }
    if (d.runSim) {
      const id = d.runSim;
      const sim = Atlas.labByView[id]?.sim;
      const box = btn.closest('.os-sim');
      if (!sim || !box) return;
      const vals = [...box.querySelectorAll('select[data-sim-field]')].map((el) => el.value);
      const res = Atlas.evaluateSim(sim, vals);
      const outEl = box.querySelector('.os-sim-out');
      if (outEl) {
        outEl.hidden = false;
        outEl.className = 'os-sim-out ' + (res.ok ? 'ok' : 'bad');
        const codeEl = outEl.querySelector('code');
        if (codeEl) codeEl.textContent = res.output;
      }
      return;
    }
    if (d.copyPre !== undefined) {
      const text = btn.parentElement?.querySelector('code')?.textContent || '';
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text).catch(() => {});
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.append(ta);
        ta.select();
        try {
          document.execCommand('copy');
        } catch {}
        ta.remove();
      }
      btn.textContent = '복사됨';
      Atlas.setStatus('명령어를 클립보드에 복사했습니다.');
      setTimeout(() => {
        btn.textContent = '복사';
      }, 1400);
      return;
    }
    if (d.labQuiz) {
      const [id, idx] = d.labQuiz.split(':');
      const quiz = Atlas.labByView[id]?.quiz;
      if (!quiz) return;
      const answerIdx = quiz.answer ?? quiz.a ?? 0;
      Atlas.applyQuizChoice(
        btn.closest('.os-quiz'),
        'button[data-lab-quiz]',
        answerIdx,
        +idx,
        quiz.why,
        '정답입니다. ',
        '오해하기 쉬운 부분입니다. '
      );
      return;
    }
    if (d.conceptCheck) {
      const [vid, idx] = d.conceptCheck.split(':');
      const ck = Atlas.V[vid]?.check;
      if (!ck) return;
      const answerIdx = ck.a ?? ck.answer ?? 0;
      Atlas.applyQuizChoice(
        btn.closest('.os-check'),
        'button[data-concept-check]',
        answerIdx,
        +idx,
        ck.why,
        '정답입니다. ',
        '핵심을 다시 확인해 보세요. '
      );
      return;
    }
    if (d.mixedQuiz) {
      const [mi, idx] = d.mixedQuiz.split(':');
      const m = Atlas.ref?.mixedDrills?.[+mi];
      if (!m) return;
      const answerIdx = m.a ?? m.answer ?? 0;
      Atlas.applyQuizChoice(
        btn.closest('.os-quiz'),
        'button[data-mixed-quiz]',
        answerIdx,
        +idx,
        m.why,
        '정답입니다. ',
        '다시 생각해 보세요. '
      );
      st.mixedAnswers[mi] = +idx === answerIdx;
      Atlas.updateMixedScore();
      return;
    }
    if (d.navFilter) {
      st.filter = d.navFilter;
      document.querySelectorAll('#nav-filters button').forEach((b) => {
        const on = b.dataset.navFilter === st.filter;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      Atlas.renderNav();
      return;
    }
    if (d.startSteps !== undefined) {
      Atlas.setStep(0, true);
    }
  });

  document.addEventListener('change', (e) => {
    const box = e.target;
    const id = box?.dataset?.labComplete;
    if (!id || !Atlas.labByView[id]) return;
    if (box.checked) st.completedLabs.add(id);
    else st.completedLabs.delete(id);
    Atlas.save('labs', [...st.completedLabs]);
    Atlas.renderNav();
  });

  Atlas.$('menu')?.addEventListener('click', () => {
    if (!shell) return;
    shell.classList.remove('maximized');
    shell.classList.toggle('hide-side');
    if (innerWidth <= 720) shell.classList.add('hide-detail');
    Atlas.syncPanelAria();
  });

  Atlas.$('detail-toggle')?.addEventListener('click', () => {
    if (!shell) return;
    shell.classList.remove('maximized');
    shell.classList.toggle('hide-detail');
    if (innerWidth <= 720) shell.classList.add('hide-side');
    Atlas.syncPanelAria();
  });

  Atlas.$('close-detail')?.addEventListener('click', () => {
    if (!shell) return;
    shell.classList.add('hide-detail');
    Atlas.syncPanelAria();
    Atlas.$('detail-toggle')?.focus();
  });

  Atlas.$('mobile-scrim')?.addEventListener('click', () => {
    if (!shell) return;
    shell.classList.add('hide-side');
    Atlas.syncPanelAria();
    Atlas.$('menu')?.focus();
  });

  Atlas.$('maximize')?.addEventListener('click', () => {
    if (!shell) return;
    shell.classList.toggle('maximized');
    if (innerWidth <= 720) shell.classList.add('hide-side', 'hide-detail');
    Atlas.syncPanelAria();
  });

  Atlas.$('fit')?.addEventListener('click', Atlas.fit);
  Atlas.$('zoomin')?.addEventListener('click', () => Atlas.zoom(1.3));
  Atlas.$('zoomout')?.addEventListener('click', () => Atlas.zoom(1 / 1.3));
  Atlas.$('parent')?.addEventListener('click', Atlas.parent);

  Atlas.$('back')?.addEventListener('click', () => {
    if (st.navIndex > 0) history.back();
    else Atlas.back(-1);
  });
  Atlas.$('forward')?.addEventListener('click', () => {
    if (st.navIndex < st.navMax) history.forward();
    else Atlas.back(1);
  });

  Atlas.$('by-part')?.addEventListener('click', () => {
    st.mode = 'part';
    Atlas.$('by-part')?.classList.add('active');
    Atlas.$('by-type')?.classList.remove('active');
    Atlas.$('by-part')?.setAttribute('aria-pressed', 'true');
    Atlas.$('by-type')?.setAttribute('aria-pressed', 'false');
    Atlas.renderNav();
  });

  Atlas.$('by-type')?.addEventListener('click', () => {
    st.mode = 'type';
    Atlas.$('by-type')?.classList.add('active');
    Atlas.$('by-part')?.classList.remove('active');
    Atlas.$('by-type')?.setAttribute('aria-pressed', 'true');
    Atlas.$('by-part')?.setAttribute('aria-pressed', 'false');
    Atlas.renderNav();
  });

  Atlas.$('readmark')?.addEventListener('click', () => {
    const curId = st.view?.id;
    if (!curId) return;
    if (st.read.has(curId)) st.read.delete(curId);
    else st.read.add(curId);
    Atlas.save('read', [...st.read]);
    Atlas.renderNav();
  });

  Atlas.$('star')?.addEventListener('click', () => {
    const curId = st.view?.id;
    if (!curId) return;
    if (st.marks.has(curId)) st.marks.delete(curId);
    else st.marks.add(curId);
    Atlas.save('marks', [...st.marks]);
    Atlas.renderNav();
  });

  Atlas.$('bookmarks')?.addEventListener('click', Atlas.openBookmarks);

  Atlas.$('lab-reset')?.addEventListener('click', () => {
    st.completedLabs.clear();
    Atlas.save('labs', []);
    Atlas.renderNav();
    Atlas.renderDetail();
    Atlas.setStatus('실습 완료 기록을 초기화했습니다.');
  });

  Atlas.$('lab-start')?.addEventListener('click', () => {
    const nextLab =
      (Atlas.labs || []).find((l) => !st.completedLabs.has(l.view)) || Atlas.labs?.[0];
    if (nextLab) Atlas.openLab(nextLab.view);
    else Atlas.openPrepGuide();
  });

  Atlas.$('diag-open')?.addEventListener('click', Atlas.openDiagGuide);
  Atlas.$('search-open')?.addEventListener('click', Atlas.openSearch);
  Atlas.$('modal-close')?.addEventListener('click', () => Atlas.$('modal')?.close());
  Atlas.$('help')?.addEventListener('click', Atlas.openHelp);

  Atlas.$('theme')?.addEventListener('click', () => {
    st.dark = !st.dark;
    document.body.classList.toggle('dark', st.dark);
    Atlas.$('theme')?.setAttribute('aria-pressed', String(st.dark));
    Atlas.save('dark', st.dark);
  });

  Atlas.$('rewind')?.addEventListener('click', () => {
    Atlas.stop();
    Atlas.setStep(0);
  });
  Atlas.$('prevstep')?.addEventListener('click', () => {
    Atlas.stop();
    Atlas.setStep(st.step - 1);
  });
  Atlas.$('nextstep')?.addEventListener('click', () => {
    Atlas.stop();
    Atlas.setStep(st.step + 1);
  });
  Atlas.$('play')?.addEventListener('click', Atlas.playSequence);
  Atlas.$('scrub')?.addEventListener('input', (e) => {
    Atlas.stop();
    Atlas.setStep(+e.target.value);
  });
  Atlas.$('speed')?.addEventListener('change', () => {
    if (st.playing) {
      Atlas.stop();
      Atlas.playSequence();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (
      Atlas.$('modal')?.open ||
      ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)
    ) {
      return;
    }
    if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      Atlas.openSearch();
      return;
    }
    if (e.key === 'Escape') {
      if (innerWidth <= 720 && shell && !shell.classList.contains('hide-side')) {
        shell.classList.add('hide-side');
        Atlas.syncPanelAria();
        Atlas.$('menu')?.focus();
      } else if (
        innerWidth <= 720 &&
        shell &&
        !shell.classList.contains('hide-detail') &&
        !st.selected
      ) {
        shell.classList.add('hide-detail');
        Atlas.syncPanelAria();
        Atlas.$('detail-toggle')?.focus();
      } else {
        Atlas.select(null, false);
      }
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    const order = Atlas.C.order || [];
    const idx = st.view ? order.indexOf(st.view.id) : -1;
    if (e.key === '[' && idx > 0) {
      e.preventDefault();
      Atlas.go(order[idx - 1]);
    } else if (e.key === ']' && idx >= 0 && idx < order.length - 1) {
      e.preventDefault();
      st.read.add(st.view.id);
      Atlas.save('read', [...st.read]);
      Atlas.go(order[idx + 1]);
    } else if (e.key === '+' || e.key === '=') {
      Atlas.zoom(1.2);
    } else if (e.key === '-') {
      Atlas.zoom(1 / 1.2);
    } else if (e.key === '0') {
      Atlas.fit();
    }
  });
};

Atlas.init = () => {
  Atlas.initData();
  Atlas.shell = document.querySelector('.shell');
  Atlas.canvas = Atlas.$('canvas');
  Atlas.world = Atlas.$('world');

  if (Atlas.canvas && !Atlas.$('mobile-read-cta')) {
    const mcta = document.createElement('button');
    mcta.id = 'mobile-read-cta';
    mcta.type = 'button';
    mcta.className = 'mobile-read-cta';
    mcta.textContent = '해설 읽기 ↑';
    mcta.addEventListener('click', () => {
      if (!Atlas.shell) return;
      Atlas.shell.classList.remove('hide-detail', 'maximized');
      Atlas.shell.classList.add('hide-side');
      Atlas.syncPanelAria();
      const dc = Atlas.$('detail-content');
      if (dc) dc.scrollTop = 0;
    });
    Atlas.canvas.append(mcta);
  }

  document.body.classList.toggle('dark', Atlas.state.dark);
  Atlas.$('theme')?.setAttribute('aria-pressed', String(Atlas.state.dark));

  if (Atlas.shell) {
    if (innerWidth <= 720) {
      Atlas.shell.classList.add('hide-side', 'hide-detail');
    } else if (innerWidth <= 960) {
      Atlas.shell.classList.add('hide-side');
    }
  }

  Atlas.initCanvasEvents();
  Atlas.initModalEvents();
  Atlas.bindEvents();

  let pendingResize = null;
  if (Atlas.canvas && typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => {
      clearTimeout(pendingResize);
      pendingResize = setTimeout(Atlas.resizeViewport, 60);
    }).observe(Atlas.canvas);
  }

  window.addEventListener('resize', Atlas.syncPanelAria);
  window.addEventListener('popstate', (e) => Atlas.restoreFromBrowser(e.state));
  window.addEventListener('hashchange', () => {
    const cur = Atlas.buildHash();
    if (location.hash === cur) return;
    const h = Atlas.restoreHash(location.hash);
    if (h) {
      Atlas.go(h.id, {
        history: true,
        fromPopstate: true,
        selected: h.selected,
        step: h.step,
      });
      Atlas.syncHistoryButtons();
    } else {
      const firstId = Atlas.C.order?.[0] || Atlas.views[0]?.id;
      if (firstId) Atlas.go(firstId, { replace: true });
    }
  });

  const initial = Atlas.restoreHash(Atlas.initialHash);
  if (initial) {
    Atlas.state.hist = [];
    Atlas.state.cursor = -1;
    Atlas.go(initial.id, {
      selected: initial.selected,
      step: initial.step,
      replace: true,
    });
    if (initial.selected && innerWidth <= 720 && Atlas.shell) {
      Atlas.shell.classList.remove('hide-detail');
    }
  } else {
    const firstId = Atlas.C.order?.[0] || Atlas.views[0]?.id;
    if (firstId) {
      Atlas.go(firstId, { replace: true });
    } else {
      Atlas.renderNav();
      Atlas.renderHeader();
      Atlas.renderDetail();
    }
  }
  Atlas.syncPanelAria();

  window.OSAtlas = {
    version: 1,
    go: Atlas.go,
    select: Atlas.select,
    setStep: Atlas.setStep,
    back: Atlas.back,
    parent: Atlas.parent,
    evaluateSim: Atlas.evaluateSim,
    fit: Atlas.fit,
    zoom: Atlas.zoom,
    openLab: Atlas.openLab,
    openModal: Atlas.openModal,
    openSearch: Atlas.openSearch,
    openDiagGuide: Atlas.openDiagGuide,
    openPrepGuide: Atlas.openPrepGuide,
    openTermModal: Atlas.openTermModal,
    syncPanelAria: Atlas.syncPanelAria,
    renderDetail: Atlas.renderDetail,
    renderNav: Atlas.renderNav,
    renderHeader: Atlas.renderHeader,
    renderDiagram: Atlas.renderDiagram,
    applySelection: Atlas.applySelection,
    get view() {
      return Atlas.state.view;
    },
    get selected() {
      return Atlas.state.selected;
    },
    get step() {
      return Atlas.state.step;
    },
    get order() {
      return Atlas.C.order || [];
    },
    get coverage() {
      return Atlas.views.reduce((n, v) => {
        if (v.typ === 'graph') return n + (v.nodes?.length || 0) + (v.edges?.length || 0);
        if (v.typ === 'sequence') {
          return n + (v.participants?.length || 0) + (v.steps?.length || 0);
        }
        if (v.typ === 'layout') {
          const slots = Atlas.viewColumns(v).reduce((s, c) => s + (c.slots?.length || 0), 0);
          return n + slots + (v.routes?.length || 0);
        }
        return n;
      }, 0);
    },
    get elementsCount() {
      return Object.keys(Atlas.E).length;
    },
  };
};

Atlas.init();
