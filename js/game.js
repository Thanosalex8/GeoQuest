// GeoQuest: menu, rounds, scoring and results.
(() => {
  const $ = (id) => document.getElementById(id);
  const C = GEO.countries, byId = new Map(C.map((c) => [c.id, c]));
  const REGIONS = ['WORLD', 'EU', 'AS', 'AF', 'NA', 'SA', 'OC'];
  const MODES = ['find', 'name', 'capitals', 'flags', 'mix', 'one'];
  // What each difficulty sets. The player can change any of these afterwards.
  const LEVELS = {
    1: { tries: 3, hints: 99, timer: 1, lives: 5, choices: 4, mapTime: 45, pickTime: 30, points: 100 },
    2: { tries: 2, hints: 3, timer: 1, lives: 3, choices: 4, mapTime: 30, pickTime: 20, points: 150 },
    3: { tries: 1, hints: 0, timer: 1, lives: 3, choices: 6, mapTime: 20, pickTime: 12, points: 200 },
  };
  // Flags too alike to tell apart in one question.
  const TWINS = ['TD RO', 'ID MC', 'IE CI', 'NL LU', 'SN ML', 'AU NZ', 'SI SK', 'NO IS', 'VE EC', 'CO EC', 'CO VE', 'IN NE', 'RU SI', 'RU SK', 'HU BG', 'QA BH', 'ID PL', 'MC PL', 'GN ML', 'HT LI', 'SV NI', 'HN NI', 'SV HN'].map((s) => s.split(' '));

  // ---------- saved settings ----------
  const load = (key, fallback) => { try { return { ...fallback, ...JSON.parse(localStorage.getItem(key)) }; } catch { return { ...fallback }; } };
  const save = (key, val) => { try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* private mode: play on without saving */ } };
  const S = load('geoquest', {
    lang: 'el', theme: 'atlas', mode: 'find', region: 'WORLD', country: 'GR', level: 1, players: 1, names: ['', ''],
    len: 10, sfx: true, music: true, tries: 3, hints: 99, timer: 1, lives: 5,
  });
  const best = load('geoquest-best', {});
  const medals = load('geoquest-medals', { gold: 0, silver: 0, bronze: 0 });
  const keep = () => save('geoquest', S);
  const t = (k) => TEXT[S.lang][k];
  const nm = (c) => c[S.lang], capOf = (c) => c.cap[S.lang];

  // ---------- helpers ----------
  function h(tag, props = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, val] of Object.entries(props)) {
      if (k === 'class') e.className = val;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), val);
      else if (k in e && k !== 'list') e[k] = val;
      else e.setAttribute(k, val);
    }
    e.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
    return e;
  }
  const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const flagSrc = (id) => `assets/flags/${id.toLowerCase()}.svg`;
  const flag = (id, alt = '') => h('img', { src: flagSrc(id), alt });
  const inRegion = (r) => C.filter((c) => r === 'WORLD' || c.k === r);
  const fmt = (n) => Math.round(n).toLocaleString(S.lang === 'el' ? 'el-GR' : 'en-GB');

  const MEDAL = { gold: ['#f7c948', '#b97f0a'], silver: ['#d5dde5', '#7d8b99'], bronze: ['#dd9a62', '#8f5426'] };
  function medalSvg(kind, cls = '') {
    const [a, b] = MEDAL[kind], box = h('span');
    box.innerHTML = `<svg class="${cls}" viewBox="0 0 44 54" aria-hidden="true"><path d="M10 0h10l6 20H16zM34 0H24l-6 20h10z" fill="#c8323c"/><circle cx="22" cy="35" r="17" fill="${a}" stroke="${b}" stroke-width="3"/><path d="M22 24l3.3 7 7.7.9-5.7 5.2 1.5 7.600L22 41l-6.8 3.7 1.5-7.6-5.7-5.2 7.7-.9z" fill="${b}"/></svg>`;
    return box.firstChild;
  }

  // ---------- confetti, one shape per theme ----------
  const SHAPES = {
    star: '<path d="M12 1l3 8 8 .5-6.5 5 2.5 8.5-7-5-7 5 2.5-8.500L1 9.5 9 9z"/>',
    heart: '<path d="M12 21C-2 11 2 3 7 3c3 0 5 3 5 4.500C12 6 14 3 17 3c5 0 9 8-5 18z"/>',
    leaf: '<path d="M12 1c10 7 9 15 0 22C3 16 2 8 12 1z"/>',
    drop: '<circle cx="12" cy="12" r="9" fill="none" stroke-width="3"/><circle cx="9" cy="9" r="2"/>',
    coin: '<circle cx="12" cy="12" r="10"/><path d="M8 8l8 8M16 8l-8 8" stroke="#3a210c" stroke-width="2.5"/>',
    pixel: '<path d="M4 4h16v16H4z"/>',
    flake: '<path d="M12 1v22M2.5 6.500l19 11M2.5 17.500l19-11" stroke-width="3"/>',
  };
  function rain(n) {
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    const css = getComputedStyle(document.documentElement);
    const colours = ['--l0', '--l1', '--l3', '--l4', '--accent'].map((x) => css.getPropertyValue(x));
    for (let i = 0; i < n; i++) {
      const box = h('div');
      box.innerHTML = `<svg viewBox="0 0 24 24" fill="${colours[i % 5]}" stroke="${colours[i % 5]}">${SHAPES[THEMES[S.theme].shape]}</svg>`;
      const e = box.firstChild;
      e.style.left = Math.random() * 100 + '%';
      $('confetti').append(e);
      const spin = Math.random() * 720 - 360, drift = Math.random() * 160 - 80;
      e.animate([{ transform: 'translateY(-40px)' }, { transform: `translate(${drift}px, ${innerHeight + 40}px) rotate(${spin}deg)` }],
        { duration: 1600 + Math.random() * 1400, delay: Math.random() * 300, easing: 'cubic-bezier(.3,.1,.7,1)', fill: 'backwards' }).onfinish = () => e.remove();
    }
  }

  // ---------- language, theme, sound ----------
  function applySettings() {
    document.documentElement.lang = S.lang;
    document.documentElement.dataset.theme = S.theme;
    document.title = t('title');
    document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--sea').trim();
    for (const e of document.querySelectorAll('[data-t-label]')) { e.setAttribute('aria-label', t(e.dataset.tLabel)); e.title = t(e.dataset.tLabel); }
    $('btn-lang').textContent = t('langBtn');
    for (const [id, on] of [['btn-music', S.music], ['btn-sound', S.sfx]]) { $(id).classList.toggle('off', !on); $(id).setAttribute('aria-pressed', on); }
    Sound.set(S);
  }
  $('btn-music').onclick = () => { S.music = !S.music; keep(); applySettings(); Sound.startMusic(); };
  $('btn-sound').onclick = () => { S.sfx = !S.sfx; keep(); applySettings(); Sound.play('click'); };
  $('btn-lang').onclick = () => { S.lang = S.lang === 'el' ? 'en' : 'el'; keep(); applySettings(); redraw(); };
  let redraw = () => {};

  function screen(name) {
    document.body.className = name;
    $('menu').hidden = name !== 'in-menu';
    $('results').hidden = name !== 'in-results';
    $('ask').hidden = $('sheet').hidden = name !== 'playing';
  }

  // ---------- menu ----------
  const bestKey = () => [S.mode, S.mode === 'one' ? S.country : S.region, S.level, S.len].join('.');
  function options(name, list, current, onpick, cls = 'seg') {
    return h('div', { class: cls }, list.map(([value, label, extra]) => h('label', { class: 'opt' },
      h('input', { type: 'radio', name, value, checked: value === current, onchange: () => { onpick(value); Sound.play('click'); keep(); menuUpdate(); } }),
      extra ?? h('span', {}, label))));
  }
  let menuUpdate = () => {};

  function showMenu() {
    endTimer(); G = null;
    screen('in-menu');
    WorldMap.onTap = null; WorldMap.clear();
    redraw = showMenu;
    const wide = innerWidth >= 900;
    WorldMap.focus(S.country, 1, wide ? 1500 : 1000);

    const field = (label, ...body) => h('fieldset', {}, h('legend', {}, label), ...body);
    const themes = options('theme', Object.entries(THEMES).map(([id, th]) => [id, th[S.lang],
      h('span', { 'data-theme': id }, h('i', {}, [0, 1, 2, 3].map((n) => h('u', { style: `background:var(--l${n})` }))), h('b', {}, th[S.lang]))]),
      S.theme, (id) => { S.theme = id; Sound.setTune(THEMES[id].music); applySettings(); }, 'themes');

    const sorted = (k) => C.filter((c) => c.k === k).sort((a, b) => nm(a).localeCompare(nm(b), S.lang));
    const country = h('select', { 'aria-label': t('which'), onchange: (e) => { S.country = e.target.value; keep(); WorldMap.focus(S.country, 1, wide ? 1500 : 1000); menuUpdate(); } },
      REGIONS.slice(1).map((k) => h('optgroup', { label: t(k) }, sorted(k).map((c) => h('option', { value: c.id, selected: c.id === S.country }, nm(c))))));
    const whereField = field(t('where'), options('region', REGIONS.map((k) => [k, t(k)]), S.region, (k) => { S.region = k; }));
    const whichField = field(t('which'), country);

    const names = h('div', { class: 'two' }, [0, 1].map((i) => h('input', { type: 'text', maxLength: 14, value: S.names[i], placeholder: `${t('player')} ${i + 1}`, 'aria-label': `${t('player')} ${i + 1}`, oninput: (e) => { S.names[i] = e.target.value; keep(); } })));

    const rule = (key, label, list) => h('label', {}, t(label), h('select', { 'data-rule': key, onchange: (e) => { S[key] = +e.target.value; keep(); menuUpdate(); } },
      list.map(([v, l]) => h('option', { value: v }, l))));
    const rules = h('div', { class: 'rules' },
      rule('tries', 'r_tries', [[1, '1'], [2, '2'], [3, '3']]),
      rule('hints', 'r_hints', [[0, t('none')], [3, '3'], [99, t('unlimited')]]),
      rule('timer', 'r_timer', [[1, t('on')], [0, t('off')]]),
      rule('lives', 'r_lives', [[3, '3'], [5, '5'], [0, t('unlimited')]]),
      rule('len', 'r_len', [[10, '10'], [20, '20'], [30, '30']]));
    const bestLine = h('span', { class: 'best' });
    const setLevel = (n) => { S.level = n; for (const k of ['tries', 'hints', 'timer', 'lives']) S[k] = LEVELS[n][k]; };

    const total = medals.gold + medals.silver + medals.bronze;
    $('menu').replaceChildren(
      h('h1', {}, 'GeoQuest'), h('p', { class: 'lead' }, t('lead')),
      h('form', { class: 'card', onsubmit: (e) => { e.preventDefault(); startRound(); } },
        field(t('game'), options('mode', MODES.map((m) => [m, t('m_' + m)]), S.mode, (m) => { S.mode = m; })),
        whereField, whichField,
        field(t('level'), options('level', [1, 2, 3].map((n) => [n, t('l' + n)]), S.level, setLevel)),
        field(t('who'), options('players', [1, 2].map((n) => [n, t('p' + n)]), S.players, (n) => { S.players = n; }), names),
        h('details', {}, h('summary', {}, t('rules')), rules),
        field(t('design'), themes),
        h('div', { class: 'go' }, h('button', { class: 'cta', id: 'play' }, t('start')), bestLine,
          total > 0 && h('span', { class: 'medals' }, ['gold', 'silver', 'bronze'].map((m) => h('span', {}, medalSvg(m), String(medals[m]))))),
        h('p', { class: 'credits' }, t('credits'))));

    menuUpdate = () => {
      whereField.hidden = S.mode === 'one'; whichField.hidden = S.mode !== 'one'; names.hidden = S.players !== 2;
      for (const sel of rules.querySelectorAll('select')) sel.value = S[sel.dataset.rule];
      const b = best[bestKey()];
      bestLine.textContent = b ? `${t('best')}: ${fmt(b)}` : t('noBest');
    };
    menuUpdate();
  }

  // ---------- questions ----------
  // A question: { kind, id, options?, right? }. Kinds that end in a map tap have no options.
  const ON_MAP = ['find', 'capfind', 'flagfind'];
  const KINDS = { find: ['find'], name: ['name'], capitals: ['cap', 'cap', 'capc'], flags: ['flag', 'flag', 'flagpick'], mix: ['find', 'name', 'cap', 'capc', 'flag', 'flagpick', 'capfind', 'flagfind'] };

  function makeQuestion(kind, id, nChoices) {
    const c = byId.get(id), q = { kind, id };
    if (ON_MAP.includes(kind)) return q;
    if (kind === 'cont') { q.right = c.k; q.options = shuffle(REGIONS.slice(1)); return q; }
    const isFlag = kind.startsWith('flag');
    let right = c, pool = C.filter((o) => o.id !== id && (!kind.startsWith('cap') || o.cap));
    if (kind === 'nb') { right = byId.get(pick(c.nb)); pool = pool.filter((o) => !c.nb.includes(o.id)); }
    if (isFlag) pool = pool.filter((o) => !TWINS.some((p) => p.includes(id) && p.includes(o.id)));
    // Wrong answers come from nearby: same subregion on hard, same continent otherwise.
    const near = (o) => (S.level === 3 && o.sub === c.sub ? 0 : o.k === c.k ? 1 : 2) + (o.lv > Math.max(S.level, c.lv) ? 1 : 0);
    const wrong = shuffle(pool).sort((a, b) => near(a) - near(b)).slice(0, nChoices - 1);
    q.right = right.id; q.options = shuffle([right, ...wrong]).map((o) => o.id);
    return q;
  }

  function buildRound(onlyIds) {
    const L = LEVELS[S.level], count = S.len * S.players;
    if (S.mode === 'one' && !onlyIds) {
      const c = byId.get(S.country), qs = [['find', c.id], ['name', c.id], ['flag', c.id], ['flagpick', c.id], ['cont', c.id]];
      if (c.cap) qs.push(['cap', c.id], ['capc', c.id]);
      if (c.nb.length) qs.push(['nb', c.id]);
      for (const n of shuffle(c.nb)) qs.push(['find', n]);
      return shuffle(qs.slice(0, Math.min(qs.length, S.len * S.players))).map(([k, id]) => makeQuestion(k, id, L.choices));
    }
    const kinds = S.mode === 'one' ? ['find', 'flag'] : KINDS[S.mode];
    let pool = onlyIds ? onlyIds.map((id) => byId.get(id)) : inRegion(S.region).filter((c) => c.lv <= S.level);
    if (S.mode === 'capitals') pool = pool.filter((c) => c.cap);
    let ids = shuffle(pool);
    if (!onlyIds && S.level === 3) ids = [...ids.filter((c) => c.lv > 1), ...ids.filter((c) => c.lv === 1)];
    ids = ids.slice(0, count);
    if (S.players === 2 && ids.length % 2 && ids.length > 1) ids.pop();   // both get the same number of turns
    return shuffle(ids).map((c) => makeQuestion(pick(kinds.filter((k) => c.cap || !k.startsWith('cap'))), c.id, L.choices));
  }

  // ---------- a round ----------
  let G = null;
  function startRound(onlyIds) {
    Sound.setTune(THEMES[S.theme].music); Sound.startMusic(); Sound.play('click');
    G = {
      qs: buildRound(onlyIds), i: -1, practice: !!onlyIds, missed: [], who: 0,
      ps: Array.from({ length: S.players }, (_, i) => ({ name: S.names[i].trim() || `${t('player')} ${i + 1}`, score: 0, right: 0, asked: 0, streak: 0, lives: S.lives, hints: S.hints })),
    };
    screen('playing');
    WorldMap.setHome(S.mode === 'one' ? byId.get(S.country).k : S.region);
    redraw = () => { if (G) { drawHud(); if (G.state === 'ask') drawAsk(); else drawAnswer(); } };
    next();
  }
  const cur = () => G.qs[G.i], me = () => G.ps[G.who];
  const alive = (p) => S.lives === 0 || p.lives > 0;

  function next() {
    if (G.i + 1 >= G.qs.length || !G.ps.some(alive)) return showResults();
    G.i++;
    if (G.i > 0 && G.ps.length === 2) { const o = 1 - G.who; if (alive(G.ps[o])) G.who = o; }
    const L = LEVELS[S.level], map = ON_MAP.includes(cur().kind);
    Object.assign(G, { state: 'ask', used: 0, helped: 0, gone: [], wrong: [], note: null, tries: map ? S.tries : Math.min(2, S.tries) });
    me().asked++;
    WorldMap.clear();
    WorldMap.onTap = map ? tapped : null;
    drawHud(); drawAsk();
    if (map) WorldMap.showHome();
    else if (cur().kind === 'name') { WorldMap.mark(cur().id, 'hi'); WorldMap.focus(cur().id, 3, 520); }
    else if (cur().kind === 'cap' || cur().kind === 'nb' || cur().kind === 'cont') { WorldMap.mark(cur().id, 'hi'); WorldMap.focus(cur().id, 3, 420); }
    else WorldMap.showHome();
    startTimer(map ? L.mapTime : L.pickTime);
  }

  function drawHud() {
    $('players').replaceChildren(...G.ps.map((p, i) => h('div', { class: 'player' + (i === G.who ? ' on' : '') },
      G.ps.length === 2 && h('span', {}, p.name),
      h('b', {}, fmt(p.score)),
      S.lives > 0 && h('i', { class: 'hearts', role: 'img', 'aria-label': `${t('r_lives')}: ${p.lives}` }, G.ps.length === 2 ? `♥${p.lives}` : '♥'.repeat(p.lives) + '♡'.repeat(S.lives - p.lives)))));
    $('progress').textContent = `${G.i + 1}/${G.qs.length}`;
  }

  function drawAsk() {
    const q = cur(), c = byId.get(q.id), map = ON_MAP.includes(q.kind);
    const label = t('q_' + q.kind);
    const main = { find: () => nm(c), name: () => t('look'), cap: () => nm(c), capc: () => capOf(c), capfind: () => capOf(c), flag: () => null, flagpick: () => nm(c), flagfind: () => t('q_flagfind2'), nb: () => nm(c), cont: () => nm(c) }[q.kind]();
    const left = me().hints, canHint = left > 0 && G.helped < 2;
    $('ask').replaceChildren(...[
      (q.kind === 'flag' || q.kind === 'flagfind') && flag(q.id, t('flag')),
      h('div', { class: 'q-text' },
        h('p', { class: 'q-label' }, G.ps.length === 2 ? `${t('turn')}: ${me().name}. ${label}` : label),
        main && h('p', { class: 'q-main display' }, main)),
      h('div', { class: 'q-side' },
        G.tries > 1 && h('span', { class: 'tries', role: 'img', 'aria-label': `${G.tries - G.used}/${G.tries}` }, Array.from({ length: G.tries }, (_, i) => h('i', { class: i < G.used ? 'used' : '' }))),
        S.hints > 0 && h('button', { class: 'hint-btn', id: 'hint', disabled: !canHint, onclick: hint }, t('hint') + (S.hints < 99 ? ` (${left})` : ''))),
    ].filter(Boolean));

    if (map) return void $('sheet').replaceChildren(h('p', { class: 'note' }, ...(G.note ? G.note() : [t('tapMap')])));
    const text = (id) => (q.kind === 'cont' ? t(id) : q.kind === 'cap' ? capOf(byId.get(id)) : nm(byId.get(id)));
    $('sheet').replaceChildren(h('div', { class: `choices n${q.options.length}` }, q.options.map((id, i) =>
      h('button', { class: 'choice' + (G.wrong.includes(id) ? ' wrong' : G.gone.includes(id) ? ' gone' : ''), disabled: G.wrong.includes(id) || G.gone.includes(id), onclick: () => answer(id) },
        q.kind === 'flagpick' ? flag(id, `${t('flag')} ${i + 1}`) : text(id)))));
  }

  function hint() {
    if (G.state !== 'ask' || G.helped >= 2 || me().hints <= 0) return;
    const q = cur(), c = byId.get(q.id);
    G.helped++; if (S.hints < 99) me().hints--;
    Sound.play('hint');
    if (ON_MAP.includes(q.kind)) {
      if (G.helped === 1) { WorldMap.hintArea(q.id); G.note = () => [t('h_area')]; } else {
        const dist = (o) => WorldMap.bearing(q.id, o.id).km;
        const near = C.filter((o) => o.id !== q.id && !G.wrong.includes(o.id)).sort((a, b) => dist(a) - dist(b)).slice(0, 5);
        for (const o of [c, ...shuffle(near).slice(0, 2)]) WorldMap.mark(o.id, 'maybe');
        G.note = () => [t('h_three')];
      }
    } else {
      const open = q.options.filter((id) => id !== q.right && !G.gone.includes(id) && !G.wrong.includes(id));
      G.gone.push(...shuffle(open).slice(0, Math.max(1, Math.ceil((open.length - 1) / 2))).slice(0, open.length - 1));
    }
    drawAsk();
  }

  function tapped(id) {
    if (!G || G.state !== 'ask') return;
    if (id === 'OTHER') { G.note = () => [t('notIn')]; return drawAsk(); }
    if (G.wrong.includes(id)) return;
    answer(id);
  }

  function answer(id) {
    if (G.state !== 'ask') return;
    const q = cur(), map = ON_MAP.includes(q.kind);
    if (id === (map ? q.id : q.right)) return finish(true, id);
    G.wrong.push(id); G.used++;
    if (map) WorldMap.mark(id, 'bad');
    if (G.used >= G.tries) return finish(false, id);
    Sound.play('miss');
    if (map) {
      const b = WorldMap.bearing(id, q.id);
      G.note = () => [`${t('youTapped')}: `, h('b', {}, nm(byId.get(id))), '. ',
        S.hints > 0 ? `${t('goTo')} ${t('dirs')[b.dir]}, ${fmt(Math.round(b.km / 100) * 100 || 50)} ${t('km')}.` : t('again1')];
    }
    drawAsk();
  }

  function finish(ok, given) {
    const q = cur(), p = me(), L = LEVELS[S.level], leftOver = endTimer();
    G.state = 'answer'; G.ok = ok; G.given = given; G.gain = 0;
    WorldMap.onTap = null;
    if (ok) {
      p.right++; p.streak++;
      const speed = S.timer && G.used === 0 ? leftOver * 0.5 : 0;
      G.gain = Math.round((L.points * ([1, 0.6, 0.3][G.used]) * 0.7 ** G.helped * (1 + speed) + 10 * Math.min(p.streak - 1, 5)) / 5) * 5;
      p.score += G.gain;
      G.praise = Math.floor(Math.random() * 4);
      Sound.play('good'); rain(14);
    } else {
      p.streak = 0; if (S.lives > 0) p.lives--;
      if (!G.missed.includes(q.id)) G.missed.push(q.id);
      Sound.play('bad');
    }
    WorldMap.clear();
    if (!ok && ON_MAP.includes(q.kind) && given) WorldMap.mark(given, 'bad');
    WorldMap.mark(q.id, 'good');
    drawHud(); drawAnswer();
    if (!ok || !ON_MAP.includes(q.kind)) WorldMap.focus(q.id, 3, 360);
  }

  function drawAnswer() {
    const q = cur(), c = byId.get(q.id), last = G.i + 1 >= G.qs.length || !G.ps.some(alive);
    const verdict = G.ok ? `${t('ok')[G.praise]} +${G.gain} ${t('points')}` : G.given ? t('no') : t('late');
    const said = !G.ok && G.given && (q.kind === 'cont' ? t(G.given) : q.kind === 'cap' ? capOf(byId.get(G.given)) : nm(byId.get(G.given)));
    // Neighbour and continent questions: say the answer itself, not only the country.
    const extra = q.kind === 'nb' ? nm(byId.get(q.right)) : q.kind === 'cont' ? t(q.right) : null;
    $('ask').hidden = true;
    $('sheet').replaceChildren(h('div', { class: 'answer' },
      flag(c.id, ''),
      h('div', {},
        h('div', { class: 'verdict ' + (G.ok ? 'ok' : 'no') }, verdict),
        h('h2', {}, extra ? `${nm(c)}: ${extra}` : nm(c)),
        c.cap && h('div', {}, `${t('capital')}: ${capOf(c)}`)),
      h('p', {}, said && h('span', { class: 'best' }, `${t(ON_MAP.includes(q.kind) ? 'youTapped' : 'youSaid')}: ${said}. `), FACTS[c.id][S.lang === 'el' ? 0 : 1]),
      h('button', { class: 'cta', id: 'next', onclick: () => { Sound.play('click'); $('ask').hidden = false; next(); } }, last ? t('finish') : t('next'))));
    $('next').focus({ preventScroll: true });
  }

  // ---------- timer ----------
  let T = null;
  function startTimer(seconds) {
    endTimer();
    $('timer').hidden = !S.timer;
    if (!S.timer) return;
    T = { left: seconds, total: seconds, at: performance.now(), tick: 5 };
    T.id = setInterval(() => {
      const now = performance.now();
      if (!document.hidden) T.left -= (now - T.at) / 1000;   // the clock stops while the page is hidden
      T.at = now;
      $('timer').firstElementChild.style.transform = `scaleX(${Math.max(0, T.left / T.total)})`;
      $('timer').classList.toggle('low', T.left < 5);
      if (T.left < T.tick && T.tick > 0) { T.tick--; Sound.play('tick'); }
      if (T.left <= 0) { G.used++; finish(false, null); }
    }, 100);
  }
  function endTimer() {
    if (!T) return 0;
    clearInterval(T.id);
    const share = Math.max(0, T.left / T.total);
    T = null;
    return share;
  }

  // ---------- results ----------
  function showResults() {
    endTimer();
    const two = G.ps.length === 2, p = G.ps[0], share = p.right / G.qs.length;
    const medal = two || G.practice ? null : share >= 0.9 ? 'gold' : share >= 0.7 ? 'silver' : share >= 0.5 ? 'bronze' : null;
    let record = false;
    if (!two && !G.practice) {
      if (p.score > (best[bestKey()] || 0)) { best[bestKey()] = p.score; save('geoquest-best', best); record = true; }
      if (medal) { medals[medal]++; save('geoquest-medals', medals); }
    }
    const good = medal || two;
    Sound.play(good ? 'win' : 'end'); if (good) rain(60);
    drawResults(two, p, medal, record);
    redraw = () => drawResults(two, p, medal, record);
  }
  function drawResults(two, p, medal, record) {
    screen('in-results');
    WorldMap.clear(); WorldMap.onTap = null; WorldMap.showHome();
    const out = !G.ps.some(alive);
    const [a, b] = G.ps, tie = two && a.score === b.score;
    $('results').replaceChildren(h('div', { class: 'card' },
      medal && medalSvg(medal, 'big'),
      h('h1', {}, two ? (tie ? t('tie') : `${t('wins')} ${(a.score > b.score ? a : b).name}`) : medal ? t(medal) : out ? t('over') : t('done')),
      two
        ? h('div', { class: 'versus' }, G.ps.map((x) => h('div', { class: !tie && x.score === Math.max(a.score, b.score) ? 'won' : '' }, h('b', {}, x.name), h('div', { class: 'score', style: 'border:0;padding:0' }, fmt(x.score)), `${x.right} ${t('of')} ${x.asked} ${t('right')}`)))
        : [h('div', { class: 'score' }, fmt(p.score)),
          h('p', {}, `${p.right} ${t('of')} ${G.qs.length} ${t('right')}. `, record ? h('b', {}, t('record')) : best[bestKey()] && !G.practice ? `${t('best')}: ${fmt(best[bestKey()])}` : '')],
      G.missed.length > 0 && [h('h2', { style: 'font-size:18px;margin-top:18px' }, t('learn')),
        h('ul', { class: 'missed' }, G.missed.map((id) => { const c = byId.get(id); return h('li', {}, flag(id), h('span', {}, h('b', {}, nm(c)), c.cap ? `, ${capOf(c)}` : '')); }))],
      h('div', { class: 'row' },
        h('button', { class: 'cta', id: 'again', onclick: () => startRound() }, t('replay')),
        G.missed.length > 0 && h('button', { class: 'cta ghost', id: 'mistakes', onclick: () => startRound(G.missed) }, t('mistakes')),
        h('button', { class: 'cta ghost', id: 'to-menu', onclick: showMenu }, t('menu')))));
    $('results').scrollTop = 0;
  }

  // ---------- keyboard ----------
  document.addEventListener('keydown', (e) => {
    if (!G || !document.body.classList.contains('playing') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (G.state === 'ask' && /^[1-6]$/.test(e.key)) document.querySelectorAll('.choice')[e.key - 1]?.click();
    else if (e.key === 'Escape') showMenu();
  });
  $('quit').onclick = showMenu;

  applySettings();
  showMenu();
})();
