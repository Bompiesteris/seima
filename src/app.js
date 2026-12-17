import { createDb, isDemo, normalizeCode } from './db.js';
import {
  esc, COLORS, today, addDays, parseIso, iso, niceDate, nextRepeat, REPEAT_LABEL,
  MONTHS, WD_SHORT, CATEGORIES, CAT_LABEL, guessCategory, parseItem
} from './util.js';

const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');

const S = {
  db: null,
  code: localStorage.getItem('family-code') || '',
  tab: localStorage.getItem('tab') || 'tasks',
  taskFilter: 'all',
  showDone: false,
  calMonth: today().slice(0, 7),
  calDay: today(),
  family: null, members: [], tasks: [], shopping: [], events: [], frequent: {},
  loaded: false,
  unsub: null
};

// ================= Bendri =================
const memberMap = () => Object.fromEntries(S.members.map((m) => [m.id, m]));
const me = () => S.members.find((m) => m.id === S.db.uid);
function who(uid, { short = false } = {}) {
  const m = memberMap()[uid];
  if (!m) return `<span class="who"><i class="dot" style="background:#999"></i>${short ? '' : '—'}</span>`;
  return `<span class="who"><i class="dot" style="background:${m.color}"></i>${short ? '' : esc(m.name)}</span>`;
}
function avatar(m, size = 34) {
  if (!m) return '';
  return `<span class="avatar" style="background:${m.color};width:${size}px;height:${size}px;font-size:${size * 0.45}px">${esc((m.name || '?').charAt(0).toUpperCase())}</span>`;
}

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 2200);
}

function openSheet(title, body, onMount) {
  closeSheet();
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet-bg" data-close></div>
    <div class="sheet" role="dialog" aria-label="${esc(title)}">
      <div class="sheet-grip"></div>
      <div class="sheet-head"><h2>${esc(title)}</h2><button class="icon-btn" data-close aria-label="Uždaryti">✕</button></div>
      <div class="sheet-body">${body}</div>
    </div>`;
  document.body.appendChild(wrap);
  wrap.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeSheet(); });
  requestAnimationFrame(() => wrap.classList.add('open'));
  onMount && onMount(wrap.querySelector('.sheet'));
}
function closeSheet() {
  const w = $('.sheet-wrap');
  if (!w) return;
  w.classList.remove('open');
  setTimeout(() => w.remove(), 250);
}

function colorPicker(selected) {
  return `<div class="colors">${COLORS.map((c) => `<label class="color"><input type="radio" name="color" value="${c}" ${c === selected ? 'checked' : ''}><span style="background:${c}"></span></label>`).join('')}</div>`;
}

const fail = (e) => { console.error(e); toast('Klaida: ' + (e.message || e)); };

// ================= Prisijungimas =================
function renderWelcome(prefillCode = '') {
  app.innerHTML = `
  <div class="welcome">
    <img src="icons/icon-192.png" class="logo" alt="">
    <h1>Šeima</h1>
    <p class="muted">Bendras darbų, pirkinių ir planų sąrašas visai šeimai</p>
    ${isDemo ? '<p class="demo-note">DEMO režimas: Firebase dar neprijungtas, duomenys saugomi tik šiame įrenginyje.</p>' : ''}
    <div class="seg">
      <button class="${prefillCode ? '' : 'on'}" data-w="create">Sukurti šeimą</button>
      <button class="${prefillCode ? 'on' : ''}" data-w="join">Prisijungti su kodu</button>
    </div>
    <form id="wform" class="card form">
      <div id="w-join" ${prefillCode ? '' : 'hidden'}>
        <label>Šeimos kodas<input name="code" placeholder="ABCD-1234" autocapitalize="characters" autocomplete="off" value="${esc(prefillCode)}"></label>
      </div>
      <div id="w-create" ${prefillCode ? 'hidden' : ''}>
        <label>Šeimos pavadinimas<input name="fname" placeholder="pvz. Kazlauskų šeima"></label>
      </div>
      <label>Tavo vardas<input name="name" required placeholder="pvz. Tadas" autocomplete="given-name"></label>
      <label>Tavo spalva</label>
      ${colorPicker(COLORS[0])}
      <button class="btn primary" type="submit">${prefillCode ? 'Prisijungti' : 'Sukurti'}</button>
    </form>
  </div>`;
  let mode = prefillCode ? 'join' : 'create';
  app.querySelectorAll('[data-w]').forEach((b) => b.onclick = () => {
    mode = b.dataset.w;
    app.querySelectorAll('[data-w]').forEach((x) => x.classList.toggle('on', x === b));
    $('#w-join').hidden = mode !== 'join';
    $('#w-create').hidden = mode !== 'create';
    $('#wform button[type=submit]').textContent = mode === 'join' ? 'Prisijungti' : 'Sukurti';
  });
  $('#wform').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const member = { name: f.get('name').trim(), color: f.get('color') };
    if (!member.name) return;
    const btn = e.target.querySelector('button[type=submit]');
    btn.disabled = true; btn.textContent = 'Palaukite…';
    try {
      let code;
      if (mode === 'create') {
        code = await S.db.createFamily(f.get('fname').trim() || 'Mūsų šeima', member);
      } else {
        code = normalizeCode(f.get('code'));
        const ok = await S.db.joinFamily(code, member);
        if (!ok) { toast('Tokio šeimos kodo nėra'); btn.disabled = false; btn.textContent = 'Prisijungti'; return; }
      }
      enterFamily(code);
      if (mode === 'create') setTimeout(openSettings, 400);
    } catch (err) { fail(err); btn.disabled = false; btn.textContent = mode === 'join' ? 'Prisijungti' : 'Sukurti'; }
  };
}

function enterFamily(code) {
  S.code = code;
  localStorage.setItem('family-code', code);
  history.replaceState(null, '', location.pathname);
  S.loaded = false;
  renderShell();
  S.unsub && S.unsub();
  S.unsub = S.db.subscribe(code, (k, v) => {
    if (k === 'family') S.family = v; else S[k] = v || (k === 'frequent' ? {} : []);
    S.loaded = true;
    scheduleRender();
  }, (err) => {
    console.error(err);
    if (err.code === 'permission-denied') {
      leaveLocal();
      toast('Neturite prieigos prie šios šeimos');
    }
  });
}

function leaveLocal() {
  S.unsub && S.unsub(); S.unsub = null;
  localStorage.removeItem('family-code');
  S.code = ''; S.members = []; S.tasks = []; S.shopping = []; S.events = [];
  renderWelcome();
}

// ================= Karkasas =================
const TABS = [
  ['tasks', '✅', 'Darbai'],
  ['shop', '🛒', 'Pirkiniai'],
  ['plans', '📅', 'Planai']
];

function renderShell() {
  app.innerHTML = `
  <header class="top">
    <h1 id="title"></h1>
    <button class="icon-btn" id="me-btn" aria-label="Nustatymai"></button>
  </header>
  ${isDemo ? '<div class="demo-bar">DEMO režimas: duomenys tik šiame įrenginyje</div>' : ''}
  <div id="install"></div>
  <main id="main">
    <section id="view-tasks" class="view"></section>
    <section id="view-shop" class="view">
      <form id="shop-add" class="quick-add" autocomplete="off">
        <input id="shop-input" placeholder="Pridėti prekę… (pvz. pienas 2)" enterkeyhint="done">
        <button class="btn primary round" aria-label="Pridėti">＋</button>
      </form>
      <div id="shop-sugg"></div>
      <div id="shop-list"></div>
    </section>
    <section id="view-plans" class="view"></section>
  </main>
  <button class="fab" id="fab" aria-label="Pridėti">＋</button>
  <nav class="tabbar">
    ${TABS.map(([k, ic, l]) => `<button data-tab="${k}"><span class="ti"><span class="te">${ic}</span><b class="badge" id="badge-${k}"></b></span><span>${l}</span></button>`).join('')}
  </nav>`;
  app.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => setTab(b.dataset.tab));
  $('#me-btn').onclick = openSettings;
  $('#fab').onclick = () => S.tab === 'tasks' ? openTask() : S.tab === 'plans' ? openEvent() : $('#shop-input').focus();
  $('#shop-add').onsubmit = (e) => { e.preventDefault(); addShopItem($('#shop-input').value); };
  renderInstall();
  setTab(S.tab);
}

function setTab(t) {
  S.tab = t; localStorage.setItem('tab', t);
  app.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
  app.querySelectorAll('.view').forEach((v) => v.classList.toggle('on', v.id === 'view-' + t));
  $('#fab').hidden = t === 'shop';
  render();
  $('#main').scrollTop = 0;
}

let rq = 0;
function scheduleRender() { cancelAnimationFrame(rq); rq = requestAnimationFrame(render); }

function render() {
  if (!S.code || !$('#main')) return;
  $('#title').textContent = TABS.find((t) => t[0] === S.tab)[2];
  $('#me-btn').innerHTML = avatar(me()) || '⚙️';
  const openTasks = S.tasks.filter((t) => !t.done).length;
  const openShop = S.shopping.filter((s) => !s.bought).length;
  $('#badge-tasks').textContent = openTasks || '';
  $('#badge-shop').textContent = openShop || '';
  const todayEvents = S.events.filter((e) => onDay(e, today())).length;
  $('#badge-plans').textContent = todayEvents || '';
  if (!S.loaded) { $('#view-' + S.tab).insertAdjacentHTML('beforeend', ''); }
  if (S.tab === 'tasks') renderTasks();
  else if (S.tab === 'shop') renderShop();
  else renderPlans();
}

// ================= Darbai =================
function renderTasks() {
  const uid = S.db.uid, t = today();
  let list = S.tasks.filter((x) => !x.done);
  if (S.taskFilter === 'mine') list = list.filter((x) => x.assignee === uid);
  list.sort((a, b) => (a.due || '9999') .localeCompare(b.due || '9999') || a.createdAt - b.createdAt);
  const done = S.tasks.filter((x) => x.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));

  const row = (x) => {
    const late = !x.done && x.due && x.due < t;
    const meta = [];
    meta.push(x.assignee ? who(x.assignee) : '<span class="who any">👥 Bet kas</span>');
    if (x.due) meta.push(`<span class="${late ? 'late' : x.due === t ? 'soon' : ''}">${late ? '⚠️ ' : ''}${niceDate(x.due)}</span>`);
    if (x.repeat) meta.push(`<span>🔁 ${REPEAT_LABEL[x.repeat]}</span>`);
    if (x.done) meta.push(`<span>✔ ${esc(memberMap()[x.doneBy]?.name || '')}</span>`);
    return `<li class="item ${x.done ? 'done' : ''}">
      <button class="check ${x.done ? 'on' : ''}" data-act="toggle-task" data-id="${x.id}" aria-label="Pažymėti"></button>
      <div class="item-main" data-act="edit-task" data-id="${x.id}">
        <div class="item-title">${esc(x.title)}</div>
        <div class="item-meta">${meta.join('<span class="sep">·</span>')}</div>
        ${x.note ? `<div class="item-note">${esc(x.note)}</div>` : ''}
      </div>
    </li>`;
  };

  $('#view-tasks').innerHTML = `
    <div class="chips">
      ${[['all', 'Visi'], ['mine', 'Mano']].map(([k, l]) => `<button class="chip ${S.taskFilter === k ? 'on' : ''}" data-act="filter" data-f="${k}">${l}</button>`).join('')}
    </div>
    ${list.length ? `<ul class="list">${list.map(row).join('')}</ul>` :
      `<div class="empty">${S.loaded ? '🎉<br>Visi darbai atlikti!' : 'Kraunama…'}</div>`}
    ${done.length ? `
      <button class="section-toggle" data-act="show-done">✔ Atlikta (${done.length}) ${S.showDone ? '▴' : '▾'}</button>
      ${S.showDone ? `<ul class="list">${done.map(row).join('')}</ul>
        <button class="btn ghost small" data-act="clear-done">Ištrinti atliktus</button>` : ''}` : ''}`;
}

function openTask(id) {
  const x = id ? S.tasks.find((t) => t.id === id) : null;
  openSheet(x ? 'Redaguoti darbą' : 'Naujas darbas', `
    <form class="form" id="tform">
      <label>Ką reikia padaryti?<input name="title" required value="${esc(x?.title || '')}" placeholder="pvz. Išnešti šiukšles"></label>
      <label>Kas atliks?
        <select name="assignee">
          <option value="">👥 Bet kas</option>
          ${S.members.map((m) => `<option value="${m.id}" ${x?.assignee === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}
        </select></label>
      <div class="row2">
        <label>Iki kada<input type="date" name="due" value="${esc(x?.due || '')}"></label>
        <label>Kartojasi
          <select name="repeat">${Object.entries(REPEAT_LABEL).map(([k, l]) => `<option value="${k}" ${(x?.repeat || '') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      <div class="quick-dates">
        <button type="button" class="chip" data-d="${today()}">Šiandien</button>
        <button type="button" class="chip" data-d="${addDays(today(), 1)}">Rytoj</button>
        <button type="button" class="chip" data-d="${nextWeekday(6)}">Šeštadienį</button>
        <button type="button" class="chip" data-d="">Be datos</button>
      </div>
      <label>Pastaba<textarea name="note" rows="2" placeholder="Nebūtina">${esc(x?.note || '')}</textarea></label>
      ${x ? `<p class="muted small">Įrašė ${who(x.createdBy)}</p>` : ''}
      <button class="btn primary" type="submit">${x ? 'Išsaugoti' : 'Pridėti'}</button>
      ${x ? `<button class="btn danger" type="button" id="del">Ištrinti</button>` : ''}
    </form>`, (sh) => {
    const f = $('#tform', sh);
    if (!x) setTimeout(() => f.title.focus(), 300);
    sh.querySelectorAll('[data-d]').forEach((b) => b.onclick = () => { f.due.value = b.dataset.d; });
    f.onsubmit = (e) => {
      e.preventDefault();
      const data = { title: f.title.value.trim(), assignee: f.assignee.value || null, due: f.due.value || null, repeat: f.repeat.value, note: f.note.value.trim() };
      if (!data.title) return;
      (x ? S.db.update(S.code, 'tasks', x.id, data) : S.db.add(S.code, 'tasks', { ...data, done: false })).catch(fail);
      closeSheet();
    };
    const del = $('#del', sh);
    del && (del.onclick = () => { if (confirm('Ištrinti šį darbą?')) { S.db.remove(S.code, 'tasks', x.id).catch(fail); closeSheet(); } });
  });
}

function nextWeekday(wd) { const d = new Date(); const diff = (wd - d.getDay() + 7) % 7 || 7; d.setDate(d.getDate() + diff); return iso(d); }

function toggleTask(id) {
  const x = S.tasks.find((t) => t.id === id);
  if (!x) return;
  if (!x.done && x.repeat) {
    const n = nextRepeat(x.due, x.repeat);
    S.db.update(S.code, 'tasks', id, { due: n, lastDoneBy: S.db.uid, lastDoneAt: Date.now() }).catch(fail);
    toast('Atlikta! Kitą kartą: ' + niceDate(n, false));
  } else {
    S.db.update(S.code, 'tasks', id, x.done ? { done: false, doneBy: null, doneAt: null } : { done: true, doneBy: S.db.uid, doneAt: Date.now() }).catch(fail);
  }
}

// ================= Pirkiniai =================
function addShopItem(text) {
  if (!text.trim()) return;
  const { name, qty } = parseItem(text);
  S.db.add(S.code, 'shopping', { name, qty, category: guessCategory(name), bought: false }).catch(fail);
  S.db.bumpFrequent(S.code, name)?.catch?.(() => {});
  $('#shop-input').value = '';
}

function renderShop() {
  const open = S.shopping.filter((s) => !s.bought);
  const bought = S.shopping.filter((s) => s.bought).sort((a, b) => (b.boughtAt || 0) - (a.boughtAt || 0));
  const inList = new Set(open.map((s) => s.name.toLowerCase()));
  const sugg = Object.entries(S.frequent || {}).filter(([k, n]) => n > 0 && !inList.has(k)).sort((a, b) => b[1] - a[1]).slice(0, 8);
  $('#shop-sugg').innerHTML = sugg.length ? `<div class="chips scroll">${sugg.map(([k]) => `<button class="chip" data-act="sugg" data-name="${esc(k)}">＋ ${esc(k)}</button>`).join('')}</div>` : '';

  const row = (s) => `<li class="item ${s.bought ? 'done' : ''}">
      <button class="check ${s.bought ? 'on' : ''}" data-act="toggle-shop" data-id="${s.id}" aria-label="Nupirkta"></button>
      <div class="item-main" data-act="edit-shop" data-id="${s.id}">
        <div class="item-title">${esc(s.name)} ${s.qty ? `<span class="qty">${esc(s.qty)}</span>` : ''}</div>
      </div>
      ${who(s.createdBy, { short: true })}
    </li>`;

  let html = '';
  for (const [k, label] of CATEGORIES) {
    const items = open.filter((s) => (s.category || 'other') === k).sort((a, b) => a.createdAt - b.createdAt);
    if (items.length) html += `<h3 class="group">${label}</h3><ul class="list">${items.map(row).join('')}</ul>`;
  }
  if (!open.length) html = `<div class="empty">${S.loaded ? '🛒<br>Pirkinių sąrašas tuščias' : 'Kraunama…'}</div>`;
  if (bought.length) {
    html += `<div class="bought-head"><span>✔ Nupirkta (${bought.length})</span><button class="btn ghost small" data-act="clear-bought">Išvalyti</button></div>
      <ul class="list">${bought.slice(0, 30).map(row).join('')}</ul>`;
  }
  $('#shop-list').innerHTML = html;
}

function openShop(id) {
  const x = S.shopping.find((s) => s.id === id);
  if (!x) return;
  openSheet('Prekė', `
    <form class="form" id="sform">
      <label>Pavadinimas<input name="name" required value="${esc(x.name)}"></label>
      <label>Kiekis<input name="qty" value="${esc(x.qty || '')}" placeholder="pvz. 2 vnt."></label>
      <label>Skyrius<select name="category">${CATEGORIES.map(([k, l]) => `<option value="${k}" ${x.category === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <p class="muted small">Įrašė ${who(x.createdBy)}</p>
      <button class="btn primary" type="submit">Išsaugoti</button>
      <button class="btn danger" type="button" id="del">Ištrinti</button>
    </form>`, (sh) => {
    const f = $('#sform', sh);
    f.onsubmit = (e) => {
      e.preventDefault();
      S.db.update(S.code, 'shopping', id, { name: f.name.value.trim(), qty: f.qty.value.trim(), category: f.category.value }).catch(fail);
      closeSheet();
    };
    $('#del', sh).onclick = () => { S.db.remove(S.code, 'shopping', id).catch(fail); closeSheet(); };
  });
}

// ================= Planai =================
const onDay = (e, d) => e.date <= d && d <= (e.endDate || e.date);

function renderPlans() {
  const [y, m] = S.calMonth.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const startOffset = (first.getDay() + 6) % 7;
  const daysIn = new Date(y, m, 0).getDate();
  const t = today();
  let cells = '';
  for (let i = 0; i < startOffset; i++) cells += '<span></span>';
  for (let d = 1; d <= daysIn; d++) {
    const ds = iso(new Date(y, m - 1, d));
    const evs = S.events.filter((e) => onDay(e, ds));
    const dots = evs.slice(0, 3).map((e) => `<i style="background:${memberMap()[e.createdBy]?.color || '#999'}"></i>`).join('');
    cells += `<button class="day ${ds === t ? 'today' : ''} ${ds === S.calDay ? 'sel' : ''}" data-act="day" data-d="${ds}">${d}<span class="dots">${dots}</span></button>`;
  }

  const ev = (e) => {
    const parts = e.participants?.length ? e.participants.map((p) => who(p)).join(' ') : '<span class="who any">👥 Visa šeima</span>';
    const when = [e.time, e.endDate && e.endDate !== e.date ? `iki ${niceDate(e.endDate, false)}` : ''].filter(Boolean).join(' · ');
    return `<li class="event" data-act="edit-event" data-id="${e.id}" style="--c:${memberMap()[e.createdBy]?.color || '#999'}">
      <div class="item-title">${esc(e.title)}</div>
      ${when ? `<div class="item-meta">🕒 ${esc(when)}</div>` : ''}
      <div class="item-meta">${parts}</div>
      ${e.note ? `<div class="item-note">${esc(e.note)}</div>` : ''}
    </li>`;
  };
  const sortEv = (a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '');
  const dayEv = S.events.filter((e) => onDay(e, S.calDay)).sort(sortEv);
  const upcoming = S.events.filter((e) => (e.endDate || e.date) >= t && !onDay(e, S.calDay)).sort(sortEv).slice(0, 10);

  let upHtml = '', last = '';
  for (const e of upcoming) {
    const d = e.date < t ? t : e.date;
    if (d !== last) { upHtml += `<h3 class="group">${niceDate(d)}</h3>`; last = d; }
    upHtml += `<ul class="list ev">${ev(e)}</ul>`;
  }

  $('#view-plans').innerHTML = `
    <div class="cal card">
      <div class="cal-head">
        <button class="icon-btn" data-act="month" data-n="-1" aria-label="Ankstesnis">‹</button>
        <b>${MONTHS[m - 1]} ${y}</b>
        <button class="icon-btn" data-act="month" data-n="1" aria-label="Kitas">›</button>
      </div>
      <div class="cal-grid wd">${WD_SHORT.map((w) => `<span>${w}</span>`).join('')}</div>
      <div class="cal-grid">${cells}</div>
    </div>
    <h3 class="group big">📌 ${niceDate(S.calDay)}</h3>
    ${dayEv.length ? `<ul class="list ev">${dayEv.map(ev).join('')}</ul>` : `<div class="empty small">Planų nėra <button class="btn ghost small" data-act="add-event-day">＋ Pridėti</button></div>`}
    ${upHtml ? `<h3 class="group big">🔜 Artimiausi planai</h3>${upHtml}` : ''}`;
}

function openEvent(id, date) {
  const x = id ? S.events.find((e) => e.id === id) : null;
  const parts = new Set(x?.participants || []);
  openSheet(x ? 'Redaguoti planą' : 'Naujas planas', `
    <form class="form" id="eform">
      <label>Kas vyks?<input name="title" required value="${esc(x?.title || '')}" placeholder="pvz. Kelionė pas senelius"></label>
      <div class="row2">
        <label>Data<input type="date" name="date" required value="${esc(x?.date || date || S.calDay)}"></label>
        <label>Laikas<input type="time" name="time" value="${esc(x?.time || '')}"></label>
      </div>
      <label>Iki (jei kelios dienos)<input type="date" name="endDate" value="${esc(x?.endDate || '')}"></label>
      <label>Kas dalyvauja? <span class="muted small">(nieko nepažymėjus – visa šeima)</span></label>
      <div class="people">${S.members.map((m) => `<label class="person"><input type="checkbox" name="p" value="${m.id}" ${parts.has(m.id) ? 'checked' : ''}><span style="--c:${m.color}">${esc(m.name)}</span></label>`).join('')}</div>
      <label>Pastaba<textarea name="note" rows="2" placeholder="Nebūtina">${esc(x?.note || '')}</textarea></label>
      ${x ? `<p class="muted small">Įrašė ${who(x.createdBy)}</p>` : ''}
      <button class="btn primary" type="submit">${x ? 'Išsaugoti' : 'Pridėti'}</button>
      ${x ? `<button class="btn danger" type="button" id="del">Ištrinti</button>` : ''}
    </form>`, (sh) => {
    const f = $('#eform', sh);
    if (!x) setTimeout(() => f.title.focus(), 300);
    f.onsubmit = (e) => {
      e.preventDefault();
      const endDate = f.endDate.value && f.endDate.value > f.date.value ? f.endDate.value : null;
      const data = {
        title: f.title.value.trim(), date: f.date.value, time: f.time.value, endDate,
        participants: [...f.querySelectorAll('input[name=p]:checked')].map((c) => c.value), note: f.note.value.trim()
      };
      if (!data.title || !data.date) return;
      (x ? S.db.update(S.code, 'events', x.id, data) : S.db.add(S.code, 'events', data)).catch(fail);
      S.calDay = data.date; S.calMonth = data.date.slice(0, 7);
      closeSheet(); render();
    };
    const del = $('#del', sh);
    del && (del.onclick = () => { if (confirm('Ištrinti šį planą?')) { S.db.remove(S.code, 'events', x.id).catch(fail); closeSheet(); } });
  });
}

// ================= Nustatymai =================
function inviteLink() { return location.origin + location.pathname + '?kodas=' + encodeURIComponent(S.code); }

function openSettings() {
  const m = me() || { name: '', color: COLORS[0] };
  openSheet(S.family?.name || 'Šeima', `
    <div class="invite card">
      <div class="muted small">Šeimos kodas – duok jį kitiems</div>
      <div class="code">${esc(S.code)}</div>
      <div class="row2">
        <button class="btn" id="copy">📋 Kopijuoti</button>
        <button class="btn primary" id="share">📤 Siųsti kvietimą</button>
      </div>
    </div>
    <h3 class="group">Šeimos nariai (${S.members.length})</h3>
    <ul class="members">${S.members.map((x) => `<li>${avatar(x, 30)} ${esc(x.name)} ${x.id === S.db.uid ? '<span class="muted small">(tu)</span>' : ''}</li>`).join('')}</ul>
    <h3 class="group">Mano profilis</h3>
    <form class="form" id="mform">
      <label>Vardas<input name="name" required value="${esc(m.name)}"></label>
      ${colorPicker(m.color)}
      <button class="btn primary" type="submit">Išsaugoti</button>
    </form>
    <button class="btn ghost small" id="install-help">📲 Kaip įdiegti į pradžios ekraną?</button>
    <button class="btn danger" id="leave">Atsijungti nuo šeimos</button>
    <p class="muted small center">Šeima v1.0${isDemo ? ' · DEMO' : ''}</p>`, (sh) => {
    $('#copy', sh).onclick = () => navigator.clipboard?.writeText(S.code).then(() => toast('Nukopijuota'));
    $('#share', sh).onclick = async () => {
      const text = `Prisijunk prie mūsų šeimos programėlės „Šeima“!\nAtidaryk nuorodą: ${inviteLink()}\nŠeimos kodas: ${S.code}`;
      if (navigator.share) { try { await navigator.share({ title: 'Šeima', text }); } catch { /* atšaukta */ } }
      else { await navigator.clipboard?.writeText(text); toast('Kvietimas nukopijuotas'); }
    };
    $('#mform', sh).onsubmit = (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      S.db.setMember(S.code, { name: f.get('name').trim(), color: f.get('color') }).catch(fail);
      toast('Išsaugota'); closeSheet();
    };
    $('#install-help', sh).onclick = showInstallHelp;
    $('#leave', sh).onclick = async () => {
      if (!confirm('Tikrai atsijungti? Galėsite vėl prisijungti su šeimos kodu.')) return;
      const code = S.code;
      closeSheet();
      try { await S.db.leave(code); } catch (e) { console.warn(e); }
      leaveLocal();
    };
  });
}

// ================= Diegimas =================
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let deferredPrompt = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; renderInstall(); });

function renderInstall() {
  const el = $('#install');
  if (!el) return;
  if (isStandalone() || localStorage.getItem('install-dismissed')) { el.innerHTML = ''; return; }
  if (!deferredPrompt && !isIOS()) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="install-bar">
    <span>📲 Įdiekite programėlę į pradžios ekraną</span>
    <button class="btn primary small" id="inst-go">${deferredPrompt ? 'Įdiegti' : 'Kaip?'}</button>
    <button class="icon-btn" id="inst-x" aria-label="Uždaryti">✕</button></div>`;
  $('#inst-x').onclick = () => { localStorage.setItem('install-dismissed', '1'); el.innerHTML = ''; };
  $('#inst-go').onclick = async () => {
    if (deferredPrompt) { deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; renderInstall(); }
    else showInstallHelp();
  };
}

function showInstallHelp() {
  openSheet('Įdiegimas', `
    <div class="help">
      <h3>🍎 iPhone (Safari)</h3>
      <ol><li>Atidarykite šį puslapį <b>Safari</b> naršyklėje</li><li>Apačioje spauskite <b>Bendrinti</b> <span class="kbd">⬆️</span></li><li>Pasirinkite <b>„Į pradžios ekraną“</b> (Add to Home Screen)</li><li>Spauskite <b>„Pridėti“</b></li></ol>
      <h3>🤖 Android (Chrome)</h3>
      <ol><li>Atidarykite šį puslapį <b>Chrome</b> naršyklėje</li><li>Spauskite <b>⋮</b> viršuje dešinėje</li><li>Pasirinkite <b>„Įdiegti programą“</b> arba „Pridėti prie pagrindinio ekrano“</li></ol>
    </div>`);
}

// ================= Įvykiai =================
app.addEventListener('click', (e) => {
  const a = e.target.closest('[data-act]');
  if (!a) return;
  const id = a.dataset.id;
  switch (a.dataset.act) {
    case 'filter': S.taskFilter = a.dataset.f; render(); break;
    case 'toggle-task': toggleTask(id); break;
    case 'edit-task': openTask(id); break;
    case 'show-done': S.showDone = !S.showDone; render(); break;
    case 'clear-done':
      if (confirm('Ištrinti visus atliktus darbus?')) S.tasks.filter((t) => t.done).forEach((t) => S.db.remove(S.code, 'tasks', t.id).catch(fail));
      break;
    case 'toggle-shop': {
      const s = S.shopping.find((x) => x.id === id);
      s && S.db.update(S.code, 'shopping', id, s.bought ? { bought: false, boughtAt: null } : { bought: true, boughtBy: S.db.uid, boughtAt: Date.now() }).catch(fail);
      break;
    }
    case 'edit-shop': openShop(id); break;
    case 'sugg': addShopItem(a.dataset.name); break;
    case 'clear-bought': S.shopping.filter((x) => x.bought).forEach((x) => S.db.remove(S.code, 'shopping', x.id).catch(fail)); break;
    case 'month': {
      const d = parseIso(S.calMonth + '-01'); d.setMonth(d.getMonth() + Number(a.dataset.n));
      S.calMonth = iso(d).slice(0, 7); render(); break;
    }
    case 'day': S.calDay = a.dataset.d; render(); break;
    case 'add-event-day': openEvent(null, S.calDay); break;
    case 'edit-event': openEvent(id); break;
  }
});

// ================= Paleidimas =================
async function start() {
  app.innerHTML = '<div class="splash"><img src="icons/icon-192.png" alt=""></div>';
  try {
    S.db = await createDb();
  } catch (e) {
    app.innerHTML = `<div class="welcome"><h1>Nepavyko prisijungti</h1><p class="muted">${esc(e.message)}</p><button class="btn primary" onclick="location.reload()">Bandyti dar kartą</button></div>`;
    return;
  }
  const urlCode = new URLSearchParams(location.search).get('kodas');
  if (S.code && (!urlCode || normalizeCode(urlCode) === S.code)) enterFamily(S.code);
  else renderWelcome(urlCode ? normalizeCode(urlCode) : '');
}

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
start();
