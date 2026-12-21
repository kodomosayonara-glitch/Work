(() => {
'use strict';

/* ───────────── утилиты ───────────── */
const KEY = 'boilerlog.v1';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Math.random().toString(36).slice(2, 9);
const p2 = n => String(n).padStart(2, '0');
const nowTime = () => { const d = new Date(); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };
const today = () => { const d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
const ruDate = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? `${m[3]}.${m[2]}.${m[1]}` : (iso || ''); };

/* ───────────── шаблон строк ─────────────
   [раздел, вид котла (both|steam|water), название, единица, флаги]
   флаги: t — время, n — допускает минус (кнопка ±) */
const TPL = [
  ['Режим','both','Время замера','чч:мм','t'],
  ['Режим','both','Нагрузка котла','%'],

  ['Теплоноситель','steam','Давление пара в барабане','МПа'],
  ['Теплоноситель','steam','Давление пара за котлом','МПа'],
  ['Теплоноситель','steam','Температура пара','°C'],
  ['Теплоноситель','steam','Уровень воды в барабане','мм','n'],
  ['Теплоноситель','steam','Расход пара','т/ч'],
  ['Теплоноситель','steam','Давление питательной воды','МПа'],
  ['Теплоноситель','steam','Температура питательной воды','°C'],
  ['Теплоноситель','steam','Расход питательной воды','т/ч'],
  ['Теплоноситель','water','Температура воды на входе','°C'],
  ['Теплоноситель','water','Температура воды на выходе','°C'],
  ['Теплоноситель','water','Давление воды на входе','МПа'],
  ['Теплоноситель','water','Давление воды на выходе','МПа'],
  ['Теплоноситель','water','Расход воды через котёл','м³/ч'],
  ['Теплоноситель','water','Теплопроизводительность','Гкал/ч'],

  ['Топливо','both','Давление газа на входе в котельную','кПа'],
  ['Топливо','both','Давление газа перед горелкой','кПа'],
  ['Топливо','both','Расход газа','м³/ч'],
  ['Топливо','both','Положение регулирующего клапана газа','%'],
  ['Топливо','both','Жидкое топливо: давление перед горелкой','МПа'],
  ['Топливо','both','Жидкое топливо: температура','°C'],

  ['Воздух и дутьё','both','Давление воздуха перед горелкой','Па'],
  ['Воздух и дутьё','both','Положение воздушной заслонки / НА вентилятора','%'],
  ['Воздух и дутьё','both','Ток дутьевого вентилятора','А'],
  ['Воздух и дутьё','both','Частота дутьевого вентилятора (ЧРП)','Гц'],
  ['Воздух и дутьё','both','Температура воздуха на горелку','°C','n'],

  ['Топка и тяга','both','Разрежение в топке','Па','n'],
  ['Топка и тяга','both','Разрежение за котлом','Па','n'],
  ['Топка и тяга','both','Разрежение перед дымососом','Па','n'],
  ['Топка и тяга','both','Положение НА дымососа','%'],
  ['Топка и тяга','both','Ток дымососа','А'],
  ['Топка и тяга','both','Частота дымососа (ЧРП)','Гц'],

  ['Уходящие газы','both','Температура уходящих газов','°C'],
  ['Уходящие газы','both','Содержание O₂','%'],
  ['Уходящие газы','both','Содержание CO','ppm'],
  ['Уходящие газы','both','Содержание NOx','ppm'],
  ['Уходящие газы','both','Содержание CO₂','%'],
  ['Уходящие газы','both','Коэффициент избытка воздуха α',''],
  ['Уходящие газы','both','КПД брутто (по газоанализатору)','%'],
];

const HEAD = [
  { k:'site',     label:'Котельная / объект', ph:'Например: котельная №3, ул. Заводская', full:true, span:2 },
  { k:'boiler',   label:'Котёл №', ph:'1', short:true },
  { k:'customer', label:'Заказчик', ph:'Организация', full:true },
  { k:'model',    label:'Марка котла', ph:'ДЕ-25-14, КВ-Г-30…' },
  { k:'btype',    label:'Тип котла', select:['Паровой','Водогрейный'] },
  { k:'fuel',     label:'Топливо', ph:'Природный газ', list:['Природный газ','Мазут','Дизельное топливо','Уголь','Газ + мазут'] },
  { k:'burner',   label:'Горелка', ph:'Марка / №' },
  { k:'date',     label:'Дата', date:true },
  { k:'tair',     label:'Т наружного воздуха, °C', ph:'-5', num:true },
  { k:'who',      label:'Исполнитель', ph:'Фамилия И.О.', full:true },
];

const UNITS = ['МПа','кПа','Па','°C','%','м³/ч','т/ч','А','Гц','ppm','мм'];

/* ───────────── состояние ───────────── */
function makeRows() {
  return TPL.map(([sec, kind, name, unit, fl = '']) => ({
    id: uid(), sec, kind, name, unit,
    type: fl.includes('t') ? 'time' : 'num',
    neg: fl.includes('n'), v: {}
  }));
}
function newCol(rec) {
  const c = { id: uid() };
  rec.cols.push(c);
  const tr = rec.rows.find(r => r.type === 'time');
  if (tr) tr.v[c.id] = nowTime();
  return c;
}
function newRecord(from) {
  const rec = {
    id: uid(), created: Date.now(),
    head: from ? { ...from.head } : { btype: 'Паровой', date: today() },
    rows: from ? from.rows.map(r => ({ ...r, id: uid(), v: {} })) : makeRows(),
    cols: [], notes: ''
  };
  if (from) rec.head.date = today();
  newCol(rec);
  return rec;
}

let state = load();
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.records && s.records.length) return s;
  } catch (e) {}
  const r = newRecord();
  return { records: [r], cur: r.id, hideEmpty: true };
}
let saveT = 0;
function save() { clearTimeout(saveT); saveT = setTimeout(saveNow, 250); }
function saveNow() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });

const cur = () => state.records.find(r => r.id === state.cur) || state.records[0];
const kindOf = rec => rec.head.btype === 'Водогрейный' ? 'water' : 'steam';
const visibleRows = rec => rec.rows.filter(r => r.kind === 'both' || r.kind === kindOf(rec));
function groupRows(rows) {
  const order = [], map = {};
  rows.forEach(r => { if (!map[r.sec]) { map[r.sec] = []; order.push(r.sec); } map[r.sec].push(r); });
  return order.map(sec => ({ sec, rows: map[sec] }));
}
const hasVal = (r, cols) => cols.some(c => String(r.v[c.id] ?? '').trim() !== '');

/* ───────────── вкладки ───────────── */
let tab = 'tbl';
function showTab(t) {
  tab = t;
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  document.querySelectorAll('.pane').forEach(p => p.classList.toggle('on', p.id === 'pane-' + t));
  if (t === 'obj') renderObj();
  if (t === 'tbl') renderTable();
  if (t === 'notes') renderNotes();
}
function updateTitle() {
  const h = cur().head;
  const a = (h.site || '').trim() || 'Новая запись';
  $('#title').textContent = a + (h.boiler ? ' · котёл ' + h.boiler : '');
}

/* ───────────── вкладка «Объект» ───────────── */
function renderObj() {
  const rec = cur();
  let h = '<div class="form">';
  HEAD.forEach(f => {
    const val = rec.head[f.k] ?? '';
    let inp;
    if (f.select) inp = `<select data-h="${f.k}">${f.select.map(o => `<option${o === val ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    else if (f.date) inp = `<input type="date" data-h="${f.k}" value="${esc(val)}">`;
    else inp = `<input data-h="${f.k}" value="${esc(val)}" placeholder="${esc(f.ph || '')}" autocomplete="off"${f.list ? ` list="dl-${f.k}"` : ''}${f.num ? ' inputmode="text"' : ''}>`;
    const dl = f.list ? `<datalist id="dl-${f.k}">${f.list.map(o => `<option value="${esc(o)}">`).join('')}</datalist>` : '';
    h += `<label class="fld${f.full ? ' full' : ''}"><span>${esc(f.label)}</span>${inp}${dl}</label>`;
  });
  h += '</div>';
  $('#pane-obj').innerHTML = h;
}

/* ───────────── вкладка «Замеры» ───────────── */
function cellHtml(r, c) {
  const v = esc(r.v[c.id] ?? '');
  const a = `data-row="${r.id}" data-col="${c.id}"`;
  if (r.type === 'time') return `<div class="cw"><input class="cell time" type="time" ${a} value="${v}"></div>`;
  return `<div class="cw">${r.neg ? '<button class="sgn" tabindex="-1" data-act="sign">±</button>' : ''}` +
    `<input class="cell" inputmode="decimal" enterkeyhint="next" autocomplete="off" autocorrect="off" ${a} value="${v}"></div>`;
}
function renderTable() {
  const rec = cur(), cols = rec.cols, wrap = $('#wrap');
  const sl = wrap.scrollLeft, st = wrap.scrollTop;
  const span = cols.length + 2;
  let h = '<table class="grid"><thead><tr><th class="c0">Параметр</th>';
  cols.forEach((c, i) => {
    h += `<th><div class="chi"><span>Замер ${i + 1}</span>` +
      (cols.length > 1 ? `<button class="x" data-act="delcol" data-col="${c.id}" aria-label="Удалить замер">×</button>` : '') + '</div></th>';
  });
  h += '<th class="chadd"><button class="addcol" data-act="addcol">＋<br>замер</button></th></tr></thead><tbody>';
  groupRows(visibleRows(rec)).forEach(g => {
    h += `<tr class="sec"><td colspan="${span}"><span>${esc(g.sec)}</span></td></tr>`;
    g.rows.forEach(r => {
      h += `<tr><th class="c0"><button class="rn" data-act="editrow" data-row="${r.id}"><b>${esc(r.name)}</b>${r.unit ? `<i>${esc(r.unit)}</i>` : ''}</button></th>`;
      cols.forEach(c => { h += `<td>${cellHtml(r, c)}</td>`; });
      h += '<td class="pad"></td></tr>';
    });
    h += `<tr class="addr"><td colspan="${span}"><span><button data-act="addrow" data-sec="${esc(g.sec)}">＋ строка в «${esc(g.sec)}»</button></span></td></tr>`;
  });
  h += '</tbody></table>';
  wrap.innerHTML = h;
  wrap.scrollLeft = sl; wrap.scrollTop = st;
}

/* ───────────── вкладка «Заметки» ───────────── */
function renderNotes() {
  const rec = cur();
  $('#pane-notes').innerHTML = `
    <div class="card">
      <h3>Примечания (попадут на картинку)</h3>
      <textarea id="notes" placeholder="Что сделано, уставки, замечания, рекомендации…">${esc(rec.notes)}</textarea>
    </div>
    <div class="card">
      <h3>Картинка</h3>
      <label class="sw"><input type="checkbox" id="hideEmpty"${state.hideEmpty ? ' checked' : ''}><span>Только заполненные строки</span></label>
      <p class="hint">Пустые параметры не попадут на картинку — она будет короче и читается лучше.</p>
    </div>
    <div class="card">
      <h3>Записи</h3>
      <button class="btn" data-act="copyrec">Новая запись с теми же данными объекта</button>
      <button class="btn" data-act="newrec">Новая пустая запись</button>
      <button class="btn dng" data-act="clearvals">Очистить значения в этой записи</button>
    </div>`;
}

/* ───────────── окна ───────────── */
const modal = $('#modal'), box = $('#modal-box');
function openModal(html) { box.innerHTML = html; modal.classList.remove('hidden'); box.scrollTop = 0; }
function closeModal() { modal.classList.add('hidden'); box.innerHTML = ''; if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; } }
modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });

function recLabel(r) {
  const h = r.head;
  return { t: (h.site || '').trim() || 'Без названия', s: [h.boiler ? 'котёл ' + h.boiler : '', ruDate(h.date)].filter(Boolean).join(' · ') };
}
function openRecords() {
  let h = '<h3>Записи</h3>';
  state.records.slice().sort((a, b) => b.created - a.created).forEach(r => {
    const l = recLabel(r);
    h += `<div class="rec${r.id === state.cur ? ' cur' : ''}"><button class="info" data-act="openrec" data-id="${r.id}"><b>${esc(l.t)}</b><small>${esc(l.s)}</small></button>` +
      `<button class="del" data-act="delrec" data-id="${r.id}" aria-label="Удалить">🗑</button></div>`;
  });
  h += '<div class="row2" style="margin-top:12px"><button class="btn pri" data-act="newrec">＋ Новая запись</button><button class="btn" data-act="closem">Закрыть</button></div>';
  openModal(h);
}

function openRowSheet(rowId, sec) {
  const rec = cur();
  const row = rowId ? rec.rows.find(r => r.id === rowId) : null;
  const secs = groupRows(visibleRows(rec)).map(g => g.sec);
  const curSec = row ? row.sec : (sec || secs[secs.length - 1]);
  if (row && !secs.includes(row.sec)) secs.push(row.sec);
  openModal(`
    <h3>${row ? 'Параметр' : 'Новая строка'}</h3>
    <label class="fld"><span>Название</span><input id="rs-name" value="${esc(row ? row.name : '')}" placeholder="Например: Давление в коллекторе" autocomplete="off"></label>
    <label class="fld"><span>Единица измерения</span><input id="rs-unit" value="${esc(row ? row.unit : '')}" placeholder="МПа, °C, %…" autocomplete="off"></label>
    <div class="chips">${UNITS.map(u => `<button data-act="unitchip" data-u="${esc(u)}">${esc(u)}</button>`).join('')}</div>
    <label class="fld"><span>Раздел</span><select id="rs-sec">${secs.map(s => `<option${s === curSec ? ' selected' : ''}>${esc(s)}</option>`).join('')}<option value="__new__">＋ Новый раздел…</option></select></label>
    <label class="fld" id="rs-newwrap" style="display:none"><span>Название нового раздела</span><input id="rs-newsec" autocomplete="off"></label>
    <label class="chk"><input type="checkbox" id="rs-neg"${row && row.neg ? ' checked' : ''}>Может быть отрицательным (кнопка ± в ячейке)</label>
    <div class="row2">
      ${row ? `<button class="btn dng" data-act="delrow" data-row="${row.id}">Удалить</button>` : ''}
      <button class="btn" data-act="closem">Отмена</button>
      <button class="btn pri" data-act="saverow" data-row="${row ? row.id : ''}">Готово</button>
    </div>`);
  if (!row) setTimeout(() => { const i = $('#rs-name'); i && i.focus(); }, 60);
}
function saveRow(rowId) {
  const rec = cur();
  const name = $('#rs-name').value.trim();
  if (!name) { $('#rs-name').focus(); return; }
  const unit = $('#rs-unit').value.trim();
  let sec = $('#rs-sec').value;
  if (sec === '__new__') sec = $('#rs-newsec').value.trim() || 'Дополнительно';
  const neg = $('#rs-neg').checked;
  if (rowId) {
    const r = rec.rows.find(x => x.id === rowId);
    const moved = r.sec !== sec;
    Object.assign(r, { name, unit, sec, neg });
    if (moved) { rec.rows.splice(rec.rows.indexOf(r), 1); insertRow(rec, r); }
  } else {
    insertRow(rec, { id: uid(), sec, kind: 'both', name, unit, type: 'num', neg, v: {}, custom: true });
  }
  save(); closeModal(); renderTable();
}
function insertRow(rec, row) {
  let idx = -1;
  rec.rows.forEach((r, i) => { if (r.sec === row.sec) idx = i; });
  if (idx < 0) rec.rows.push(row); else rec.rows.splice(idx + 1, 0, row);
}

/* ───────────── картинка ───────────── */
const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", Arial, sans-serif';

function wrapText(ctx, text, maxW) {
  const out = [];
  String(text).split('\n').forEach(par => {
    const words = par.split(/\s+/).filter(Boolean);
    if (!words.length) { out.push(''); return; }
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width <= maxW) { line = test; continue; }
      if (line) out.push(line);
      line = w;
      while (ctx.measureText(line).width > maxW && line.length > 1) {
        let k = line.length - 1;
        while (k > 1 && ctx.measureText(line.slice(0, k)).width > maxW) k--;
        out.push(line.slice(0, k)); line = line.slice(k);
      }
    }
    out.push(line);
  });
  return out;
}

function renderPNG(rec, hideEmpty) {
  const cols = rec.cols, n = cols.length;
  let rows = visibleRows(rec);
  if (hideEmpty) rows = rows.filter(r => r.type === 'time' || hasVal(r, cols));
  const groups = groupRows(rows);

  const PAD = 48, UNIT_W = 120;
  const VAL_W = n <= 3 ? 240 : n <= 5 ? 205 : 175;
  let NAME_W = 520;
  let W = PAD * 2 + NAME_W + UNIT_W + n * VAL_W;
  if (W < 1280) { NAME_W += 1280 - W; W = 1280; }
  const TW = W - PAD * 2;

  const sc = document.createElement('canvas').getContext('2d');
  const F = (w, s) => `${w} ${s}px ${FONT}`;

  // шапка с данными об объекте
  const h = rec.head;
  const items = [];
  HEAD.forEach(f => {
    let v = (h[f.k] ?? '').toString().trim();
    if (!v) return;
    if (f.k === 'date') v = ruDate(v);
    if (f.k === 'tair') v += ' °C';
    items.push({ label: f.label.replace(/, °C$/, ''), value: v, span: f.k === 'site' ? 2 : f.k === 'customer' || f.k === 'who' ? 2 : 1 });
  });
  const colW = TW / 3;
  const infoRows = [];
  let curRow = [], used = 0;
  items.forEach(it => {
    if (used + it.span > 3) { infoRows.push(curRow); curRow = []; used = 0; }
    curRow.push({ ...it, x: used }); used += it.span;
  });
  if (curRow.length) infoRows.push(curRow);
  sc.font = F(700, 28);
  infoRows.forEach(r => {
    let lines = 1;
    r.forEach(it => { it.lines = wrapText(sc, it.value, colW * it.span - 24).slice(0, 3); lines = Math.max(lines, it.lines.length); });
    r.h = 34 + lines * 36 + 18;
  });
  const infoH = infoRows.reduce((s, r) => s + r.h, 0);

  // строки таблицы
  const HEAD_H = 140, TH_H = 72, SEC_H = 52;
  sc.font = F(600, 27);
  const layout = [];
  groups.forEach(g => {
    layout.push({ sec: g.sec, h: SEC_H });
    g.rows.forEach(r => {
      const lines = wrapText(sc, r.name, NAME_W - 28).slice(0, 3);
      layout.push({ row: r, lines, h: Math.max(64, lines.length * 33 + 26) });
    });
  });
  const tableH = layout.reduce((s, l) => s + l.h, 0);

  // примечания
  sc.font = F(400, 26);
  const noteLines = rec.notes && rec.notes.trim() ? wrapText(sc, rec.notes.trim(), TW - 40) : [];
  const notesH = noteLines.length ? 70 + noteLines.length * 36 + 24 : 0;

  const FOOT = 80;
  const H = HEAD_H + 28 + infoH + 20 + TH_H + tableH + (notesH ? 30 + notesH : 0) + FOOT;

  const scale = Math.min(3, Math.sqrt(15.5e6 / (W * H)));
  const cv = document.createElement('canvas');
  cv.width = Math.floor(W * scale); cv.height = Math.floor(H * scale);
  const g = cv.getContext('2d');
  g.scale(cv.width / W, cv.height / H);
  g.textBaseline = 'middle';

  const INK = '#14202b', ACC = '#f26b1d', LINE = '#c9d1d8', MUTED = '#66737f';
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);

  // верхняя плашка
  g.fillStyle = INK; g.fillRect(0, 0, W, HEAD_H);
  g.fillStyle = ACC; g.fillRect(0, HEAD_H - 8, W, 8);
  g.fillStyle = '#fff'; g.textAlign = 'left';
  g.font = F(800, 44); g.fillText('Журнал замеров при наладке котла', PAD, 50);
  g.font = F(500, 28); g.fillStyle = '#b9c6d2';
  const sub = [h.btype ? h.btype + ' котёл' : '', h.boiler ? '№ ' + h.boiler : '', h.model || ''].filter(Boolean).join('  ·  ');
  g.fillText(sub, PAD, 98);
  g.textAlign = 'right'; g.fillStyle = '#fff'; g.font = F(700, 36);
  g.fillText(ruDate(h.date), W - PAD, 50);
  g.textAlign = 'left';

  // данные об объекте
  let y = HEAD_H + 28;
  infoRows.forEach(r => {
    r.forEach(it => {
      const x = PAD + it.x * colW + 4;
      g.fillStyle = MUTED; g.font = F(600, 21); g.fillText(it.label.toUpperCase(), x, y + 14);
      g.fillStyle = INK; g.font = F(700, 28);
      it.lines.forEach((ln, i) => g.fillText(ln, x, y + 52 + i * 36));
    });
    y += r.h;
  });
  g.strokeStyle = LINE; g.lineWidth = 2;
  g.beginPath(); g.moveTo(PAD, y); g.lineTo(W - PAD, y); g.stroke();
  y += 20;

  // шапка таблицы
  const x0 = PAD, xU = PAD + NAME_W, xV = xU + UNIT_W;
  g.fillStyle = INK; g.fillRect(PAD, y, TW, TH_H);
  g.fillStyle = '#fff'; g.font = F(700, 26);
  g.fillText('Параметр', x0 + 16, y + TH_H / 2);
  g.textAlign = 'center'; g.fillText('Ед.', xU + UNIT_W / 2, y + TH_H / 2);
  cols.forEach((c, i) => g.fillText('Замер ' + (i + 1), xV + i * VAL_W + VAL_W / 2, y + TH_H / 2));
  g.textAlign = 'left';
  y += TH_H;

  // тело таблицы
  const tableTop = y;
  let zebra = 0;
  layout.forEach(l => {
    if (l.sec) {
      g.fillStyle = '#fde8d9'; g.fillRect(PAD, y, TW, l.h);
      g.fillStyle = '#b84a0a'; g.font = F(800, 24);
      g.fillText(l.sec.toUpperCase(), x0 + 16, y + l.h / 2 + 1);
      zebra = 0;
    } else {
      const r = l.row;
      if (zebra % 2) { g.fillStyle = '#f3f5f7'; g.fillRect(PAD, y, TW, l.h); }
      zebra++;
      g.fillStyle = INK; g.font = F(600, 27);
      const top = y + l.h / 2 - (l.lines.length - 1) * 16.5;
      l.lines.forEach((ln, i) => g.fillText(ln, x0 + 16, top + i * 33));
      g.fillStyle = MUTED; g.font = F(500, 24); g.textAlign = 'center';
      g.fillText(r.unit || '', xU + UNIT_W / 2, y + l.h / 2);
      cols.forEach((c, i) => {
        const txt = String(r.v[c.id] ?? '').trim();
        if (!txt) return;
        let size = 34;
        do { g.font = F(800, size); size -= 2; } while (g.measureText(txt).width > VAL_W - 22 && size > 16);
        g.fillStyle = INK; g.fillText(txt, xV + i * VAL_W + VAL_W / 2, y + l.h / 2 + 1);
      });
      g.textAlign = 'left';
    }
    g.strokeStyle = LINE; g.lineWidth = 1;
    g.beginPath(); g.moveTo(PAD, y + l.h); g.lineTo(W - PAD, y + l.h); g.stroke();
    y += l.h;
  });
  // вертикальные линии и рамка
  g.strokeStyle = LINE; g.lineWidth = 1.5;
  [xU, xV].concat(cols.slice(0, -1).map((c, i) => xV + (i + 1) * VAL_W)).forEach(x => {
    g.beginPath(); g.moveTo(x, tableTop); g.lineTo(x, y); g.stroke();
  });
  g.strokeStyle = '#8d9aa6'; g.lineWidth = 2;
  g.strokeRect(PAD, tableTop - TH_H, TW, y - tableTop + TH_H);

  // примечания
  if (notesH) {
    y += 30;
    g.fillStyle = '#f3f5f7'; g.fillRect(PAD, y, TW, notesH);
    g.fillStyle = ACC; g.fillRect(PAD, y, 8, notesH);
    g.fillStyle = INK; g.font = F(800, 26); g.fillText('ПРИМЕЧАНИЯ', PAD + 28, y + 36);
    g.font = F(400, 26);
    noteLines.forEach((ln, i) => g.fillText(ln, PAD + 28, y + 82 + i * 36));
    y += notesH;
  }

  // подвал
  const d = new Date();
  g.fillStyle = MUTED; g.font = F(500, 22);
  g.fillText(`Сформировано ${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}`, PAD, H - 40);
  if (h.who) { g.textAlign = 'right'; g.fillText('Исполнитель: ' + h.who, W - PAD, H - 40); g.textAlign = 'left'; }

  return new Promise(res => cv.toBlob(res, 'image/png'));
}

let previewUrl = null, previewBlob = null;
async function openPreview() {
  const rec = cur();
  openModal('<h3>Картинка для галереи</h3><div class="preview"><div class="spin">Рисую…</div></div>');
  await buildPreview();
}
async function buildPreview(keepToggle) {
  const rec = cur();
  const blob = await renderPNG(rec, state.hideEmpty);
  if (modal.classList.contains('hidden')) return;
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewBlob = blob; previewUrl = URL.createObjectURL(blob);
  box.innerHTML = `<h3>Картинка для галереи</h3>
    <div class="preview"><img src="${previewUrl}" alt="Журнал замеров"></div>
    <label class="sw"><input type="checkbox" id="pv-hide"${state.hideEmpty ? ' checked' : ''}><span>Только заполненные строки</span></label>
    <div class="row2" style="margin-top:6px"><button class="btn" data-act="closem">Закрыть</button><button class="btn pri" data-act="savephoto">Сохранить в Фото</button></div>
    <p class="hint">Откроется меню iPhone — выбери «Сохранить изображение», и оно появится в Фото. Если меню не открылось, нажми на картинку и держи палец → «Сохранить в Фото».</p>`;
}
async function savePhoto() {
  if (!previewBlob) return;
  const h = cur().head;
  const nm = ['Kotel', h.boiler, h.date].filter(Boolean).join('_').replace(/[^\wА-Яа-яЁё.-]+/g, '_') + '.png';
  const file = new File([previewBlob], nm, { type: 'image/png' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Журнал замеров' });
      return;
    }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = document.createElement('a');
  a.href = previewUrl; a.download = nm; document.body.appendChild(a); a.click(); a.remove();
}

/* ───────────── события ───────────── */
document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));

document.addEventListener('input', e => {
  const t = e.target, rec = cur();
  if (t.dataset.h) {
    rec.head[t.dataset.h] = t.value; save(); updateTitle();
    if (t.dataset.h === 'btype') renderTable();
  } else if (t.dataset.row && t.dataset.col) {
    const r = rec.rows.find(x => x.id === t.dataset.row);
    if (r) { r.v[t.dataset.col] = t.value; save(); }
  } else if (t.id === 'notes') { rec.notes = t.value; save(); }
  else if (t.id === 'hideEmpty') { state.hideEmpty = t.checked; save(); }
  else if (t.id === 'pv-hide') { state.hideEmpty = t.checked; save(); buildPreview(); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'rs-sec') $('#rs-newwrap').style.display = t.value === '__new__' ? '' : 'none';
});

// Enter → следующая ячейка вниз по тому же замеру
document.addEventListener('keydown', e => {
  const t = e.target;
  if (e.key !== 'Enter' || !t.classList || !t.classList.contains('cell')) return;
  e.preventDefault();
  const same = [...document.querySelectorAll(`.cell[data-col="${t.dataset.col}"]`)];
  const nx = same[same.indexOf(t) + 1];
  if (nx) { nx.focus(); nx.scrollIntoView({ block: 'center', inline: 'nearest' }); } else t.blur();
});

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act, rec = cur();
  switch (act) {
    case 'photo': openPreview(); break;
    case 'records': openRecords(); break;
    case 'closem': closeModal(); break;
    case 'savephoto': savePhoto(); break;

    case 'addcol': {
      newCol(rec); save(); renderTable();
      const w = $('#wrap'); w.scrollLeft = w.scrollWidth; break;
    }
    case 'delcol':
      if (confirm('Удалить этот замер вместе со всеми значениями?')) {
        rec.cols = rec.cols.filter(c => c.id !== b.dataset.col);
        rec.rows.forEach(r => delete r.v[b.dataset.col]);
        save(); renderTable();
      } break;
    case 'sign': {
      const inp = b.parentElement.querySelector('input');
      inp.value = inp.value.startsWith('-') ? inp.value.slice(1) : '-' + inp.value;
      inp.dispatchEvent(new Event('input', { bubbles: true })); break;
    }
    case 'editrow': openRowSheet(b.dataset.row); break;
    case 'addrow': openRowSheet(null, b.dataset.sec); break;
    case 'saverow': saveRow(b.dataset.row); break;
    case 'delrow':
      if (confirm('Удалить эту строку?')) {
        rec.rows = rec.rows.filter(r => r.id !== b.dataset.row);
        save(); closeModal(); renderTable();
      } break;
    case 'unitchip': $('#rs-unit').value = b.dataset.u; break;

    case 'openrec': state.cur = b.dataset.id; save(); closeModal(); updateTitle(); showTab(tab); break;
    case 'delrec':
      if (confirm('Удалить эту запись насовсем?')) {
        state.records = state.records.filter(r => r.id !== b.dataset.id);
        if (!state.records.length) { const r = newRecord(); state.records.push(r); }
        if (!state.records.some(r => r.id === state.cur)) state.cur = state.records[0].id;
        save(); updateTitle(); showTab(tab); openRecords();
      } break;
    case 'newrec': addRecord(newRecord()); break;
    case 'copyrec': addRecord(newRecord(rec)); break;
    case 'clearvals':
      if (confirm('Очистить все введённые значения в этой записи? Название объекта и строки останутся.')) {
        rec.rows.forEach(r => { r.v = {}; });
        rec.cols = []; newCol(rec); rec.notes = '';
        save(); showTab(tab);
      } break;
  }
});
function addRecord(r) {
  state.records.push(r); state.cur = r.id; save();
  closeModal(); updateTitle(); showTab('obj');
}

/* ───────────── старт ───────────── */
updateTitle();
showTab('tbl');
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
})();
