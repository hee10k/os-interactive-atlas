/* Inspector panel renderer: diagram overviews, graph/sequence/layout selections, labs, simulators, quizzes, FAQs, and sequential pager. */

Atlas.getGlossary = () => {
  const raw = Atlas.ref?.glossary;
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .map((item) => {
        if (Array.isArray(item)) return [String(item[0] ?? ''), String(item[1] ?? '')];
        return [
          String(item?.term ?? item?.key ?? item?.name ?? ''),
          String(item?.desc ?? item?.definition ?? item?.summary ?? ''),
        ];
      })
      .filter(([k]) => k);
  }
  if (typeof raw === 'object') {
    return Object.entries(raw).map(([k, v]) => [k, String(v ?? '')]);
  }
  return [];
};

Atlas.matchTerm = (text, term) => {
  if (!text || !term) return false;
  if (/^[a-z0-9./_+-]+$/i.test(term)) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp('(?:^|[^a-z0-9])' + escaped + '(?:$|[^a-z0-9])', 'i').test(text);
  }
  return text.toLowerCase().includes(term.toLowerCase());
};

Atlas.termsHtml = (text) => {
  const found = Atlas.getGlossary()
    .filter(([k]) => Atlas.matchTerm(text, k))
    .slice(0, 12);
  if (!found.length) return '';
  return (
    '<details class="os-terms"><summary>기초·핵심 용어 (' +
    found.length +
    '개)</summary><dl>' +
    found
      .map(
        ([k, d]) =>
          '<dt>' +
          Atlas.esc(k) +
          '</dt><dd>' +
          Atlas.esc(d) +
          ' <button type="button" class="diag-inline-btn" data-term-modal="' +
          Atlas.esc(k) +
          '">관련 도식·실습 ↗</button></dd>'
      )
      .join('') +
    '</dl></details>'
  );
};

Atlas.inline = (s) =>
  Atlas.esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(
      /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1 ↗</a>'
    );

Atlas.md = (s) => {
  if (!s) return '';
  const raw = String(s);
  let prefix = '__OSATLAS_CODE_';
  while (raw.includes(prefix)) prefix += '_';
  const codeBlocks = [];
  const text = raw.replace(/```[^\n]*\n?([\s\S]*?)```/g, (_, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push(Atlas.codeBlock(code.replace(/\n$/, '')));
    return `\n\n${prefix}${idx}__\n\n`;
  });
  const tokRe = new RegExp('^' + prefix + '(\\d+)__$');
  return text
    .split(/\n\s*\n/)
    .map((block) => {
      const p = block.trim();
      if (!p) return '';
      const tokMatch = tokRe.exec(p);
      if (tokMatch) return codeBlocks[+tokMatch[1]] || '';
      if (p.startsWith('#### ')) {
        const lines = p.split('\n');
        const heading = lines[0].slice(5).trim();
        const rest = lines.slice(1).join('\n').trim();
        return (
          '<h3>' +
          Atlas.esc(heading) +
          '</h3>' +
          (rest ? '<p>' + Atlas.inline(rest).replace(/\n/g, '<br>') + '</p>' : '')
        );
      }
      const lines = p.split('\n');
      if (lines.length > 0 && lines.every((l) => /^[-*]\s+/.test(l.trim()))) {
        return (
          '<ul>' +
          lines
            .map((l) => '<li>' + Atlas.inline(l.trim().replace(/^[-*]\s+/, '')) + '</li>')
            .join('') +
          '</ul>'
        );
      }
      return '<p>' + Atlas.inline(p).replace(/\n/g, '<br>') + '</p>';
    })
    .join('');
};

Atlas.chapterSections = (v) => {
  const raw = String(v?.chapter || '');
  const chunks = raw.split(/^#### /m);
  const intro = (chunks.shift() || '').trim();
  const sections = [];
  for (const chunk of chunks) {
    const idx = chunk.indexOf('\n');
    const title = (idx >= 0 ? chunk.slice(0, idx) : chunk).trim();
    const body = (idx >= 0 ? chunk.slice(idx + 1) : '').trim();
    if (title) sections.push([title, body]);
  }
  return { intro, sections };
};

Atlas.codeBlock = (content) =>
  '<div class="os-code"><button type="button" class="os-copy" data-copy-pre>복사</button><pre tabindex="0"><code>' +
  Atlas.esc(content) +
  '</code></pre></div>';

Atlas.applyQuizChoice = (box, btnSelector, correctIdx, chosenIdx, whyText, okPrefix, noPrefix) => {
  if (!box) return;
  box.querySelectorAll(btnSelector).forEach((b, i) => {
    b.classList.toggle('ok', i === correctIdx);
    b.classList.toggle('no', i === chosenIdx && i !== correctIdx);
  });
  const whyEl = box.querySelector('.os-quiz-why');
  if (whyEl) {
    whyEl.hidden = false;
    whyEl.innerHTML =
      '<b>' +
      Atlas.esc(chosenIdx === correctIdx ? okPrefix : noPrefix) +
      '</b>' +
      Atlas.esc(whyText || '');
  }
};

Atlas.evaluateSim = (sim, values) => {
  if (!sim || !Array.isArray(sim.fields)) {
    return { ok: false, key: 'bad', output: sim?.outputs?.bad || '' };
  }
  const vals = Array.isArray(values) ? values : [];
  const allOk = sim.fields.every((f, i) => f.correct === vals[i]);
  if (allOk) {
    return { ok: true, key: 'ok', output: sim.outputs?.ok || '' };
  }
  for (const rule of sim.rules || []) {
    const idx = Number(rule.mismatchIndex);
    const field = sim.fields[idx];
    if (field && vals[idx] !== field.correct) {
      return {
        ok: false,
        key: rule.outputKey,
        output: sim.outputs?.[rule.outputKey] || sim.outputs?.bad || '',
      };
    }
  }
  return { ok: false, key: 'bad', output: sim.outputs?.bad || '' };
};

Atlas.relatedClean = (ids, heading = '이어서 볼 구조') => {
  const curId = Atlas.state.view?.id;
  const list = [...new Set((ids || []).filter((id) => id && Atlas.V[id] && id !== curId))].slice(0, 8);
  if (!list.length) return '';
  return (
    '<h3>' +
    Atlas.esc(heading) +
    '</h3><div class="related">' +
    list
      .map(
        (id) =>
          '<button type="button" data-go="' +
          Atlas.esc(id) +
          '">' +
          Atlas.esc(id) +
          ' · ' +
          Atlas.esc(Atlas.viewTitle(id)) +
          '</button>'
      )
      .join('') +
    '</div>'
  );
};

Atlas.referencesHtml = (v) => {
  const refsMap = Atlas.ref?.references || {};
  const keys = Array.isArray(v?.refs)
    ? v.refs
    : String(v?.refs || '').split(/\s+/).filter(Boolean);
  const items = keys
    .map((k) => refsMap[k])
    .filter(Boolean)
    .map((entry) => {
      const label = Array.isArray(entry) ? entry[0] : entry.label || entry.title || '';
      const url = Array.isArray(entry) ? entry[1] : entry.url || '';
      if (!url || !/^https?:\/\//i.test(url)) return '';
      return (
        '<p class="source-note"><a href="' +
        Atlas.esc(url) +
        '" target="_blank" rel="noopener noreferrer">' +
        Atlas.esc(label || url) +
        ' ↗</a></p>'
      );
    })
    .filter(Boolean);
  if (!items.length) return '';
  return '<details class="os-guide"><summary>공식 참고 자료</summary>' + items.join('') + '</details>';
};

Atlas.docsKwBox = (v) => {
  if (!v?.docsKeywords) return '';
  return (
    '<div class="os-docs-kw"><b>공식 매뉴얼 · 커널 문서 검색어</b><code>' +
    Atlas.esc(v.docsKeywords) +
    '</code></div>'
  );
};

Atlas.conceptCheckBox = (v) => {
  const ck = v?.check;
  if (!ck) return '';
  const question = ck.q ?? ck.question ?? '';
  const choices = ck.c ?? ck.choices ?? [];
  if (!question || !choices.length) return '';
  return (
    '<div class="os-check"><p>10초 핵심 확인 · ' +
    Atlas.esc(question) +
    '</p><div class="os-quiz-choices">' +
    choices
      .map(
        (opt, i) =>
          '<button type="button" data-concept-check="' +
          Atlas.esc(v.id) +
          ':' +
          i +
          '">' +
          Atlas.esc(opt) +
          '</button>'
      )
      .join('') +
    '</div><div class="os-quiz-why" hidden></div></div>'
  );
};

Atlas.faqPanel = (v) => {
  const list = v?.faqs;
  if (!Array.isArray(list) || !list.length) return '';
  return (
    '<details class="os-faq"><summary>자주 묻는 핵심 질문 (' +
    list.length +
    '개)</summary><dl>' +
    list
      .map((item) => {
        const [q, a, act, target, btn] = item;
        let btnHtml = '';
        if (act === 'go' && target) {
          btnHtml =
            '<button type="button" data-go="' +
            Atlas.esc(target) +
            '">' +
            Atlas.esc(btn || target) +
            ' →</button>';
        } else if (act === 'find' && target) {
          const full = String(target).includes('|') ? target : v.id + '|' + target;
          btnHtml =
            '<button type="button" data-find="' +
            Atlas.esc(full) +
            '">' +
            Atlas.esc(btn || target) +
            ' →</button>';
        }
        return (
          '<dt><span>' +
          Atlas.esc(q) +
          '</span>' +
          btnHtml +
          '</dt><dd>' +
          Atlas.esc(a) +
          '</dd>'
        );
      })
      .join('') +
    '</dl></details>'
  );
};

Atlas.simHtml = (id, sim) => {
  if (!sim) return '';
  return (
    '<div class="os-sim" data-sim-lab="' +
    Atlas.esc(id) +
    '"><p><b>브라우저 모의 시뮬레이터</b> · ' +
    Atlas.esc(sim.prompt) +
    '</p><pre tabindex="0"><code>' +
    Atlas.esc(sim.broken) +
    '</code></pre>' +
    (sim.fields || [])
      .map(
        (f, i) =>
          '<label class="os-sim-row"><span>' +
          Atlas.esc(f.label) +
          '</span><select data-sim-field="' +
          i +
          '">' +
          (f.options || [])
            .map((o) => '<option value="' + Atlas.esc(o) + '">' + Atlas.esc(o) + '</option>')
            .join('') +
          '</select></label>'
      )
      .join('') +
    '<button type="button" data-run-sim="' +
    Atlas.esc(id) +
    '">실행 검증 (모의)</button><pre class="os-sim-out" hidden><code></code></pre></div>'
  );
};

Atlas.quizHtml = (id, quiz) => {
  if (!quiz) return '';
  const question = quiz.question ?? quiz.q ?? '';
  const choices = quiz.choices ?? quiz.c ?? [];
  if (!question || !choices.length) return '';
  return (
    '<div class="os-quiz" data-quiz-lab="' +
    Atlas.esc(id) +
    '"><p>확인 질문 · ' +
    Atlas.esc(question) +
    '</p><div class="os-quiz-choices">' +
    choices
      .map(
        (c, i) =>
          '<button type="button" data-lab-quiz="' +
          Atlas.esc(id) +
          ':' +
          i +
          '">' +
          Atlas.esc(c) +
          '</button>'
      )
      .join('') +
    '</div><div class="os-quiz-why" hidden></div></div>'
  );
};

Atlas.labPanel = (id) => {
  const lab = Atlas.labByView[id];
  if (!lab) return '';
  const labs = Atlas.labs || [];
  const nextLab = labs[labs.indexOf(lab) + 1];
  const extraNext = (lab.next || []).filter((vid) => !nextLab || vid !== nextLab.view);
  const filesHtml = Object.entries(lab.files || {})
    .map(([name, content]) => '<details><summary>' + Atlas.esc(name) + '</summary>' + Atlas.codeBlock(content) + '</details>')
    .join('');
  const labTerms = Atlas.termsHtml(
    [lab.start, lab.task, lab.commands, lab.answer].filter(Boolean).join(' ')
  );
  let docsHtml = '';
  if (typeof lab.docs === 'string' && /^https?:\/\//i.test(lab.docs)) {
    docsHtml =
      '<p><a href="' +
      Atlas.esc(lab.docs) +
      '" target="_blank" rel="noopener noreferrer">실습 공식 문서 ↗</a></p>';
  } else if (lab.docs && typeof lab.docs === 'object' && /^https?:\/\//i.test(lab.docs.url || '')) {
    docsHtml =
      '<p><a href="' +
      Atlas.esc(lab.docs.url) +
      '" target="_blank" rel="noopener noreferrer">' +
      Atlas.esc(lab.docs.label || '실습 공식 문서') +
      ' ↗</a></p>';
  } else if (lab.docs) {
    const docText = typeof lab.docs === 'object' ? (lab.docs.label || lab.docs.url || '') : lab.docs;
    if (docText) {
      docsHtml =
        '<div class="os-docs-kw"><b>관련 매뉴얼</b><code>' + Atlas.esc(docText) + '</code></div>';
    }
  }

  const hasDiag = Boolean(Atlas.ref?.diagTables?.length || Atlas.ref?.mixedDrills?.length);
  const hasPrep = Boolean(Atlas.ref?.prepGuide && Object.keys(Atlas.ref.prepGuide).length);
  const checked = Atlas.state.completedLabs.has(id) ? 'checked' : '';
  const envBadge = lab.env ? ' <span class="pill">' + Atlas.esc(lab.env) + '</span>' : '';

  return (
    '<details class="os-lab"><summary>실습 · ' +
    Atlas.esc(lab.title) +
    envBadge +
    '</summary>' +
    (lab.start ? '<h3>시작 상태</h3><p>' + Atlas.esc(lab.start) + '</p>' : '') +
    (lab.task ? '<h3>과제</h3><p>' + Atlas.esc(lab.task) + '</p>' : '') +
    (lab.success ? '<h3>성공 조건</h3><p>' + Atlas.esc(lab.success) + '</p>' : '') +
    filesHtml +
    (lab.commands || lab.answer
      ? '<details><summary>실행 명령과 해설</summary>' +
        (lab.commands ? Atlas.codeBlock(lab.commands) : '') +
        (lab.answer ? '<p>' + Atlas.esc(lab.answer) + '</p>' : '') +
        '</details>'
      : '') +
    Atlas.quizHtml(id, lab.quiz) +
    Atlas.simHtml(id, lab.sim) +
    labTerms +
    docsHtml +
    '<label class="os-complete"><input type="checkbox" data-lab-complete="' +
    Atlas.esc(id) +
    '" ' +
    checked +
    '> 성공 조건을 직접 확인함</label>' +
    '<div class="related">' +
    (nextLab
      ? '<button type="button" data-lab="' +
        Atlas.esc(nextLab.view) +
        '">다음 실습 · ' +
        Atlas.esc(nextLab.title) +
        '</button>'
      : '') +
    extraNext
      .map((vid) =>
        Atlas.labByView[vid]
          ? '<button type="button" data-lab="' +
            Atlas.esc(vid) +
            '">' +
            Atlas.esc(Atlas.viewTitle(vid)) +
            '</button>'
          : Atlas.V[vid]
            ? '<button type="button" data-go="' +
              Atlas.esc(vid) +
              '">' +
              Atlas.esc(Atlas.viewTitle(vid)) +
              '</button>'
            : ''
      )
      .join('') +
    (hasDiag ? '<button type="button" data-diag-guide>장애 진단 표 ↗</button>' : '') +
    (hasPrep ? '<button type="button" data-prep-guide>학습 로드맵 · 치트시트 ↗</button>' : '') +
    '</div></details>'
  );
};

Atlas.overviewTabsHtml = () => {
  const t = Atlas.state.tab;
  return (
    '<div class="section-tabs" role="tablist">' +
    [
      ['overview', '전체 해설'],
      ['flow', '동작과 관계'],
      ['contrast', '핵심 구분'],
    ]
      .map(
        ([k, label]) =>
          '<button type="button" role="tab" aria-selected="' +
          (t === k) +
          '" data-tab="' +
          k +
          '" class="' +
          (t === k ? 'active' : '') +
          '">' +
          label +
          '</button>'
      )
      .join('') +
    '</div>'
  );
};

Atlas.overviewBodyHtml = (v) => {
  const { intro, sections } = Atlas.chapterSections(v);
  const t = Atlas.state.tab;
  const map = Object.fromEntries(sections);
  let bodyHtml = '';
  if (t === 'flow') {
    bodyHtml = Atlas.md(map['동작과 관계'] || v.chapter || v.summary);
  } else if (t === 'contrast') {
    bodyHtml = Atlas.md(map['핵심 구분'] || v.summary || v.chapter);
  } else {
    bodyHtml = sections.map(([h, b]) => '<h3>' + Atlas.esc(h) + '</h3>' + Atlas.md(b)).join('');
    if (!bodyHtml && v.chapter) bodyHtml = Atlas.md(v.chapter);
  }

  let extra = '';
  if (v.typ === 'sequence' && v.steps?.length) {
    extra +=
      '<button type="button" class="primary" data-start-steps>1단계부터 단계별 동작 해설 보기 (' +
      v.steps.length +
      '단계) ▶</button>';
  }
  const pg = Atlas.ref?.prepGuide;
  const order = Atlas.C.order || [];
  if (pg && Object.keys(pg).length && (v.id === order[0] || v.id === order[1] || pg.featuredViews?.includes(v.id))) {
    extra +=
      '<button type="button" class="diag-inline-btn" data-prep-guide>학습 로드맵 · 관측 치트시트 ↗</button>';
  }
  if (
    (Atlas.ref?.diagTables?.length || Atlas.ref?.mixedDrills?.length) &&
    (v.part?.includes('8') || Atlas.ref?.diagFeaturedViews?.includes(v.id))
  ) {
    extra +=
      '<button type="button" class="diag-inline-btn" data-diag-guide>장애 진단 표 · 실전 점검 ↗</button>';
  }

  return (
    '<p class="os-explanation">' +
    Atlas.inline(intro || v.summary || '') +
    '</p>' +
    Atlas.overviewTabsHtml() +
    bodyHtml +
    extra +
    Atlas.docsKwBox(v) +
    Atlas.conceptCheckBox(v) +
    Atlas.faqPanel(v) +
    Atlas.termsHtml([v.summary, v.chapter].filter(Boolean).join(' '))
  );
};

Atlas.guideAccordion = (v) =>
  '<details class="os-guide"><summary>전체 도식 해설 · ' +
  Atlas.esc(v.id) +
  '</summary>' +
  Atlas.overviewBodyHtml(v) +
  Atlas.referencesHtml(v) +
  '</details>';

Atlas.elementInfo = (key, locationOverride = '') => {
  const e = Atlas.E[key];
  if (!e) return '';
  const loc = locationOverride || e.location;
  const drillTarget = Atlas.drillTargetFor({ type: 'node', key }, Atlas.state.view);
  let html = '<p class="os-explanation">' + Atlas.esc(e.explanation || e.summary || '') + '</p>';
  if (loc) html += '<p class="os-location"><b>실행 위치 / 소속</b> ' + Atlas.esc(loc) + '</p>';
  if (e.contrast) html += '<p class="os-contrast"><b>핵심 구분</b> ' + Atlas.esc(e.contrast) + '</p>';
  if (drillTarget) {
    html +=
      '<button type="button" class="primary" data-drill="' +
      Atlas.esc(drillTarget) +
      '">내부 구조 탐색 · ' +
      Atlas.esc(Atlas.viewTitle(drillTarget)) +
      ' ↗</button>';
  }
  return html + Atlas.termsHtml((e.explanation || '') + ' ' + (e.contrast || ''));
};

Atlas.seqPager = (id) => {
  const order = Atlas.C.order || [];
  const idx = order.indexOf(id);
  if (idx < 0) return '';
  const prev = idx > 0 ? order[idx - 1] : null;
  const next = idx < order.length - 1 ? order[idx + 1] : null;
  const hasDiag = Boolean(Atlas.ref?.diagTables?.length || Atlas.ref?.mixedDrills?.length);
  const hasPrep = Boolean(Atlas.ref?.prepGuide && Object.keys(Atlas.ref.prepGuide).length);
  return (
    '<nav class="os-pager" aria-label="순차 학습 이동"><div class="os-pager-pos">순차 학습 · ' +
    (idx + 1) +
    ' / ' +
    order.length +
    ' · ' +
    Atlas.esc(Atlas.V[id]?.part || '') +
    ' (단축키: [ 이전 / ] 다음)</div><div class="os-pager-btns">' +
    (prev
      ? '<button type="button" data-seq-go="' +
        Atlas.esc(prev) +
        '">← 이전 · ' +
        Atlas.esc(Atlas.viewTitle(prev)) +
        '</button>'
      : '') +
    (next
      ? '<button type="button" class="primary" data-seq-go="' +
        Atlas.esc(next) +
        '">다음 (' +
        (idx + 2) +
        '/' +
        order.length +
        ') · ' +
        Atlas.esc(Atlas.viewTitle(next)) +
        ' →</button>'
      : (hasDiag
          ? '<button type="button" class="primary" data-diag-guide>' +
            order.length +
            '개 도식 완주! 장애 진단 표 · 실전 점검 ↗</button>'
          : '') +
        (hasPrep
          ? '<button type="button" data-prep-guide>학습 로드맵 · 전체 진도 확인 ↗</button>'
          : '')) +
    '</div></nav>'
  );
};

Atlas.renderStateStrip = () => {
  const strip = Atlas.$('state-strip');
  if (!strip) return;
  const v = Atlas.state.view;
  if (!v || v.typ !== 'sequence' || !v.steps?.length) {
    strip.hidden = true;
    strip.innerHTML = '';
    return;
  }
  const st = v.steps[Atlas.state.step] || v.steps[0];
  const text = st.state || st.labelKo || st.label || '';
  strip.hidden = false;
  strip.innerHTML = '<b>현재 상태</b> <span>' + Atlas.esc(text) + '</span>';
};

Atlas.renderDetail = () => {
  const container = Atlas.$('detail-content');
  const v = Atlas.state.view;
  if (!container || !v) return;
  const d = Atlas.state.selected;
  let html = '';

  if (!d) {
    html =
      '<span class="pill">' +
      Atlas.esc(v.id) +
      ' · ' +
      Atlas.esc(v.scope) +
      '</span><h2>' +
      Atlas.esc(v.title) +
      '</h2>' +
      Atlas.labPanel(v.id) +
      Atlas.overviewBodyHtml(v) +
      Atlas.relatedClean(v.related || []) +
      Atlas.referencesHtml(v);
  } else if (d.type === 'node') {
    const e = Atlas.E[d.key];
    const edges = (v.edges || [])
      .map((edge, i) => ({ edge, i }))
      .filter(({ edge }) => edge.source === d.key || edge.target === d.key);
    const linkList = edges.length
      ? '<h3>직접 연결된 관계</h3><div class="os-link-list">' +
        edges
          .map(
            ({ edge, i }) =>
              '<button type="button" data-edge-select="' +
              i +
              '"><b>' +
              Atlas.esc(edge.labelKo || edge.label || '관계') +
              '</b><small>' +
              Atlas.esc(Atlas.elementName(edge.source)) +
              ' → ' +
              Atlas.esc(Atlas.elementName(edge.target)) +
              '</small></button>'
          )
          .join('') +
        '</div>'
      : '';
    const drillTarget = Atlas.drillTargetFor(d, v);
    const relIds = [
      ...(e?.related || []),
      ...Atlas.matchingViews(d.key),
      ...(v.related || []),
    ].filter((id) => id !== drillTarget);
    html =
      '<span class="pill">' +
      Atlas.esc(e?.kindKo || e?.kind || '구성 요소') +
      '</span><h2>' +
      Atlas.esc(e?.name || d.key) +
      '</h2>' +
      (e ? Atlas.elementInfo(d.key) : '<p class="os-explanation">' + Atlas.esc(d.key) + '</p>') +
      linkList +
      Atlas.relatedClean(relIds) +
      Atlas.guideAccordion(v);
  } else if (d.type === 'edge') {
    const edge = v.edges?.[+d.key];
    if (edge) {
      const srcName = Atlas.elementName(edge.source);
      const dstName = Atlas.elementName(edge.target);
      html =
        '<span class="pill">' +
        Atlas.esc(edge.kind || '연결 관계') +
        ' · ' +
        Atlas.esc(v.id) +
        '</span><h2>' +
        Atlas.esc(edge.labelKo || edge.label || '관계') +
        '</h2><div class="relation"><div><small>출발</small><strong>' +
        Atlas.esc(srcName) +
        '</strong></div><div><small>도착</small><strong>' +
        Atlas.esc(dstName) +
        '</strong></div></div><p class="os-explanation">' +
        Atlas.esc(edge.explanation || '') +
        '</p><div class="os-link-list">' +
        '<button type="button" data-node-select="' +
        Atlas.esc(edge.source) +
        '"><b>출발 · ' +
        Atlas.esc(srcName) +
        '</b><small>' +
        Atlas.esc(Atlas.E[edge.source]?.short || '') +
        '</small></button>' +
        '<button type="button" data-node-select="' +
        Atlas.esc(edge.target) +
        '"><b>도착 · ' +
        Atlas.esc(dstName) +
        '</b><small>' +
        Atlas.esc(Atlas.E[edge.target]?.short || '') +
        '</small></button></div>' +
        Atlas.termsHtml(edge.explanation || '') +
        (edge.label && edge.label !== edge.labelKo
          ? '<p class="source-note">원문 표기: ' + Atlas.esc(edge.label) + '</p>'
          : '') +
        Atlas.relatedClean([
          Atlas.drillTargetFor({ type: 'node', key: edge.source }, v),
          Atlas.drillTargetFor({ type: 'node', key: edge.target }, v),
          ...(v.related || []),
        ]) +
        Atlas.guideAccordion(v);
    }
  } else if (d.type === 'actor') {
    const idx = +d.key;
    const p = Atlas.viewParticipants(v)[idx];
    const elKey =
      p?.element && Atlas.E[p.element]
        ? p.element
        : Object.keys(Atlas.E).find(
            (k) => Atlas.E[k].name?.toLowerCase() === (p?.label || '').toLowerCase()
          );
    const involvedSteps = (v.steps || [])
      .map((st, i) => ({ st, i }))
      .filter(({ st }) => st.from === idx || st.to === idx);
    const stepLinks = involvedSteps.length
      ? '<h3>관여하는 동작 단계</h3><div class="os-link-list">' +
        involvedSteps
          .map(
            ({ st, i }) =>
              '<button type="button" data-step-select="' +
              i +
              '"><b>' +
              (i + 1) +
              '단계 · ' +
              Atlas.esc(st.labelKo || st.label || '') +
              '</b><small>' +
              Atlas.esc(st.state || '') +
              '</small></button>'
          )
          .join('') +
        '</div>'
      : '';
    html =
      '<span class="pill">동작 참여자 · ' +
      Atlas.esc(v.id) +
      '</span><h2>' +
      Atlas.esc(p?.label || '참여자') +
      '</h2>' +
      (p?.explanation ? '<p class="os-explanation">' + Atlas.esc(p.explanation) + '</p>' : '') +
      (elKey
        ? Atlas.elementInfo(elKey)
        : !p?.explanation
          ? '<p class="os-explanation">' +
            Atlas.esc(p?.summary || (p?.label || '') + '의 역할은 관여 단계에서 확인할 수 있습니다.') +
            '</p>'
          : '') +
      stepLinks +
      Atlas.relatedClean([...(elKey ? Atlas.E[elKey]?.related || [] : []), ...(v.related || [])]) +
      Atlas.guideAccordion(v);
  } else if (d.type === 'step') {
    const idx = +d.key;
    const st = v.steps?.[idx];
    if (st) {
      const parts = Atlas.viewParticipants(v);
      const fromLabel = parts[+st.from]?.label || String(st.from);
      const toLabel = parts[+st.to]?.label || String(st.to);
      html =
        '<span class="pill">동작 단계 ' +
        (idx + 1) +
        ' / ' +
        v.steps.length +
        (st.kind ? ' · ' + Atlas.esc(st.kind) : '') +
        '</span><h2>' +
        Atlas.esc(st.labelKo || st.label || '') +
        '</h2><div class="relation"><div><small>출발</small><strong>' +
        Atlas.esc(fromLabel) +
        '</strong></div><div><small>도착</small><strong>' +
        Atlas.esc(toLabel) +
        '</strong></div></div>' +
        (st.state ? '<p class="os-location"><b>현재 상태</b> ' + Atlas.esc(st.state) + '</p>' : '') +
        '<p class="os-explanation">' +
        Atlas.esc(st.explanation || '') +
        '</p>' +
        (st.label && st.label !== st.labelKo
          ? '<p class="source-note">원문 호출: ' + Atlas.esc(st.label) + '</p>'
          : '') +
        Atlas.termsHtml((st.explanation || '') + ' ' + (st.state || '')) +
        Atlas.relatedClean(v.related || []) +
        Atlas.guideAccordion(v);
    }
  } else if (d.type === 'slot') {
    const found = Atlas.viewSlot(v, d.key);
    if (found) {
      const { col, slot } = found;
      const elKey = slot.element && Atlas.E[slot.element] ? slot.element : null;
      const routes = (v.routes || [])
        .map((rt, i) => ({ rt, i }))
        .filter(({ rt }) => rt.fromSlot === d.key || rt.toSlot === d.key);
      const routeLinks = routes.length
        ? '<h3>연결 경로</h3><div class="os-link-list">' +
          routes
            .map(({ rt, i }) => {
              const fromL = Atlas.viewSlot(v, rt.fromSlot)?.slot?.label || rt.fromSlot;
              const toL = Atlas.viewSlot(v, rt.toSlot)?.slot?.label || rt.toSlot;
              return (
                '<button type="button" data-route-select="' +
                i +
                '"><b>' +
                Atlas.esc(rt.label || '경로') +
                '</b><small>' +
                Atlas.esc(fromL) +
                ' → ' +
                Atlas.esc(toL) +
                '</small></button>'
              );
            })
            .join('') +
          '</div>'
        : '';
      const drillTarget = Atlas.drillTargetFor(d, v);
      let body = '';
      if (slot.explanation) {
        body += '<p class="os-explanation">' + Atlas.esc(slot.explanation) + '</p>';
        if (slot.location) {
          body += '<p class="os-location"><b>배치 위치 / 소속</b> ' + Atlas.esc(slot.location) + '</p>';
        }
        if (slot.contrast) {
          body += '<p class="os-contrast"><b>핵심 구분</b> ' + Atlas.esc(slot.contrast) + '</p>';
        }
        if (drillTarget) {
          body +=
            '<button type="button" class="primary" data-drill="' +
            Atlas.esc(drillTarget) +
            '">내부 구조 탐색 · ' +
            Atlas.esc(Atlas.viewTitle(drillTarget)) +
            ' ↗</button>';
        }
        body += Atlas.termsHtml((slot.explanation || '') + ' ' + (slot.contrast || ''));
      } else if (elKey) {
        body += Atlas.elementInfo(elKey, slot.location || col.title);
      } else {
        body +=
          '<p class="os-explanation">' +
          Atlas.esc(slot.sub || slot.label) +
          '</p><p class="os-location"><b>소속 영역</b> ' +
          Atlas.esc(col.title) +
          '</p>';
      }
      html =
        '<span class="pill">배치 슬롯 · ' +
        Atlas.esc(col.title) +
        '</span><h2>' +
        Atlas.esc(slot.label) +
        '</h2>' +
        (slot.sub ? '<p class="lead">' + Atlas.esc(slot.sub) + '</p>' : '') +
        body +
        routeLinks +
        Atlas.relatedClean([
          ...(slot.related || []),
          ...(elKey ? Atlas.E[elKey]?.related || [] : []),
          ...(v.related || []),
        ].filter((id) => id !== drillTarget)) +
        Atlas.guideAccordion(v);
    }
  } else if (d.type === 'route') {
    const rt = v.routes?.[+d.key];
    if (rt) {
      const fromS = Atlas.viewSlot(v, rt.fromSlot)?.slot?.label || rt.fromSlot;
      const toS = Atlas.viewSlot(v, rt.toSlot)?.slot?.label || rt.toSlot;
      const desc = rt.text || rt.explanation || '';
      html =
        '<span class="pill">배치 연결 경로 · ' +
        Atlas.esc(v.id) +
        '</span><h2>' +
        Atlas.esc(rt.label || '연결 경로') +
        '</h2><div class="relation"><div><small>출발</small><strong>' +
        Atlas.esc(fromS) +
        '</strong></div><div><small>도착</small><strong>' +
        Atlas.esc(toS) +
        '</strong></div></div><p class="os-explanation">' +
        Atlas.esc(desc) +
        '</p><div class="os-link-list">' +
        '<button type="button" data-slot-select="' +
        Atlas.esc(rt.fromSlot) +
        '"><b>출발 · ' +
        Atlas.esc(fromS) +
        '</b></button>' +
        '<button type="button" data-slot-select="' +
        Atlas.esc(rt.toSlot) +
        '"><b>도착 · ' +
        Atlas.esc(toS) +
        '</b></button></div>' +
        Atlas.termsHtml(desc) +
        Atlas.relatedClean([...(rt.related || []), ...(v.related || [])]) +
        Atlas.guideAccordion(v);
    }
  }

  if (!html) {
    html = '<span class="pill">' + Atlas.esc(v.id) + '</span><h2>' + Atlas.esc(v.title) + '</h2>' + Atlas.overviewBodyHtml(v);
  }

  container.innerHTML = html + (d ? Atlas.labPanel(v.id) : '') + Atlas.seqPager(v.id);
};

Atlas.openLab = (id) => {
  if (!Atlas.labByView[id]) return;
  const dlg = Atlas.$('modal');
  if (dlg?.open) dlg.close();

  const lab = Atlas.labByView[id];
  const st = Atlas.state;
  const resetFilter =
    (st.filter === 'portable' && !['로컬 셸', 'Linux·Docker'].includes(lab.env)) ||
    (st.filter === 'sim' && !lab.sim);
  if (resetFilter) {
    st.filter = 'all';
    document.querySelectorAll('#nav-filters button').forEach((b) => {
      const on = b.dataset.navFilter === 'all';
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }

  if (st.mode !== 'part') {
    st.mode = 'part';
    Atlas.$('by-part')?.classList.add('active');
    Atlas.$('by-type')?.classList.remove('active');
    Atlas.$('by-part')?.setAttribute('aria-pressed', 'true');
    Atlas.$('by-type')?.setAttribute('aria-pressed', 'false');
  }

  if (st.view?.id !== id) {
    Atlas.go(id);
  } else if (st.selected) {
    Atlas.select(null, true);
  } else {
    Atlas.renderNav();
  }

  if (Atlas.shell) {
    Atlas.shell.classList.remove('hide-detail', 'maximized');
    if (innerWidth <= 720) Atlas.shell.classList.add('hide-side');
  }
  Atlas.syncPanelAria();

  const panel = document.querySelector('.os-lab');
  if (panel) {
    panel.open = true;
    panel.querySelector('summary')?.focus();
    panel.scrollIntoView({ block: 'nearest' });
  }
};
