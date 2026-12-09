/* Modal dialog manager: focus restoration, Safari closedby fallback, ranked search with aliases, diagnostic tables, roadmap/cheatsheet, and term modals. */

Atlas.openModal = (title, html) => {
  const dlg = Atlas.$('modal');
  if (!dlg) return;
  if (
    !dlg.open &&
    document.activeElement instanceof HTMLElement &&
    !dlg.contains(document.activeElement)
  ) {
    Atlas.state.lastModalTrigger = document.activeElement;
  }
  const titleEl = Atlas.$('modal-title');
  const bodyEl = Atlas.$('modal-body');
  if (titleEl) titleEl.textContent = title;
  if (bodyEl) {
    bodyEl.innerHTML = html;
    bodyEl.scrollTop = 0;
  }
  if (!dlg.open) dlg.showModal();
};

Atlas.initModalEvents = () => {
  const dlg = Atlas.$('modal');
  if (!dlg) return;

  dlg.addEventListener('close', () => {
    const trig = Atlas.state.lastModalTrigger;
    if (
      trig &&
      document.contains(trig) &&
      (document.activeElement === document.body ||
        !document.activeElement ||
        dlg.contains(document.activeElement))
    ) {
      trig.focus();
    }
    Atlas.state.lastModalTrigger = null;
  });

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) dlg.close();
    });
  }
};

Atlas.renderTable = (title, cols, rows) => {
  const safeTitle = title || '표';
  const thead =
    '<thead><tr>' +
    (cols || []).map((c) => '<th scope="col">' + Atlas.esc(c) + '</th>').join('') +
    '</tr></thead>';
  const tbody =
    '<tbody>' +
    (rows || [])
      .map((r) => '<tr>' + (r || []).map((c) => '<td>' + Atlas.esc(c) + '</td>').join('') + '</tr>')
      .join('') +
    '</tbody>';
  return (
    (title ? '<h3>' + Atlas.esc(title) + '</h3>' : '') +
    '<div class="table-wrapper" tabindex="0" role="region" aria-label="' +
    Atlas.esc(safeTitle) +
    '"><table class="diag-table">' +
    thead +
    tbody +
    '</table></div>'
  );
};

Atlas.getDiagTables = () => {
  const raw = Atlas.ref?.diagTables;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((t) => {
      if (Array.isArray(t)) {
        return { title: String(t[0] ?? ''), cols: t[1] || [], rows: t[2] || [] };
      }
      return {
        title: String(t?.title ?? ''),
        cols: t?.cols || t?.columns || t?.headers || [],
        rows: t?.rows || [],
      };
    })
    .filter((t) => t.cols.length || t.rows.length);
};

Atlas.updateMixedScore = () => {
  const el = Atlas.$('mixed-score');
  if (!el) return;
  const drills = Atlas.ref?.mixedDrills || [];
  const answers = Atlas.state.mixedAnswers || {};
  const done = Object.keys(answers).length;
  const ok = Object.values(answers).filter(Boolean).length;
  el.textContent = `진행 현황: ${done} / ${drills.length} 문항 응답 · 정답 ${ok}개`;
};

Atlas.openDiagGuide = () => {
  Atlas.state.mixedAnswers = {};
  const tables = Atlas.getDiagTables();
  const tablesHtml = tables.map((t) => Atlas.renderTable(t.title, t.cols, t.rows)).join('');
  const drills = Atlas.ref?.mixedDrills || [];
  const drillsHtml = drills
    .map((m, i) => {
      const q = m.q ?? m.question ?? '';
      const choices = m.c ?? m.choices ?? [];
      const tag = m.tag ? '<span class="pill">' + Atlas.esc(m.tag) + '</span> ' : '';
      return (
        '<div class="os-quiz" data-mixed-idx="' +
        i +
        '"><p>' +
        tag +
        '실전 판단 ' +
        (i + 1) +
        ' · ' +
        Atlas.esc(q) +
        '</p><div class="os-quiz-choices">' +
        choices
          .map(
            (opt, j) =>
              '<button type="button" data-mixed-quiz="' + i + ':' + j + '">' + Atlas.esc(opt) + '</button>'
          )
          .join('') +
        '</div><div class="os-quiz-why" hidden></div></div>'
      );
    })
    .join('');

  const scoreHtml = drills.length
    ? '<h3>혼합 실전 판단 연습 (' +
      drills.length +
      '문항)</h3><div id="mixed-score" class="os-docs-kw" role="status" aria-live="polite">진행 현황: 0 / ' +
      drills.length +
      ' 문항 응답 · 정답 0개</div>' +
      drillsHtml
    : '';

  const content =
    tablesHtml || scoreHtml
      ? '<p class="source-note">증상별 관측 명령과 원인 분리 표, 혼합 실전 진단 문제를 함께 확인할 수 있습니다.</p>' +
        tablesHtml +
        scoreHtml
      : '<p class="source-note">등록된 진단 표 데이터가 없습니다.</p>';

  Atlas.openModal('장애 진단 표 · 실전 점검', content);
};

Atlas.renderPartProgressCards = () => {
  const order = Atlas.C.order || [];
  const parts = Atlas.C.parts || [];
  const partMap = Object.fromEntries(parts.map((p) => [p.id, p.title]));
  const grouped = new Map();

  for (const id of order) {
    const v = Atlas.V[id];
    if (!v) continue;
    const key = partMap[v.part] || v.part || '전체';
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(id);
  }

  if (!grouped.size) return '';

  const cards = [...grouped.entries()]
    .map(([partTitle, ids]) => {
      const readDone = ids.filter((id) => Atlas.state.read.has(id)).length;
      const partLabs = ids.filter((id) => Atlas.labByView[id]);
      const labDone = partLabs.filter((id) => Atlas.state.completedLabs.has(id)).length;
      const total = Math.max(1, ids.length + partLabs.length);
      const pct = Math.round(((readDone + labDone) / total) * 100);
      const nextView = ids.find((id) => !Atlas.state.read.has(id)) || ids[0];
      const nextLab = partLabs.find((id) => !Atlas.state.completedLabs.has(id)) || partLabs[0];

      return (
        '<div class="os-part-card"><div class="os-part-head"><strong>' +
        Atlas.esc(partTitle) +
        '</strong><span class="pill">' +
        pct +
        '%</span></div><div class="os-part-meta">도식 ' +
        readDone +
        '/' +
        ids.length +
        (partLabs.length ? ' · 실습 ' + labDone + '/' + partLabs.length : '') +
        '</div><div class="os-part-bar" role="progressbar" aria-label="' +
        Atlas.esc(partTitle) +
        ' 진도" aria-valuenow="' +
        pct +
        '" aria-valuemin="0" aria-valuemax="100"><div class="os-part-fill" style="width:' +
        pct +
        '%"></div></div><div class="related">' +
        (nextView
          ? '<button type="button" data-go="' +
            Atlas.esc(nextView) +
            '">도식 열기 · ' +
            Atlas.esc(nextView) +
            '</button>'
          : '') +
        (nextLab
          ? '<button type="button" data-lab="' +
            Atlas.esc(nextLab) +
            '">실습 열기 · ' +
            Atlas.esc(nextLab) +
            '</button>'
          : '') +
        '</div></div>'
      );
    })
    .join('');

  return '<h3>영역별 학습 진도</h3><div class="os-part-list">' + cards + '</div>';
};

Atlas.openPrepGuide = () => {
  const pg = Atlas.ref?.prepGuide || {};
  const parts = [];
  const intro = pg.intro || pg.summary;
  if (intro) parts.push('<p class="os-explanation">' + Atlas.esc(intro) + '</p>');

  const roadmap = pg.roadmap || pg.steps;
  if (Array.isArray(roadmap) && roadmap.length) {
    parts.push('<h3>학습 로드맵</h3>');
    const btns = [];
    for (const item of roadmap) {
      if (typeof item === 'string') {
        parts.push('<p>' + Atlas.esc(item) + '</p>');
      } else if (item.lab) {
        btns.push(
          '<button type="button" data-lab="' +
            Atlas.esc(item.lab) +
            '">' +
            Atlas.esc(item.label || item.title || item.lab) +
            '</button>'
        );
      } else if (item.go || item.view) {
        const target = item.go || item.view;
        btns.push(
          '<button type="button" data-go="' +
            Atlas.esc(target) +
            '">' +
            Atlas.esc(item.label || item.title || target) +
            '</button>'
        );
      } else {
        const subBtns = (item.views || [])
          .filter((vid) => Atlas.V[vid])
          .map(
            (vid) =>
              '<button type="button" data-go="' +
              Atlas.esc(vid) +
              '">' +
              Atlas.esc(vid) +
              ' · ' +
              Atlas.esc(Atlas.viewTitle(vid)) +
              '</button>'
          )
          .join('');
        parts.push(
          '<div class="os-part-card"><div class="os-part-head"><strong>' +
            Atlas.esc(item.title || item.stage || '') +
            '</strong></div>' +
            (item.desc ? '<p>' + Atlas.esc(item.desc) + '</p>' : '') +
            (subBtns ? '<div class="related">' + subBtns + '</div>' : '') +
            '</div>'
        );
      }
    }
    if (btns.length) parts.push('<div class="related">' + btns.join('') + '</div>');
  }

  const progressCards = Atlas.renderPartProgressCards();
  if (progressCards) parts.push(progressCards);

  const cheatsheet = pg.cheatsheet || pg.sections;
  if (typeof cheatsheet === 'string') {
    parts.push('<h3>관측 치트시트</h3>' + Atlas.codeBlock(cheatsheet));
  } else if (Array.isArray(cheatsheet)) {
    for (const sec of cheatsheet) {
      if (sec.title || sec.category) {
        parts.push('<h3>' + Atlas.esc(sec.title || sec.category) + '</h3>');
      }
      if (sec.desc || sec.summary) {
        parts.push('<p class="os-explanation">' + Atlas.esc(sec.desc || sec.summary) + '</p>');
      }
      const code = Array.isArray(sec.commands)
        ? sec.commands.join('\n')
        : sec.code || sec.commands || '';
      if (code) parts.push(Atlas.codeBlock(code));
      if (sec.table) {
        parts.push(
          Atlas.renderTable(
            sec.table.title || '',
            sec.table.cols || sec.table.columns || sec.table.headers || [],
            sec.table.rows || []
          )
        );
      }
    }
  }

  const env = pg.docker || pg.dockerEnv || pg.practiceEnv || pg.env;
  if (typeof env === 'string') {
    parts.push('<h3>연습 환경</h3>' + Atlas.codeBlock(env));
  } else if (env && typeof env === 'object') {
    if (env.title) parts.push('<h3>' + Atlas.esc(env.title) + '</h3>');
    if (env.desc) parts.push('<p class="os-explanation">' + Atlas.esc(env.desc) + '</p>');
    const code = env.code || env.command || '';
    if (code) parts.push(Atlas.codeBlock(code));
  }

  if (Array.isArray(pg.tables)) {
    for (const t of pg.tables) {
      parts.push(
        Atlas.renderTable(
          t.title || '',
          t.cols || t.columns || t.headers || [],
          t.rows || []
        )
      );
    }
  } else if (pg.shellTable) {
    parts.push(
      Atlas.renderTable(
        pg.shellTable.title || '실습 셸 기호',
        pg.shellTable.cols || pg.shellTable.columns || ['표기', '의미'],
        pg.shellTable.rows || []
      )
    );
  } else if (Array.isArray(pg.shellSymbols) && pg.shellSymbols.length) {
    parts.push(Atlas.renderTable('실습 셸 기호', ['표기', '의미'], pg.shellSymbols));
  }

  const hasDiag = Boolean(Atlas.ref?.diagTables?.length || Atlas.ref?.mixedDrills?.length);
  if (hasDiag) {
    parts.push(
      '<div class="related"><button type="button" class="primary" data-diag-guide>장애 진단 표 · 실전 점검 열기 ↗</button></div>'
    );
  }

  Atlas.openModal(
    pg.title || '학습 로드맵 · 관측 치트시트 · 연습 환경',
    parts.join('') || '<p class="source-note">등록된 로드맵 정보가 없습니다.</p>'
  );
};

Atlas.openTermModal = (key) => {
  const glossary = Atlas.getGlossary();
  const found = glossary.find(([k]) => k === key);
  if (!found) return;
  const [term, desc] = found;
  const relLabs = (Atlas.labs || []).filter((l) =>
    Atlas.matchTerm([l.title, l.start, l.task, l.commands, l.answer].filter(Boolean).join(' '), term)
  );
  const relViews = Atlas.views
    .filter((v) => Atlas.matchTerm([v.title, v.summary, v.chapter].filter(Boolean).join(' '), term))
    .slice(0, 6);

  const labsHtml = relLabs.length
    ? '<h3>관련 실습</h3><div class="related">' +
      relLabs
        .map(
          (l) =>
            '<button type="button" data-lab="' +
            Atlas.esc(l.view) +
            '">' +
            Atlas.esc(l.view) +
            ' · ' +
            Atlas.esc(l.title) +
            '</button>'
        )
        .join('') +
      '</div>'
    : '';
  const viewsHtml = relViews.length
    ? Atlas.relatedClean(
        relViews.map((v) => v.id),
        '관련 도식'
      )
    : '';

  Atlas.openModal(
    '기초·핵심 용어 · ' + term,
    '<p class="os-explanation">' + Atlas.esc(desc) + '</p>' + labsHtml + viewsHtml
  );
};

Atlas.openSearch = () => {
  const samples = Object.values(Atlas.E)
    .slice(0, 3)
    .map((e) => e.name)
    .filter(Boolean)
    .join(', ');
  const placeholder = '검색어를 입력하세요' + (samples ? ' (예: ' + samples + ')' : '');
  Atlas.openModal(
    '통합 검색',
    '<label for="query" class="visually-hidden">도식, 구성요소, 용어, 실습 검색</label>' +
      '<input type="search" id="query" placeholder="' +
      Atlas.esc(placeholder) +
      '" autocomplete="off">' +
      '<p id="search-count" class="visually-hidden" role="status" aria-live="polite"></p>' +
      '<div id="results"></div>'
  );
  const q = Atlas.$('query');
  if (q) {
    q.addEventListener('input', () => Atlas.renderSearchResults(q.value));
    q.addEventListener('search', () => Atlas.renderSearchResults(q.value));
    Atlas.renderSearchResults('');
    q.focus();
  }
};

Atlas.renderSearchResults = (query) => {
  const resultsEl = Atlas.$('results');
  const countEl = Atlas.$('search-count');
  if (!resultsEl) return;
  const s = String(query || '').toLowerCase().trim();

  if (!s) {
    const out = [];
    const firstLab =
      (Atlas.labs || []).find((l) => !Atlas.state.completedLabs.has(l.view)) || Atlas.labs?.[0];
    if (firstLab) {
      out.push(
        '<button type="button" class="result" data-lab="' +
          Atlas.esc(firstLab.view) +
          '"><b>추천 실습 · ' +
          Atlas.esc(firstLab.title) +
          '</b><small>' +
          Atlas.esc(firstLab.view) +
          (firstLab.env ? ' · ' + Atlas.esc(firstLab.env) : '') +
          '</small></button>'
      );
    }
    const pg = Atlas.ref?.prepGuide;
    if (pg && Object.keys(pg).length) {
      out.push(
        '<button type="button" class="result" data-prep-guide><b>' +
          Atlas.esc(pg.title || '학습 로드맵 · 관측 치트시트') +
          '</b><small>' +
          Atlas.esc(pg.summary || '학습 순서와 핵심 관측 명령 확인') +
          '</small></button>'
      );
    }
    if (Atlas.ref?.diagTables?.length || Atlas.ref?.mixedDrills?.length) {
      out.push(
        '<button type="button" class="result" data-diag-guide><b>장애 진단 표 · 실전 점검</b><small>증상별 원인 분리 표 및 실전 판단 문제</small></button>'
      );
    }
    for (const id of (Atlas.C.order || []).slice(0, 5)) {
      if (!Atlas.V[id]) continue;
      out.push(
        '<button type="button" class="result" data-go="' +
          Atlas.esc(id) +
          '">' +
          Atlas.esc(id) +
          ' · ' +
          Atlas.esc(Atlas.viewTitle(id)) +
          '</button>'
      );
    }
    resultsEl.innerHTML = out.join('') || '<p>추천 항목이 없습니다.</p>';
    if (countEl) countEl.textContent = '';
    return;
  }

  const aliases = Atlas.ref?.searchAliases || {};
  const terms = new Set([s]);
  for (const [k, v] of Object.entries(aliases)) {
    if (k.toLowerCase() === s) {
      if (Array.isArray(v)) v.forEach((x) => terms.add(String(x).toLowerCase()));
      else if (v) terms.add(String(v).toLowerCase());
    }
  }
  const termList = [...terms];
  const anyMatch = (fn) => Math.max(0, ...termList.map((t) => fn(t)));
  const hits = [];

  const pg = Atlas.ref?.prepGuide;
  if (pg && Object.keys(pg).length) {
    const pgText = [pg.title, pg.summary, pg.intro, ...(pg.keywords || [])]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    const pgHit = anyMatch((t) =>
      pgText.includes(t) || ['로드맵', '치트시트', '준비', 'roadmap', 'cheatsheet'].some((w) => w.includes(t) || t.includes(w))
        ? 78
        : 0
    );
    if (pgHit) {
      hits.push({
        score: pgHit,
        html:
          '<button type="button" class="result" data-prep-guide><b>' +
          Atlas.esc(pg.title || '학습 로드맵 · 관측 치트시트') +
          '</b><small>' +
          Atlas.esc(pg.summary || '학습 로드맵 및 관측 치트시트') +
          '</small></button>',
      });
    }
  }

  const diagTables = Atlas.getDiagTables();
  if (diagTables.length || Atlas.ref?.mixedDrills?.length) {
    const diagText = diagTables.map((t) => t.title).join(' ').toLowerCase();
    const diagHit = anyMatch((t) =>
      diagText.includes(t) || ['진단', '트러블슈팅', '장애', 'troubleshoot'].some((w) => w.includes(t) || t.includes(w))
        ? 75
        : 0
    );
    if (diagHit) {
      hits.push({
        score: diagHit,
        html: '<button type="button" class="result" data-diag-guide><b>장애 진단 표 · 실전 점검</b><small>증상별 원인 분리 및 혼합 실전 문제</small></button>',
      });
    }
  }

  for (const lab of Atlas.labs || []) {
    const titleL = String(lab.title || '').toLowerCase();
    const bodyL = [lab.start, lab.task, lab.commands, lab.answer, lab.env]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    const score = anyMatch((t) => (titleL.includes(t) ? 90 : bodyL.includes(t) ? 35 : 0));
    if (score) {
      hits.push({
        score,
        html:
          '<button type="button" class="result" data-lab="' +
          Atlas.esc(lab.view) +
          '"><b>' +
          Atlas.esc(lab.title) +
          '</b><small>실습 · ' +
          Atlas.esc(lab.view) +
          (lab.env ? ' · ' + Atlas.esc(lab.env) : '') +
          '</small></button>',
      });
    }
  }

  for (const [k, d] of Atlas.getGlossary()) {
    const kl = k.toLowerCase();
    const dl = d.toLowerCase();
    const score = anyMatch((t) =>
      kl === t ? 95 : kl.startsWith(t) ? 75 : kl.includes(t) ? 60 : dl.includes(t) ? 22 : 0
    );
    if (score) {
      hits.push({
        score,
        html:
          '<button type="button" class="result" data-term-modal="' +
          Atlas.esc(k) +
          '"><b>용어 · ' +
          Atlas.esc(k) +
          '</b><small>' +
          Atlas.esc(d) +
          '</small></button>',
      });
    }
  }

  for (const [k, e] of Object.entries(Atlas.E)) {
    const nameL = String(e.name || '').toLowerCase();
    const descL = [e.kindKo, e.short, e.summary, e.explanation].filter(Boolean).join(' ').toLowerCase();
    const score = anyMatch((t) =>
      nameL === t ? 100 : nameL.startsWith(t) ? 80 : nameL.includes(t) ? 65 : descL.includes(t) ? 20 : 0
    );
    if (!score) continue;
    const navTarget = Atlas.C.nav?.[k];
    const vid =
      navTarget && Atlas.V[navTarget] && Atlas.resolveFindPick(navTarget, k)
        ? navTarget
        : Atlas.matchingViews(k)[0];
    if (vid) {
      hits.push({
        score,
        html:
          '<button type="button" class="result" data-find="' +
          Atlas.esc(vid + '|' + k) +
          '"><b>' +
          Atlas.esc(e.name) +
          '</b><small>' +
          Atlas.esc(e.short || e.kindKo || '') +
          ' · ' +
          Atlas.esc(vid) +
          '</small></button>',
      });
    }
  }

  for (const v of Atlas.views) {
    const idL = v.id.toLowerCase();
    const titleL = (v.id + ' ' + v.title + ' ' + (v.scope || '')).toLowerCase();
    const chapL = (v.chapter || '').toLowerCase();
    const score = anyMatch((t) =>
      idL === t ? 100 : titleL.includes(t) ? 65 : chapL.includes(t) ? 12 : 0
    );
    if (score) {
      hits.push({
        score,
        html:
          '<button type="button" class="result" data-go="' +
          Atlas.esc(v.id) +
          '"><b>' +
          Atlas.esc(v.id) +
          ' · ' +
          Atlas.esc(v.title) +
          '</b><small>도식 · ' +
          Atlas.esc(v.summary || '') +
          '</small></button>',
      });
    }

    if (v.typ === 'graph') {
      (v.edges || []).forEach((edge, i) => {
        const textL = [edge.labelKo, edge.label, edge.explanation].filter(Boolean).join(' ').toLowerCase();
        const rScore = anyMatch((t) =>
          (edge.labelKo || '').toLowerCase().includes(t) || (edge.label || '').toLowerCase().includes(t)
            ? 32
            : textL.includes(t)
              ? 14
              : 0
        );
        if (rScore) {
          hits.push({
            score: rScore,
            html:
              '<button type="button" class="result" data-find-rel="' +
              Atlas.esc(v.id + '|edge|' + i) +
              '"><b>' +
              Atlas.esc(edge.labelKo || edge.label) +
              '</b><small>관계 · ' +
              Atlas.esc(v.id) +
              ' · ' +
              Atlas.esc(edge.explanation || '') +
              '</small></button>',
          });
        }
      });
    } else if (v.typ === 'sequence') {
      (v.steps || []).forEach((stepObj, i) => {
        const textL = [stepObj.labelKo, stepObj.label, stepObj.state, stepObj.explanation]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        const sScore = anyMatch((t) =>
          (stepObj.labelKo || '').toLowerCase().includes(t) || (stepObj.label || '').toLowerCase().includes(t)
            ? 32
            : textL.includes(t)
              ? 14
              : 0
        );
        if (sScore) {
          hits.push({
            score: sScore,
            html:
              '<button type="button" class="result" data-find-rel="' +
              Atlas.esc(v.id + '|step|' + i) +
              '"><b>' +
              Atlas.esc(stepObj.labelKo || stepObj.label) +
              '</b><small>' +
              (i + 1) +
              '단계 · ' +
              Atlas.esc(v.id) +
              ' · ' +
              Atlas.esc(stepObj.explanation || '') +
              '</small></button>',
          });
        }
      });
    } else if (v.typ === 'layout') {
      (v.routes || []).forEach((rt, i) => {
        const textL = [rt.label, rt.text, rt.explanation].filter(Boolean).join(' ').toLowerCase();
        const rtScore = anyMatch((t) =>
          (rt.label || '').toLowerCase().includes(t) ? 32 : textL.includes(t) ? 14 : 0
        );
        if (rtScore) {
          hits.push({
            score: rtScore,
            html:
              '<button type="button" class="result" data-find-rel="' +
              Atlas.esc(v.id + '|route|' + i) +
              '"><b>' +
              Atlas.esc(rt.label) +
              '</b><small>배치 경로 · ' +
              Atlas.esc(v.id) +
              ' · ' +
              Atlas.esc(rt.text || rt.explanation || '') +
              '</small></button>',
          });
        }
      });
    }
  }

  hits.sort((a, b) => b.score - a.score);
  const shown = hits.slice(0, 60);
  resultsEl.innerHTML = shown.map((x) => x.html).join('') || '<p>일치하는 항목이 없습니다.</p>';
  if (countEl) {
    countEl.textContent = shown.length
      ? `검색 결과 ${shown.length}건`
      : '일치하는 검색 결과가 없습니다.';
  }
};

Atlas.openBookmarks = () => {
  const list = [...Atlas.state.marks]
    .filter((id) => Atlas.V[id])
    .map(
      (id) =>
        '<button type="button" class="result" data-go="' +
        Atlas.esc(id) +
        '">' +
        Atlas.esc(id) +
        ' · ' +
        Atlas.esc(Atlas.viewTitle(id)) +
        '</button>'
    )
    .join('');
  Atlas.openModal('북마크', list || '<p>도식 제목 옆 별(☆) 버튼을 눌러 저장하세요.</p>');
};

Atlas.openHelp = () => {
  const total = (Atlas.C.order || []).length;
  Atlas.openModal(
    '사용 안내',
    '<p><b>탐색</b> — 마우스 휠·핀치로 확대하고 드래그로 이동합니다. <code>+</code> 배지가 있는 항목을 더블클릭하거나 연속 확대하면 내부 구조로 드릴다운하며, 상단의 <code>↑ 상위</code> 버튼이나 축소로 복귀합니다.</p>' +
      '<p><b>선택·키보드</b> — 항목·연결선·단계·슬롯을 클릭하거나, <code>Tab</code> 이동 후 <code>Enter</code>/<code>Space</code>로 해설을 엽니다(<code>Shift+Enter</code>는 드릴다운).</p>' +
      '<p><b>단축키</b> — <code>/</code> 통합 검색 · <code>[</code> / <code>]</code> ' +
      total +
      '개 학습 순서 이동 · <code>+</code> / <code>-</code> / <code>0</code> 확대·축소·화면 맞춤 · <code>Escape</code> 패널 닫기 및 선택 해제.</p>'
  );
};
