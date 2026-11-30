/* Löffele – Rezepte im Bekanntenkreis teilen. Reines JavaScript, keine Abhängigkeiten außer qrcode.js. */
'use strict';

// ---------------------------------------------------------------- Helfer
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* privater Modus */ } },
};
const fold = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');
const haptic = (ms = 8) => { try { navigator.vibrate?.(ms); } catch { } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const P = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  chev: '<path d="M9 5l7 7-7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/>',
  heartF: '<path class="f" d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z" fill="currentColor"/>',
  more: '<circle cx="6" cy="12" r="1.2" class="dot"/><circle cx="12" cy="12" r="1.2" class="dot"/><circle cx="18" cy="12" r="1.2" class="dot"/>',
  share: '<path d="M12 3.5v11M8 7.5l4-4 4 4M6.5 11H6a1.5 1.5 0 0 0-1.5 1.5v6A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5v-6A1.5 1.5 0 0 0 18 11h-.5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  timer: '<circle cx="12" cy="13.5" r="7"/><path d="M12 10v3.5l2 1.5M10 3.5h4M18.5 6.5l1.2-1.2"/>',
  people: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19c.6-3 2.8-4.8 5.5-4.8s4.9 1.8 5.5 4.8"/><circle cx="17" cy="9.5" r="2.4"/><path d="M15.8 14.4c2.3-.3 4.2 1.2 4.7 3.9"/>',
  pencil: '<path d="M4.5 19.5l1-4L15.8 5.2a2 2 0 0 1 2.9 0l.1.1a2 2 0 0 1 0 2.9L8.5 18.5z"/><path d="M14 7l3 3"/>',
  trash: '<path d="M4.5 7h15M9.5 7V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v2M6.5 7l.8 11.6A1.5 1.5 0 0 0 8.8 20h6.4a1.5 1.5 0 0 0 1.5-1.4L17.5 7"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  folder: '<rect x="4" y="8" width="16" height="12" rx="2.5"/><path d="M6.5 5h11M8.5 2.5h7"/>',
  folderPlus: '<rect x="4" y="8" width="16" height="12" rx="2.5"/><path d="M6.5 5h11M12 11v6M9 14h6"/>',
  camera: '<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.5-2.5h6L16.5 7h2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="12.5" r="3.5"/>',
  photo: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M20.5 16l-5-5-8.5 8"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  text: '<path d="M5 6h14M5 10h14M5 14h9M5 18h6"/>',
  paste: '<rect x="5" y="4.5" width="14" height="16" rx="2.5"/><path d="M9 4.5V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v.5a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1zM9 11h6M9 15h4"/>',
  sparkle: '<path d="M12 3.5l1.6 4.9 4.9 1.6-4.9 1.6L12 16.5l-1.6-4.9L5.5 10l4.9-1.6z"/><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
  play: '<path d="M8 5.5v13l10-6.5z"/>',
  pause: '<path d="M9 5.5v13M15 5.5v13"/>',
  list: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.5" cy="6.5" r=".8" class="dot"/><circle cx="4.5" cy="12" r=".8" class="dot"/><circle cx="4.5" cy="17.5" r=".8" class="dot"/>',
  qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2v2h-2zM18 18h2v2h-2zM18 14h2M14 18v2"/>',
  restore: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9"/><path d="M4.5 4.5V9H9"/>',
  download: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.2"/>',
  warn: '<path d="M12 4.5 3.5 19h17z"/><path d="M12 10v4M12 16.8v.2"/>',
  pot: '<path d="M4 10h16v6.5A3.5 3.5 0 0 1 16.5 20h-9A3.5 3.5 0 0 1 4 16.5zM2.5 10h19M9 6.5c0-1 .8-2 2-2h2c1.2 0 2 1 2 2V10H9z"/>',
  spoon: '<ellipse cx="8.2" cy="8.2" rx="3.2" ry="5.6" transform="rotate(-45 8.2 8.2)"/><path d="M11.4 12.4l6.6 7a1.4 1.4 0 0 0 2-2l-7-6.6"/>',
  cake: '<path d="M4 20h16M5 20v-6.5h14V20M5 15.8c2 1.2 3.5 1.2 4.7 0s2.7-1.2 4.6 0 3.4 1.2 4.7 0"/><path d="M8 13.5V11M12 13.5V11M16 13.5V11M8 8.6c-.7-.8 0-1.6 0-2.4M12 8.6c-.7-.8 0-1.6 0-2.4M16 8.6c-.7-.8 0-1.6 0-2.4"/>',
  bread: '<path d="M4.5 11.5C3.3 10.6 3 9.6 3 8.8 3 6.6 6.8 5 12 5s9 1.6 9 3.8c0 .8-.3 1.8-1.5 2.7V18a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 18z"/><path d="M9 9.2l1.5 2.2M13 9.2l1.5 2.2"/>',
  cookie: '<circle cx="12" cy="12" r="8.5"/><circle cx="9" cy="9.5" r=".9" class="dot"/><circle cx="14.5" cy="8.5" r=".9" class="dot"/><circle cx="15" cy="14.2" r=".9" class="dot"/><circle cx="9.5" cy="15" r=".9" class="dot"/><circle cx="12.2" cy="12" r=".6" class="dot"/>',
  pizza: '<path d="M12 21 3.5 6.5C8.8 3.3 15.2 3.3 20.5 6.5z"/><path d="M5.2 9.3c4.3-2.3 9.3-2.3 13.6 0"/><circle cx="11" cy="11.8" r="1.2"/><circle cx="14" cy="14.6" r="1"/>',
  flame: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.4 2.3-5.4 3.6-7.6.4 1.6 1.3 2.6 2.3 3.1C11.3 7 12.6 4.6 14.6 3c-.2 2.8 1.2 4.6 2.5 6.2 1 1.3 1.9 2.8 1.9 5.4 0 3.8-2.9 6.4-7 6.4z"/><path d="M12 21c-1.7 0-2.8-1.1-2.8-2.7 0-1.8 1.6-2.7 2.3-4.3.9 1.1 3.3 2.2 3.3 4.3 0 1.6-1.1 2.7-2.8 2.7z"/>',
  calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  bell: '<path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2h-14zM10 20.5a2 2 0 0 0 4 0"/>',
  swap: '<path d="M7 7.5h12M15.5 4 19 7.5 15.5 11M17 16.5H5M8.5 13 5 16.5 8.5 20"/>',
  whisk: '<path d="M12 14.5C7.6 12.2 8 3.5 12 3.5s4.4 8.7 0 11"/><path d="M12 14.5c-1.4-2-1.3-10.3 0-10.5s1.4 8.5 0 10.5M12 14.5V4"/><path d="M12 14.7V20" stroke-width="2.6"/>',
  book: '<path d="M5 4.5h11a3 3 0 0 1 3 3v12H8a3 3 0 0 1-3-3z"/><path d="M5 16.5a3 3 0 0 1 3-3h11M9 8.5h6"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>',
  sort: '<path d="M7 4.5v15M3.5 16 7 19.5 10.5 16M17 19.5v-15M13.5 8 17 4.5 20.5 8"/>',
  note: '<path d="M6 4h9l4 4v12H6z"/><path d="M14.5 4v4.5H19M9 13h6M9 16.5h4"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.6 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.6-3.5-8.5s1-5.9 3.5-8.5z"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8.5-8.5M16 7l2.5 2.5M14 9l2 2"/>',
  user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c.8-3.8 3.8-6 7.5-6s6.7 2.2 7.5 6"/>',
};
const I = (n, cls = '') => `<svg viewBox="0 0 24 24"${cls ? ` class="${cls}"` : ''} aria-hidden="true">${P[n] || ''}</svg>`;

// ---------------------------------------------------------------- Backen
const CATS = [['kuchen', 'Kuchen & Torten'], ['brot', 'Brot & Brötchen'], ['kleingebaeck', 'Plätzchen & Co.'], ['herzhaft', 'Herzhaftes']];
const catName = k => (CATS.find(c => c[0] === k) || [])[1] || '';
const MODES = { ou: 'Ober-/Unterhitze', umluft: 'Umluft', unterhitze: 'Unterhitze', oberhitze: 'Oberhitze' };
const RACKS = { unten: 'unten', mitte: 'Mitte', oben: 'oben' };
function ovenAlt(r) {
  if (!r.oven_temp) return null;
  if (r.oven_mode === 'ou') return [r.oven_temp - 20, 'umluft'];
  if (r.oven_mode === 'umluft') return [r.oven_temp + 20, 'ou'];
  return null;
}

// ---------------------------------------------------------------- Zustand & Server
let S = LS.get('lf-state', null) || { rev: 0, people: [], recipes: [], collections: [], favorites: {}, trash: [], ai: { ready: false } };
let ME = LS.get('lf-user', '');
const UI = { filter: 'alle', sort: LS.get('lf-sort', 'neu'), search: '', tab: {}, scroll: {}, checked: {}, scale: {}, seg: {} };

async function http(path, body) {
  const opt = body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user: ME, ...body }) };
  let res;
  try { res = await fetch(path, opt); } catch { throw new Error('Keine Verbindung zum Server'); }
  let data = {};
  try { data = await res.json(); } catch { }
  if (!res.ok) throw new Error(data.error || `Fehler ${res.status}`);
  return data;
}

async function sync(force) {
  try {
    const d = await http('/api/state' + (force ? '' : `?since=${S.rev}`));
    if (d.unchanged) return false;
    S = d;
    LS.set('lf-state', S);
    return true;
  } catch { return false; }
}

async function act(path, body, okMsg) {
  try {
    const r = await http('/api/' + path, body);
    await sync(true);
    render();
    if (okMsg) toast(okMsg);
    return r;
  } catch (e) {
    alertBox({ title: 'Hat nicht geklappt', text: e.message });
    throw e;
  }
}

const recipe = id => S.recipes.find(r => r.id === id);
const myFavs = () => S.favorites?.[ME] || [];
const isFav = id => myFavs().includes(id);
const photoUrl = id => `/api/photo/${id}`;
const hue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const grad = s => { const h = hue(s); return `linear-gradient(135deg, hsl(${(h % 50) + 15} 22% 66%), hsl(${(h % 50) + 20} 20% 46%))`; };
const avatar = (name, cls = '') => `<span class="avatar ${cls}" style="background:${grad(name)}">${esc((name || '?').trim()[0]?.toUpperCase() || '?')}</span>`;
const domain = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const isUrl = s => /^\s*(https?:\/\/|www\.)\S+\s*$/i.test(s) || (/^\s*[\w-]+(\.[\w-]+)+\/\S*\s*$/.test(s) && !/\s/.test(s.trim()));
const urlIn = s => (String(s).match(/https?:\/\/[^\s<>"]+/) || [])[0] || '';

function fmtMin(m) {
  if (!m) return '';
  if (m < 60) return `${m} Min.`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} Std. ${r} Min.` : `${h} Std.`;
}
const fmtShort = m => m < 60 ? `${m} Min.` : m % 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} Std.` : `${m / 60} Std.`;
const totalMin = r => r.total || (r.prep + r.cook) || 0;
function ago(iso) {
  const d = (Date.now() - new Date(iso)) / 864e5;
  if (d < 1) return 'heute';
  if (d < 2) return 'gestern';
  if (d < 7) return `vor ${Math.floor(d)} Tagen`;
  return new Date(iso).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: d > 300 ? 'numeric' : undefined });
}
const CAT_ICON = { kuchen: 'cake', brot: 'bread', kleingebaeck: 'cookie', herzhaft: 'pizza' };
function noImg(r) {
  return `<div class="noimg c-${r.category || 'x'}">${I(CAT_ICON[r.category] || 'whisk')}</div>`;
}
function cover(r) { return r.photos?.[0] ? `<img src="${photoUrl(r.photos[0])}" alt="" loading="lazy" decoding="async">` : noImg(r); }

// ---------------------------------------------------------------- Mengen umrechnen
const FR = { '½': .5, '¼': .25, '¾': .75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': .125 };
const UNIT_RE = /^(kg|g|mg|ml|l|cl|dl|EL|TL|Msp\.?|Prisen?|Pck\.?|Päckchen|Tassen?|Becher|Dosen?|Bund|Stück|Stk\.?|Zehen?|Scheiben?|Gläser|Glas|Handvoll|Würfel|Blätter|Blatt|Zweige?|Stangen?|Knollen?|Köpfe|Kopf|cups?|tbsp|tsp|oz|lb)(?=[\s,.)]|$)/i;
const NUM = String.raw`(?:\d+\s+\d\/\d|\d+\/\d+|\d+(?:[.,]\d+)?|[½¼¾⅓⅔⅛])`;
const QTY_RE = new RegExp(String.raw`^(ca\.\s*|etwa\s+)?(${NUM})(?:\s*(?:-|–|bis)\s*(${NUM}))?\s*`, 'i');
function num(s) {
  s = String(s).trim();
  if (FR[s] !== undefined) return FR[s];
  let m = s.match(/^(\d+)\s+(\d)\/(\d)$/);
  if (m) return +m[1] + m[2] / m[3];
  m = s.match(/^(\d+)\/(\d+)$/);
  if (m) return m[1] / m[2];
  return parseFloat(s.replace(',', '.'));
}
function parseIng(line) {
  const m = line.match(QTY_RE);
  if (!m) return { q: null, unit: '', rest: line };
  let rest = line.slice(m[0].length);
  const u = rest.match(UNIT_RE);
  let unit = '';
  if (u) { unit = u[0]; rest = rest.slice(u[0].length).trimStart(); }
  return { pre: m[1] || '', q: [num(m[2]), m[3] ? num(m[3]) : null], unit, rest };
}
function niceFrac(n) {
  const w = Math.floor(n + 1e-9), f = n - w;
  const opts = [[0, ''], [.25, '¼'], [1 / 3, '⅓'], [.5, '½'], [2 / 3, '⅔'], [.75, '¾'], [1, '']];
  let best = opts[0];
  for (const o of opts) if (Math.abs(f - o[0]) < Math.abs(f - best[0])) best = o;
  const whole = w + (best[0] === 1 ? 1 : 0);
  if (!best[1]) return String(whole);
  return (whole ? whole + ' ' : '') + best[1];
}
function fmtQty(n, unit) {
  const u = unit.toLowerCase();
  if (['g', 'ml'].includes(u) && n >= 1000) return fmtQty(n / 1000, u === 'g' ? 'kg' : 'l');
  if (['kg', 'l'].includes(u) && n < 1) return fmtQty(n * 1000, u === 'kg' ? 'g' : 'ml');
  let s;
  if (['g', 'ml', 'mg'].includes(u)) s = String(n < 10 ? Math.round(n * 2) / 2 : n < 100 ? Math.round(n) : Math.round(n / 5) * 5);
  else if (['kg', 'l', 'cl', 'dl'].includes(u)) s = String(Math.round(n * 100) / 100);
  else s = niceFrac(n);
  return [s.replace('.', ','), unit];
}
function ingHtml(line, f) {
  const p = parseIng(line);
  if (!p.q || isNaN(p.q[0])) return `<span class="it">${esc(line)}</span>`;
  let q;
  if (f === 1) q = line.slice(0, line.length - p.rest.length).trim();
  else {
    const a = fmtQty(p.q[0] * f, p.unit), b = p.q[1] ? fmtQty(p.q[1] * f, p.unit) : null;
    q = p.pre + a[0] + (b ? '–' + b[0] : '') + (b ? (b[1] ? ' ' + b[1] : '') : (a[1] ? ' ' + a[1] : ''));
  }
  q = q.replace(/(^|\s|–)(\d)\/(\d)(?=\s|$|–)/g, (m, a, n, d) => a + ({ '1/2': '½', '1/4': '¼', '3/4': '¾', '1/3': '⅓', '2/3': '⅔', '1/8': '⅛' }[n + '/' + d] || n + '/' + d));
  return `<span class="it"><span class="q">${esc(q)}</span> ${esc(p.rest)}</span>`;
}
const lines = s => String(s || '').split('\n').map(l => l.trim()).filter(Boolean);
const isHead = l => /^#+\s*/.test(l);
const headText = l => l.replace(/^#+\s*/, '');
function ingKey(line) {
  const rest = parseIng(line).rest.replace(/\(.*?\)/g, '');
  const words = rest.split(/[\s,]+/).filter(w => w.length > 2);
  const noun = words.find(w => /^[A-ZÄÖÜ]/.test(w)) || words[0];
  return noun ? fold(noun).slice(0, Math.max(4, noun.length - 2)) : '';
}

// Zeiten in Schritten → Timer
const TIME_RE = /(\d+(?:[.,]\d+)?)(?:\s*(?:-|–|bis)\s*(\d+(?:[.,]\d+)?))?\s*(Minuten|Minute|Min\.?|Std\.?|Stunden?|Sekunden|Sek\.?|minutes?|mins?|hours?|hrs?)(?![a-zäöü])/gi;
function stepHtml(text, rid, idx) {
  let out = '', last = 0, k = 0;
  for (const m of text.matchAll(TIME_RE)) {
    const n = num(m[1]);
    const u = m[3].toLowerCase();
    const sec = Math.round(n * (/^(std|stunde|hour|hr)/.test(u) ? 3600 : /^(sek)/.test(u) ? 1 : 60));
    if (!sec) continue;
    out += esc(text.slice(last, m.index)) + `<button class="tmr" data-act="timer" data-sec="${sec}" data-label="Schritt ${idx + 1}" data-rid="${rid}">${I('timer')}${esc(m[0])}</button>`;
    last = m.index + m[0].length;
    k++;
  }
  return out + esc(text.slice(last));
}

// ---------------------------------------------------------------- Toast, Menüs, Hinweise
let toastT;
function toast(msg, action) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button id="toast-act">${esc(action.label)}</button>` : ''}`;
  t.classList.add('on');
  if (action) $('#toast-act').onclick = () => { t.classList.remove('on'); action.run(); };
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('on'), action ? 5500 : 2600);
}
function alertBox({ title, text = '', buttons = [{ label: 'OK' }] }) {
  return new Promise(res => {
    const el = document.createElement('div');
    el.className = 'alert';
    el.innerHTML = `<div class="alert-box glass" role="alertdialog"><h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ''}
      <div class="acts">${buttons.map((b, i) => `<button data-i="${i}" class="${b.danger ? 'danger' : ''}">${esc(b.label)}</button>`).join('')}</div></div>`;
    document.body.append(el);
    el.addEventListener('click', e => {
      const b = e.target.closest('button[data-i]');
      if (!b && e.target !== el) return;
      el.remove();
      res(b ? buttons[+b.dataset.i].value ?? +b.dataset.i : null);
    });
  });
}
const confirmBox = (title, text, label = 'Löschen') =>
  alertBox({ title, text, buttons: [{ label: 'Abbrechen', value: false }, { label, value: true, danger: true }] });
function menu(anchor, items) {
  const r = anchor.getBoundingClientRect();
  const scrim = document.createElement('div');
  scrim.className = 'menu-scrim';
  const m = document.createElement('div');
  m.className = 'menu glass';
  m.innerHTML = items.map((it, i) => it === '-' ? '<hr>' : `<button data-i="${i}" class="${it.danger ? 'danger' : ''}">${esc(it.label)}${it.icon ? I(it.icon) : ''}</button>`).join('');
  document.body.append(scrim, m);
  const w = m.offsetWidth, h = m.offsetHeight;
  let top = r.bottom + 8, left = Math.min(window.innerWidth - w - 12, Math.max(12, r.right - w));
  if (top + h > window.innerHeight - 20) { top = Math.max(12, r.top - h - 8); m.style.transformOrigin = 'bottom right'; }
  Object.assign(m.style, { top: top + 'px', left: left + 'px' });
  const close = () => { m.remove(); scrim.remove(); };
  scrim.onclick = close;
  m.onclick = e => { const b = e.target.closest('button'); if (!b) return; close(); items[+b.dataset.i].run(); };
}

// ---------------------------------------------------------------- Sheets
const sheets = [];
function openSheet(html, { full = false, locked = false, onClose } = {}) {
  const el = document.createElement('div');
  el.className = 'sheet' + (full ? ' full' : '');
  el.innerHTML = `<div class="scrim"></div><div class="panel" role="dialog" aria-modal="true"><div class="grab"><i></i></div>${html}</div>`;
  $('#sheets').append(el);
  const sh = { el, locked, onClose, close: () => closeSheet(sh) };
  sheets.push(sh);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('open')));
  if (!locked) $('.scrim', el).onclick = () => sh.tryClose ? sh.tryClose() : sh.close();
  dragToClose(sh);
  document.body.style.overflow = 'hidden';
  return sh;
}
function closeSheet(sh) {
  const i = sheets.indexOf(sh);
  if (i < 0) return;
  sheets.splice(i, 1);
  sh.el.classList.remove('open');
  setTimeout(() => sh.el.remove(), 420);
  if (!sheets.length && !$('.cook')) document.body.style.overflow = '';
  sh.onClose?.();
}
const topSheet = () => sheets[sheets.length - 1];
function dragToClose(sh) {
  const g = $('.grab', sh.el), panel = $('.panel', sh.el);
  let y0 = null, dy = 0;
  g.addEventListener('pointerdown', e => { if (sh.locked) return; y0 = e.clientY; dy = 0; g.setPointerCapture(e.pointerId); sh.el.classList.add('drag'); });
  g.addEventListener('pointermove', e => { if (y0 === null) return; dy = Math.max(0, e.clientY - y0); panel.style.transform = `translateY(${dy}px)`; });
  const end = () => {
    if (y0 === null) return;
    y0 = null; sh.el.classList.remove('drag'); panel.style.transform = '';
    if (dy > 110) sh.tryClose ? sh.tryClose() : sh.close();
  };
  g.addEventListener('pointerup', end);
  g.addEventListener('pointercancel', end);
}
const sheetHead = (title, { left = '', right = '' } = {}) =>
  `<div class="sh-head"><div>${left}</div><h2>${esc(title)}</h2><div class="r">${right || '<button class="nbtn x" data-act="closeSheet" aria-label="Schließen">' + I('x') + '</button>'}</div></div>`;

// ---------------------------------------------------------------- Navigationsleiste & Router
function setNav({ left = '', title = '', right = '', hero = false } = {}) {
  $('#nav-l').innerHTML = left;
  $('#nav-title').textContent = title;
  $('#nav-r').innerHTML = right;
  $('#navbar').classList.toggle('hero-mode', hero);
  onScroll();
}
const backBtn = (to = '#/') => `<button class="nbtn back glass" data-act="back" data-to="${to}" aria-label="Zurück">${I('back')}</button>`;
function onScroll() {
  const nb = $('#navbar'), y = window.scrollY;
  nb.classList.toggle('scrolled', y > 40);
  const hero = $('.hero');
  nb.classList.toggle('over-hero', !!hero && y < hero.offsetHeight - 110);
}
addEventListener('scroll', onScroll, { passive: true });

function parseRoute() {
  const h = location.hash.replace(/^#\/?/, '');
  const [a, b] = h.split('/');
  return { name: a || 'rezepte', id: b ? decodeURIComponent(b) : '' };
}
let lastHash = '', depthOf = r => (['r', 's'].includes(r.name) ? 1 : 0);
let lastRoute = parseRoute();
function render() {
  if (!ME) return;
  const r = parseRoute();
  const main = $('#main');
  const same = location.hash === lastHash;
  if (!same) UI.scroll[lastHash] = window.scrollY;
  const views = { rezepte: viewRecipes, r: viewRecipe, sammlungen: viewCollections, s: viewCollection, suche: viewSearch, mehr: viewMore };
  (views[r.name] || viewRecipes)(main, r);
  const tab = r.name === 'r' ? (UI.from || 'rezepte') : r.name === 's' ? 'sammlungen' : r.name;
  $$('#tabbar [data-tab]').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  const on = $(`.tabs a[data-tab="${tab}"]`), lens = $('#lens');
  if (on) { lens.style.opacity = 1; lens.style.transform = `translateX(${on.offsetLeft - 4}px)`; } else lens.style.opacity = 0;
  $('#tabbar').classList.toggle('away', r.name === 'r');
  if (!same) {
    const dir = depthOf(r) > depthOf(lastRoute) ? 'view-in' : depthOf(r) < depthOf(lastRoute) ? 'view-back' : 'fade-in';
    main.classList.remove('view-in', 'view-back', 'fade-in');
    void main.offsetWidth;
    main.classList.add(dir);
    window.scrollTo(0, UI.scroll[location.hash] || 0);
    lastHash = location.hash;
    lastRoute = r;
  }
  onScroll();
}
UI.pushed = 0;
addEventListener('hashchange', () => { const r = parseRoute(); UI.pushed = depthOf(r) > depthOf(lastRoute) ? UI.pushed + 1 : Math.max(0, UI.pushed - 1); render(); });

// ---------------------------------------------------------------- Ansicht: Rezepte
function recipeCard(r, opts = {}) {
  const meta = [r.oven_temp ? `${r.oven_temp} °C` : '', fmtMin(totalMin(r)), r.by === ME ? 'von dir' : r.by].filter(Boolean).join(' · ');
  return `<a class="card" href="#/r/${r.id}" data-from="${opts.from || 'rezepte'}"><div class="ph">${cover(r)}${isFav(r.id) ? `<span class="fav">${I('heartF')}</span>` : ''}</div>
    <h3>${opts.mark ? opts.mark(r.title) : esc(r.title)}</h3><div class="meta">${esc(meta)}</div></a>`;
}
function sortRecipes(list) {
  const by = { neu: (a, b) => b.created.localeCompare(a.created), az: (a, b) => a.title.localeCompare(b.title, 'de'),
    schnell: (a, b) => (totalMin(a) || 1e9) - (totalMin(b) || 1e9) };
  return [...list].sort(by[UI.sort] || by.neu);
}
function topTags(n = 10) {
  const c = {};
  S.recipes.forEach(r => r.tags.forEach(t => { c[t] = (c[t] || 0) + 1; }));
  return Object.entries(c).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(x => x[0]);
}
function viewRecipes(main) {
  setNav({ title: 'Rezepte', right: `<button class="nbtn glass" data-act="sortMenu" aria-label="Sortieren">${I('sort')}</button><button class="nbtn accent" data-act="add" aria-label="Rezept hinzufügen">${I('plus')}</button>` });
  const f = UI.filter;
  let list = S.recipes;
  if (f === 'fav') list = list.filter(r => isFav(r.id));
  else if (f === 'mine') list = list.filter(r => r.by === ME);
  else if (f.startsWith('cat:')) list = list.filter(r => r.category === f.slice(4));
  else if (f.startsWith('tag:')) list = list.filter(r => r.tags.includes(f.slice(4)));
  list = sortRecipes(list);
  const people = new Set(S.recipes.map(r => r.by)).size;
  const usedCats = CATS.filter(([k]) => S.recipes.some(r => r.category === k));
  const chips = [['alle', 'Alle']].concat(usedCats.map(([k, l]) => ['cat:' + k, l]), [['fav', 'Favoriten', 'heart'], ['mine', 'Von mir']], topTags(5).map(t => ['tag:' + t, t]));
  if (!S.recipes.length) {
    main.innerHTML = `<div class="large"><div><h1>Rezepte</h1></div></div>
      <div class="empty-state"><div class="big">${I('whisk')}</div><h2>Noch keine Backrezepte</h2>
      <p>Füg einen Link von Chefkoch &amp; Co. ein, fotografier Omas Rezeptkarte oder kopier ein Rezept aus WhatsApp.</p>
      <button class="btn primary" data-act="add">${I('plus')} Erstes Rezept einfügen</button></div>`;
    return;
  }
  main.innerHTML = `<div class="large"><div><h1>Rezepte</h1><div class="sub">${S.recipes.length} ${S.recipes.length === 1 ? 'Rezept' : 'Rezepte'}${people > 1 ? ` von ${people} Leuten` : ''}</div></div></div>
    <div class="chips">${chips.map(([k, l, ic]) => `<button class="chip ${f === k ? 'on' : ''}" data-act="filter" data-f="${esc(k)}">${ic ? I(ic) : ''}${esc(l)}</button>`).join('')}</div>
    ${list.length ? `<div class="grid">${list.map(r => recipeCard(r)).join('')}</div>`
      : `<div class="empty-state"><p>${f === 'fav' ? 'Noch keine Favoriten. Tipp auf das Herz bei einem Rezept.' : f === 'mine' ? 'Du hast noch kein Rezept eingestellt.' : 'Nichts gefunden.'}</p>${f === 'mine' ? `<button class="btn primary" data-act="add">${I('plus')} Rezept einfügen</button>` : ''}</div>`}`;
}

// ---------------------------------------------------------------- Ansicht: einzelnes Rezept
function viewRecipe(main, { id }) {
  const r = recipe(id);
  if (!r) {
    setNav({ left: backBtn() });
    main.innerHTML = `<div class="empty-state" style="padding-top:80px"><div class="big">${I('book')}</div><h2>Rezept nicht gefunden</h2><p>Vielleicht wurde es gelöscht. Schau im Papierkorb unter „Mehr“.</p></div>`;
    return;
  }
  const back = UI.from === 'sammlungen' && UI.fromCol ? `#/s/${UI.fromCol}` : UI.from === 'suche' ? '#/suche' : '#/';
  setNav({
    left: backBtn(back), title: r.title, hero: true,
    right: `<div class="nbtn-group glass"><button class="nbtn ${isFav(r.id) ? 'on' : ''}" data-act="fav" data-id="${r.id}" aria-label="Favorit">${I(isFav(r.id) ? 'heartF' : 'heart')}</button><button class="nbtn" data-act="recipeMenu" data-id="${r.id}" aria-label="Mehr">${I('more')}</button></div>`,
  });
  const base = r.servings || 0;
  const cur = UI.scale[r.id] ?? (base || 1);
  const f = base ? cur / base : cur;
  const checked = UI.checked[r.id] || (UI.checked[r.id] = new Set());
  const ings = lines(r.ingredients), steps = lines(r.steps);
  const seg = UI.seg[r.id] || 'ing';
  const facts = [];
  if (r.prep) facts.push([fmtShort(r.prep), 'Arbeitszeit']);
  if (r.cook) facts.push([fmtShort(r.cook), 'Backzeit']);
  if (totalMin(r) && (r.prep && r.cook ? r.total : !(r.prep || r.cook))) facts.push([fmtShort(totalMin(r)), 'Gesamt']);
  if (base) facts.push([String(base), r.yield || (base === 1 ? 'Portion' : 'Portionen')]);
  const photos = r.photos.length ? r.photos : [];
  let n = 0;
  main.innerHTML = `
    <div class="hero">${photos.length > 1 ? `<div class="hero-scroll">${photos.map(p => `<img src="${photoUrl(p)}" alt="">`).join('')}</div><div class="dots">${photos.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>`
      : photos.length ? `<img src="${photoUrl(photos[0])}" alt="">` : noImg(r)}</div>
    <div class="sheetbody">
      <div class="r-head"><h1>${esc(r.title)}</h1>
        <div class="r-by">${r.category ? `<button class="cat-pill" data-act="filter" data-f="cat:${r.category}" data-go="1">${esc(catName(r.category))}</button>` : ''}${r.by === ME ? 'Von dir' : 'Von ' + esc(r.by)}${r.source ? ` · ${/^https?:/.test(r.source) ? `<a href="${esc(r.source)}" target="_blank" rel="noopener noreferrer">${esc(domain(r.source))}</a>` : esc(r.source)}` : ''}</div>
        ${r.description ? `<p class="r-desc">${esc(r.description)}</p>` : ''}</div>
      ${ovenHtml(r)}
      ${facts.length ? `<div class="facts">${facts.map(([b, s]) => `<div class="fact"><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('')}</div>` : ''}
      ${r.tags.length ? `<div class="r-tags">${r.tags.map(t => `<button class="tag" data-act="tagFilter" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}
      ${steps.length ? `<div class="cook-row"><button class="cook-btn" data-act="cook" data-id="${r.id}">${I('whisk')} Jetzt backen</button><button class="plan-btn" data-act="plan" data-id="${r.id}" aria-label="Zeitplan">${I('calendar')}<span>Zeitplan</span></button></div>` : ''}
      <div class="seg ${seg === 'steps' ? 'right' : ''}"><span class="knob"></span><button data-act="seg" data-id="${r.id}" data-v="ing">Zutaten</button><button data-act="seg" data-id="${r.id}" data-v="steps">Zubereitung</button></div>
      <div class="cols ${seg === 'steps' ? 'show-steps' : 'show-ing'}">
        <section class="ing-col">
          <div class="col-h"><h2>Zutaten</h2>
            <div class="stepper"><button data-act="scale" data-id="${r.id}" data-d="-1" ${cur <= (base ? 1 : .5) ? 'disabled' : ''} aria-label="Weniger">${I('minus')}</button>
            <output>${base ? `${cur} ${esc(r.yield || 'Port.')}` : `× ${String(cur).replace('.', ',')}`}</output>
            <button data-act="scale" data-id="${r.id}" data-d="1" aria-label="Mehr">${I('plus')}</button></div></div>
          ${ings.length ? `<ul class="ings">${ings.map((l, i) => isHead(l) ? `<li class="h">${esc(headText(l))}</li>`
            : `<li class="${checked.has(i) ? 'done' : ''}" data-act="check" data-id="${r.id}" data-i="${i}"><span class="ck">${I('check')}</span>${ingHtml(l, f)}</li>`).join('')}</ul>`
            : '<p style="color:var(--label2)">Keine Zutaten eingetragen.</p>'}
        </section>
        <section class="step-col">
          <div class="col-h"><h2>Zubereitung</h2></div>
          <ol class="steps">${steps.map((s, i) => isHead(s) ? `<li class="h">${esc(headText(s))}</li>`
            : `<li data-act="stepFocus" data-i="${i}"><span class="n">${++n}</span><span>${stepHtml(s, r.id, n - 1)}</span></li>`).join('')}</ol>
        </section>
      </div>
      ${r.notes ? `<div class="note-card"><h3>${I('note')} Notizen &amp; Tipps</h3><p>${esc(r.notes)}</p></div>` : ''}
      ${colsOf(r.id).length ? `<div class="r-tags" style="padding-top:22px">${colsOf(r.id).map(c => `<a class="tag" href="#/s/${c.id}">${I('folder')}&nbsp;${esc(c.name)}</a>`).join('')}</div>` : ''}
      <div class="r-foot">Eingestellt ${ago(r.created)}${r.updated !== r.created ? ` · geändert ${ago(r.updated)}` : ''}</div>
    </div>`;
  const hs = $('.hero-scroll', main);
  if (hs) hs.addEventListener('scroll', () => { const i = Math.round(hs.scrollLeft / hs.clientWidth); $$('.hero .dots i', main).forEach((d, k) => d.classList.toggle('on', k === i)); }, { passive: true });
}
function ovenHtml(r) {
  if (!r.oven_temp && !r.oven_mode) return '';
  const alt = ovenAlt(r), useAlt = alt && UI.ovenAlt?.[r.id];
  const t = useAlt ? alt[0] : r.oven_temp, m = useAlt ? alt[1] : r.oven_mode;
  return `<div class="oven"><span class="oi">${I('flame')}</span><div class="grow"><b>${t ? t + ' °C' : 'Backofen'}</b>
    <span>${esc([MODES[m], r.oven_rack ? 'Einschub ' + RACKS[r.oven_rack] : ''].filter(Boolean).join(' · ') || 'vorheizen')}${useAlt ? ' · umgerechnet' : ''}</span></div>
    ${alt ? `<button class="swap" data-act="ovenSwap" data-id="${r.id}">${I('swap')}${useAlt ? esc(MODES[r.oven_mode]) : esc(MODES[alt[1]])}</button>` : ''}</div>`;
}
const colsOf = id => S.collections.filter(c => c.recipes.includes(id));

// ---------------------------------------------------------------- Ansicht: Sammlungen
function mosaic(ids, cls = '') {
  const rs = ids.map(recipe).filter(Boolean);
  const withPh = rs.filter(r => r.photos.length);
  const pick = (withPh.length >= 4 ? withPh : rs).slice(0, 4);
  if (!pick.length) return `<div class="mosaic ${cls}"><div class="empty">${I(cls === 'fav' ? 'heart' : 'folder')}</div></div>`;
  if (pick.length < 4) return `<div class="mosaic one ${cls}"><div>${cover(pick[0])}</div></div>`;
  return `<div class="mosaic ${cls}">${pick.map(r => `<div>${cover(r)}</div>`).join('')}</div>`;
}
function viewCollections(main) {
  setNav({ title: 'Sammlungen', right: `<button class="nbtn accent" data-act="newCollection" aria-label="Neue Sammlung">${I('plus')}</button>` });
  const favs = myFavs().filter(recipe);
  const cols = [...S.collections].sort((a, b) => (b.by === ME) - (a.by === ME) || a.name.localeCompare(b.name, 'de'));
  main.innerHTML = `<div class="large"><div><h1>Sammlungen</h1><div class="sub">Für alle sichtbar, verwalten kann sie, wer sie angelegt hat</div></div></div>
    <div class="cgrid">
      <a class="ccard" href="#/s/fav">${mosaic(favs, 'fav')}<h3>Meine Favoriten</h3><div class="meta">${favs.length} ${favs.length === 1 ? 'Rezept' : 'Rezepte'} · nur für dich</div></a>
      ${cols.map(c => `<a class="ccard" href="#/s/${c.id}">${mosaic(c.recipes)}<h3>${esc(c.name)}</h3><div class="meta">${c.recipes.filter(recipe).length === 1 ? "1 Rezept" : c.recipes.filter(recipe).length + " Rezepte"} · ${c.by === ME ? 'von dir' : esc(c.by)}</div></a>`).join('')}
      <button class="ccard" data-act="newCollection" style="text-align:left"><div class="mosaic"><div class="empty">${I('folderPlus')}</div></div><h3 style="color:var(--accent)">Neue Sammlung</h3><div class="meta">z. B. „Weihnachten“</div></button>
    </div>`;
}
function viewCollection(main, { id }) {
  const fav = id === 'fav';
  const c = fav ? { id: 'fav', name: 'Meine Favoriten', by: ME, recipes: myFavs() } : S.collections.find(x => x.id === id);
  if (!c) { location.hash = '#/sammlungen'; return; }
  UI.fromCol = id;
  const rs = c.recipes.map(recipe).filter(Boolean);
  setNav({ left: backBtn('#/sammlungen'), title: c.name, right: !fav && c.by === ME ? `<button class="nbtn glass" data-act="colMenu" data-id="${c.id}" aria-label="Mehr">${I('more')}</button>` : '' });
  main.innerHTML = `<div class="large"><div><h1>${esc(c.name)}</h1><div class="sub">${fav ? 'Nur für dich' : c.by === ME ? 'Von dir' : 'Von ' + esc(c.by)} · ${rs.length} ${rs.length === 1 ? 'Rezept' : 'Rezepte'}</div></div></div>
    ${rs.length ? `<div class="grid">${rs.map(r => recipeCard(r, { from: 'sammlungen' })).join('')}</div>`
      : `<div class="empty-state"><div class="big">${I(fav ? 'heart' : 'folder')}</div><p>${fav ? 'Tipp bei einem Rezept auf das Herz, dann landet es hier.' : 'Öffne ein Rezept und wähl ⋯ → „Zu Sammlung hinzufügen“.'}</p></div>`}`;
}

// ---------------------------------------------------------------- Ansicht: Suche
function searchRank(r, toks) {
  const t = fold(r.title), all = fold([r.title, r.tags.join(' '), r.ingredients, r.by, r.description, r.notes].join(' '));
  if (!toks.every(k => all.includes(k))) return -1;
  return toks.reduce((s, k) => s + (t.includes(k) ? 3 : 0) + (fold(r.tags.join(' ')).includes(k) ? 2 : 0), 0);
}
function viewSearch(main) {
  setNav({ title: 'Suche' });
  main.innerHTML = `<div class="large"><div><h1>Suche</h1></div></div>
    <label class="searchbar">${I('search')}<input id="q" type="search" placeholder="Rezept, Zutat, Person …" value="${esc(UI.search)}" autocomplete="off" enterkeyhint="search">
    <button class="clear" data-act="clearSearch" ${UI.search ? '' : 'hidden'} aria-label="Löschen">${I('x')}</button></label>
    <div id="sres"></div>`;
  const q = $('#q');
  q.addEventListener('input', () => { UI.search = q.value; $('.clear', main).hidden = !q.value; searchResults(); });
  searchResults();
  if (!UI.search && matchMedia('(hover: hover)').matches) q.focus();
}
function searchResults() {
  const el = $('#sres');
  if (!el) return;
  const toks = fold(UI.search).split(/\s+/).filter(Boolean);
  if (!toks.length) {
    const tags = topTags(24);
    const recent = sortRecipes(S.recipes).slice(0, 6);
    el.innerHTML = `${tags.length ? `<div class="section-h"><h2>Stöbern</h2></div><div class="r-tags" style="padding-top:0">${tags.map(t => `<button class="tag" data-act="searchTag" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}
      ${S.people.length > 1 ? `<div class="section-h"><h2>Von</h2></div><div class="r-tags" style="padding-top:0">${S.people.filter(p => S.recipes.some(r => r.by === p)).map(p => `<button class="tag" data-act="searchTag" data-t="${esc(p)}">${esc(p)}</button>`).join('')}</div>` : ''}
      ${recent.length ? `<div class="section-h"><h2>Zuletzt eingestellt</h2></div><div class="grid">${recent.map(r => recipeCard(r, { from: 'suche' })).join('')}</div>` : ''}`;
    return;
  }
  const hits = S.recipes.map(r => [r, searchRank(r, toks)]).filter(x => x[1] >= 0).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  const rx = new RegExp('(' + toks.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi');
  const mark = s => esc(s).replace(rx, '<mark class="mark">$1</mark>');
  el.innerHTML = hits.length ? `<div class="grid">${hits.map(r => recipeCard(r, { from: 'suche', mark })).join('')}</div>`
    : `<div class="empty-state"><p>Kein Rezept passt zu „${esc(UI.search)}“.</p></div>`;
}

// ---------------------------------------------------------------- Ansicht: Mehr
function viewMore(main) {
  setNav({ title: 'Mehr' });
  const mine = S.recipes.filter(r => r.by === ME).length;
  const ai = S.ai || {};
  main.innerHTML = `<div class="large"><div><h1>Mehr</h1></div></div>
    <div class="me-card">${avatar(ME)}<div class="grow" style="flex:1"><b>${esc(ME)}</b><span>${mine} ${mine === 1 ? 'Rezept' : 'Rezepte'} eingestellt</span></div><button class="btn" style="height:36px;padding:0 14px;font-size:15px" data-act="rename">Ändern</button></div>
    <div class="list-h">Miteinander</div>
    <div class="list">
      <button class="row" data-act="invite"><span class="ico" style="background:#7A8B6F">${I('qr')}</span><span class="grow"><span class="t">Leute einladen</span><span class="s">QR-Code oder Link, ohne Konto und Passwort</span></span>${I('chev', 'chev')}</button>
      <button class="row" data-act="peopleList"><span class="ico" style="background:#6F6A80">${I('people')}</span><span class="grow"><span class="t">Wer ist dabei</span></span><span class="v">${S.people.length}</span>${I('chev', 'chev')}</button>
    </div>
    <div class="list-h">Rezepte einfügen</div>
    <div class="list">
      <button class="row" data-act="shareSetup"><span class="ico" style="background:#5E7487">${I('share')}</span><span class="grow"><span class="t">Aus Safari, Chrome &amp; Co. teilen</span><span class="s">Kurzbefehl fürs iPhone, Lesezeichen für den Computer</span></span>${I('chev', 'chev')}</button>
      <button class="row" data-act="aiSetup"><span class="ico" style="background:linear-gradient(120deg,#6F6577,#9A6A42)">${I('sparkle')}</span><span class="grow"><span class="t">KI-Erkennung</span><span class="s">Fotos von Backbüchern und Rezeptkarten lesen</span></span><span class="v">${ai.ready ? 'An' : 'Aus'}</span>${I('chev', 'chev')}</button>
    </div>
    <div class="list-h">Daten</div>
    <div class="list">
      <button class="row" data-act="trash"><span class="ico" style="background:#8A8580">${I('trash')}</span><span class="grow"><span class="t">Papierkorb</span></span><span class="v">${S.trash.length || ''}</span>${I('chev', 'chev')}</button>
      <button class="row" data-act="backups"><span class="ico" style="background:#A27C5B">${I('restore')}</span><span class="grow"><span class="t">Sicherungen</span><span class="s">Der Server sichert automatisch</span></span>${I('chev', 'chev')}</button>
      <a class="row" href="/api/export" download><span class="ico" style="background:#5F8582">${I('download')}</span><span class="grow"><span class="t">Alles exportieren</span><span class="s">Alle Rezepte als JSON-Datei</span></span></a>
    </div>
    <p class="r-foot">Löffele ${esc(S.version_app || '')} · selbst gehostet · <a href="https://github.com/yosip9999/loeffele" target="_blank" rel="noopener">GitHub</a></p>`;
}

// ---------------------------------------------------------------- Hinzufügen: ein Feld für alles
const addState = { images: [] };
function openAdd(prefill = {}) {
  if (topSheet()?.kind === 'add') return topSheet();
  addState.images = [];
  const ai = S.ai?.ready;
  const sh = openSheet(sheetHead('Rezept hinzufügen') + `<div class="sh-body" id="add-body">
    <button class="paste-btn" data-act="pasteClip">${I('paste')} Einfügen</button>
    <p class="sh-sub" style="margin:10px 28px 12px;font-size:14px">Link oder Rezepttext kopieren, dann hier tippen.</p>
    <div class="add-box" id="add-box">
      <div class="thumbs" id="add-thumbs" hidden></div>
      <textarea id="add-in" rows="3" placeholder="…oder hier eintippen bzw. einfügen: Link, Rezepttext aus WhatsApp, E-Mail, Webseite …" autocapitalize="sentences"></textarea>
      <div class="add-bar"><span class="hint" id="add-hint">${ai ? `<span class="ai-badge">${I('sparkle')}KI</span> erkennt Zutaten und Schritte` : 'Zutaten und Schritte werden automatisch erkannt'}</span>
      <button class="btn primary" id="add-go" data-act="addGo" disabled>Übernehmen</button></div>
    </div>
    <div class="opts">
      <button class="opt" data-act="addPhotos"><span class="oi" style="background:linear-gradient(135deg,#6F6577,#8F7F98)">${I('camera')}</span><b>Foto${ai ? ' <span class="ai-badge">KI</span>' : ''}</b><span>Backbuch, Rezeptkarte, Screenshot</span></button>
      <button class="opt" data-act="addManual"><span class="oi" style="background:linear-gradient(135deg,#B08560,#86624A)">${I('pencil')}</span><b>Selbst schreiben</b><span>Leeres Rezept anlegen</span></button>
    </div>
    <div class="list" style="margin-top:14px"><button class="row plain" data-act="shareSetup"><span class="grow"><span class="t" style="font-size:15px">Direkt aus Safari oder Chrome teilen</span><span class="s">So landet ein Rezept mit zwei Tipps in Löffele</span></span>${I('chev', 'chev')}</button></div>
  </div>`, { full: false });
  sh.kind = 'add';
  const ta = $('#add-in', sh.el), box = $('#add-box', sh.el);
  const upd = () => {
    const v = ta.value.trim();
    $('#add-go', sh.el).disabled = !v && !addState.images.length;
    $('#add-go', sh.el).textContent = addState.images.length ? 'Foto erkennen' : isUrl(v) ? 'Laden' : 'Übernehmen';
    ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, innerHeight * .4) + 'px';
  };
  ta.addEventListener('input', upd);
  ta.addEventListener('focus', () => box.classList.add('focus'));
  ta.addEventListener('blur', () => box.classList.remove('focus'));
  ta.addEventListener('paste', e => {
    const files = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/'));
    if (files.length) { e.preventDefault(); addImages(files); return; }
    const t = e.clipboardData?.getData('text') || '';
    if (isUrl(t) && !ta.value.trim()) { e.preventDefault(); ta.value = t.trim(); upd(); startImport({ text: t.trim() }); }
  });
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); $('#add-go', sh.el).click(); } });
  sh.upd = upd;
  if (prefill.text || prefill.url) {
    ta.value = prefill.url || prefill.text;
    upd();
    startImport({ text: ta.value });
  } else if (prefill.files) addImages(prefill.files);
  else if (matchMedia('(hover: hover)').matches) setTimeout(() => ta.focus(), 350);
  return sh;
}
async function addImages(files) {
  const sh = topSheet();
  if (!sh || sh.kind !== 'add') return;
  for (const f of [...files].slice(0, 4 - addState.images.length)) {
    try { addState.images.push(await shrink(f, 1800, .85)); } catch { toast('Ein Bild konnte nicht gelesen werden'); }
  }
  const th = $('#add-thumbs', sh.el);
  th.hidden = !addState.images.length;
  th.innerHTML = addState.images.map((d, i) => `<div class="th"><img src="${d}" alt=""><button data-act="addRmImg" data-i="${i}" aria-label="Entfernen">${I('x')}</button></div>`).join('');
  $('#add-in', sh.el).placeholder = addState.images.length ? 'Optional: Hinweis dazu, z. B. „Nur das untere Rezept“' : $('#add-in', sh.el).placeholder;
  sh.upd();
  if (!S.ai?.ready && addState.images.length) noAiForPhotos();
}
function noAiForPhotos() {
  alertBox({
    title: 'Fotos brauchen die KI-Erkennung',
    text: 'Sie ist auf diesem Server noch nicht eingerichtet. Ohne KI klappt es so: Foto in der Fotos-App öffnen, lange auf den Text drücken → „Alles auswählen“ → „Kopieren“ und dann hier einfügen.',
    buttons: [{ label: 'Später', value: 0 }, { label: 'KI einrichten', value: 1 }],
  }).then(v => { if (v === 1) openAiSetup(); });
}
async function startImport({ text = '' } = {}) {
  const sh = topSheet();
  if (!sh || sh.kind !== 'add') return;
  const images = [...addState.images];
  const url = isUrl(text) ? text.trim() : '';
  if (images.length && !S.ai?.ready) return noAiForPhotos();
  const body = $('#add-body', sh.el);
  const kids = [...body.children];
  const msgs = images.length ? ['Die KI liest das Rezept …', 'Das dauert meist 10–30 Sekunden.']
    : url ? [`Lade ${esc(domain(url.startsWith('http') ? url : 'https://' + url)) || 'Webseite'} …`, 'Zutaten, Schritte und Foto werden übernommen.']
      : S.ai?.ready ? ['Die KI sortiert den Text …', 'Einen Moment.'] : ['Text wird aufgeteilt …', ''];
  kids.forEach(k => { k.hidden = true; });
  const work = document.createElement('div');
  work.className = 'working';
  work.innerHTML = `<div class="spinner"></div><b>${msgs[0]}</b><p>${msgs[1]}</p>`;
  body.append(work);
  try {
    let r;
    if (images.length) r = await http('/api/import/ai', { images, text });
    else if (url) r = await http('/api/import/url', { url });
    else r = await http('/api/import/text', { text, ai: !!S.ai?.ready });
    if (!sheets.includes(sh)) return;
    sh.close();
    const fromPhoto = images.length ? images : null;
    openEditor(r.draft, { imported: images.length ? 'photo' : url ? 'url' : 'text', aiImages: fromPhoto });
  } catch (e) {
    if (!sheets.includes(sh)) return;
    work.remove();
    kids.forEach(k => { k.hidden = k.id === 'add-thumbs' ? !addState.images.length : false; });
    const tip = url ? 'Tipp: Öffne die Seite, markiere das Rezept, kopiere es und füg den Text hier ein.' : '';
    alertBox({ title: 'Das hat nicht geklappt', text: e.message + (tip ? '\n\n' + tip : '') });
  }
}
async function pasteFromClipboard() {
  const sh = topSheet()?.kind === 'add' ? topSheet() : openAdd();
  try {
    if (navigator.clipboard?.read) {
      const items = await navigator.clipboard.read();
      const imgs = [];
      let text = '';
      for (const it of items) {
        const it_img = it.types.find(t => t.startsWith('image/'));
        if (it_img) imgs.push(new File([await it.getType(it_img)], 'bild', { type: it_img }));
        else if (it.types.includes('text/plain') && !text) text = await (await it.getType('text/plain')).text();
      }
      if (imgs.length) { await addImages(imgs); if (S.ai?.ready) startImport({ text: '' }); return; }
      if (text) return useText(sh, text);
    }
    const text = await navigator.clipboard.readText();
    if (text) return useText(sh, text);
    toast('Die Zwischenablage ist leer');
  } catch {
    $('#add-in', sh.el)?.focus();
    toast('Bitte lange ins Feld tippen und „Einfügen“ wählen');
  }
}
function useText(sh, text) {
  const ta = $('#add-in', sh.el);
  ta.value = text.trim();
  sh.upd();
  if (isUrl(text) || text.trim().length > 30) startImport({ text: text.trim() });
}

// ---------------------------------------------------------------- Fotos verkleinern & hochladen
async function shrink(file, max = 1600, q = .85) {
  let src;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch {
    src = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(file); });
  }
  const w = src.width, h = src.height, sc = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * sc); c.height = Math.round(h * sc);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', q);
}
const uploadPhoto = async dataUrl => (await http('/api/photo', { data: dataUrl })).id;

// ---------------------------------------------------------------- Editor
function openEditor(draft = {}, { id = '', imported = '', aiImages = null, copyOf = '' } = {}) {
  const d = { title: '', description: '', ingredients: '', steps: '', notes: '', source: '', servings: 0, yield: '', prep: 0, cook: 0, total: 0, tags: [], photos: [], category: '', oven_temp: 0, oven_mode: '', oven_rack: '', ...draft };
  const st = { photos: [...d.photos], tags: [...d.tags], category: d.category || '' };
  const dup = !id ? S.recipes.find(r => (d.source && r.source && r.source.replace(/[?#].*$/, '') === d.source.replace(/[?#].*$/, '')) || (d.title && fold(r.title) === fold(d.title))) : null;
  const sugg = topTags(14);
  const sh = openSheet(sheetHead(id ? 'Rezept bearbeiten' : 'Neues Rezept', {
    left: '<button class="nbtn text" data-act="edCancel" style="color:var(--accent)">Abbrechen</button>',
    right: '<button class="nbtn text" data-act="edSave" style="color:var(--accent);font-weight:600">Sichern</button>',
  }) + `<div class="sh-body ed">
    ${imported ? `<div class="banner">${I('check')}<span>${imported === 'url' ? 'Von der Webseite übernommen.' : imported === 'photo' ? 'Vom Foto gelesen.' : 'Aus dem Text erkannt.'} Schau kurz drüber und tipp auf <b>Sichern</b>.</span></div>` : ''}
    ${dup ? `<div class="banner warn">${I('warn')}<span>Das gibt es vielleicht schon: <a href="#/r/${dup.id}" data-act="edGoto">${esc(dup.title)}</a> von ${esc(dup.by === ME ? 'dir' : dup.by)}.</span></div>` : ''}
    <div class="ed-photos" id="ed-photos"></div>
    <input class="ed-title" id="ed-title" placeholder="Name des Rezepts" value="${esc(d.title)}" autocapitalize="words">
    <div class="chips" id="ed-cat" style="padding:10px 20px 0">${CATS.map(([k, l]) => `<button class="chip ${d.category === k ? 'on' : ''}" data-act="edCat" data-k="${k}">${esc(l)}</button>`).join('')}</div>
    <div class="list-h">Zutaten</div>
    <div class="list"><textarea class="big" id="ed-ing" placeholder="250 g Mehl (Type 405)&#10;125 g Butter, weich&#10;2 Eier&#10;# Für die Füllung&#10;…">${esc(d.ingredients)}</textarea></div>
    <div class="list-foot">Eine Zutat pro Zeile. Zwischenüberschriften mit # davor.</div>
    <div class="list-h">Zubereitung</div>
    <div class="list"><textarea class="big" id="ed-steps" placeholder="Backofen auf 180 °C Ober-/Unterhitze vorheizen.&#10;Butter und Zucker cremig rühren.&#10;Teig 60 Minuten gehen lassen.&#10;…" style="min-height:190px">${esc(d.steps)}</textarea></div>
    <div class="list-foot">Ein Schritt pro Zeile. Zeiten wie „60 Minuten gehen lassen“ werden beim Backen zum Timer und landen im Zeitplan.</div>
    <div class="list-h">Backofen</div>
    <div class="list">
      <label class="row plain"><span class="grow">Temperatur</span><input class="num" id="ed-temp" type="number" inputmode="numeric" min="0" max="320" value="${d.oven_temp || ''}" placeholder="–"><span class="v">°C</span></label>
      <label class="row plain"><span class="grow">Heizart</span><select id="ed-mode"><option value="">–</option>${Object.entries(MODES).map(([k, l]) => `<option value="${k}" ${d.oven_mode === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="row plain"><span class="grow">Einschub</span><select id="ed-rack"><option value="">–</option>${Object.entries(RACKS).map(([k, l]) => `<option value="${k}" ${d.oven_rack === k ? 'selected' : ''}>${l[0].toUpperCase() + l.slice(1)}</option>`).join('')}</select></label>
    </div>
    <div class="list-h">Angaben</div>
    <div class="list">
      <label class="row plain"><span class="grow">Portionen</span><input class="num" id="ed-serv" type="number" inputmode="numeric" min="0" max="999" value="${d.servings || ''}" placeholder="–"></label>
      <label class="row plain"><span class="grow">Einheit <span style="color:var(--label2);font-size:14px">(statt Portionen)</span></span><input id="ed-yield" value="${esc(d.yield)}" placeholder="z. B. Stück"></label>
      <label class="row plain"><span class="grow">Arbeitszeit</span><input class="num" id="ed-prep" type="number" inputmode="numeric" min="0" value="${d.prep || ''}" placeholder="–"><span class="v">Min.</span></label>
      <label class="row plain"><span class="grow">Backzeit</span><input class="num" id="ed-cook" type="number" inputmode="numeric" min="0" value="${d.cook || ''}" placeholder="–"><span class="v">Min.</span></label>
      <label class="row plain"><span class="grow">Gesamt <span style="color:var(--label2);font-size:14px">(mit Gehzeit)</span></span><input class="num" id="ed-total" type="number" inputmode="numeric" min="0" value="${d.total || ''}" placeholder="–"><span class="v">Min.</span></label>
    </div>
    <div class="list-h">Schlagwörter</div>
    <div class="list"><div class="tagin" id="ed-tags"></div></div>
    <div class="sugg" id="ed-sugg"></div>
    <div class="list-h">Beschreibung</div>
    <div class="list"><textarea class="big small" id="ed-desc" placeholder="Ein, zwei Sätze zum Rezept (optional)">${esc(d.description)}</textarea></div>
    <div class="list-h">Notizen &amp; Tipps</div>
    <div class="list"><textarea class="big small" id="ed-notes" placeholder="z. B. „Bei uns 5 Minuten kürzer backen“">${esc(d.notes)}</textarea></div>
    <div class="list-h">Quelle</div>
    <div class="list"><label class="row plain"><input class="left" id="ed-src" value="${esc(d.source)}" placeholder="Link, Kochbuch oder „Oma Erna“"></label></div>
    ${id ? `<div class="list" style="margin-top:30px"><button class="row plain danger" data-act="edDelete" data-id="${id}" style="justify-content:center">Rezept löschen</button></div>` : ''}
  </div>`, { full: true });
  sh.kind = 'editor';
  const el = sh.el;
  const auto = ta => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 2 + 'px'; };
  $$('textarea', el).forEach(ta => { ta.addEventListener('input', () => auto(ta)); setTimeout(() => auto(ta), 50); });
  const drawPhotos = () => {
    $('#ed-photos', el).innerHTML = st.photos.map((p, i) => `<div class="p"><img src="${photoUrl(p)}" alt="" data-act="edCover" data-i="${i}">${i === 0 ? '<span class="cover">Titelbild</span>' : ''}<button class="x" data-act="edRmPhoto" data-i="${i}" aria-label="Foto entfernen">${I('x')}</button></div>`).join('')
      + `<button class="add" data-act="edAddPhoto">${I('camera')}Foto</button>`
      + (aiImages && !st.photos.length ? `<button class="add" data-act="edUseScan">${I('photo')}Gescanntes<br>Foto nutzen</button>` : '');
  };
  const drawTags = () => {
    $('#ed-tags', el).innerHTML = st.tags.map((t, i) => `<span class="tag">${esc(t)}<button data-act="edRmTag" data-i="${i}" aria-label="Entfernen">${I('x')}</button></span>`).join('')
      + '<input id="ed-tagin" placeholder="z. B. Hefeteig, Weihnachten" enterkeyhint="done">';
    $('#ed-sugg', el).innerHTML = sugg.filter(t => !st.tags.includes(t)).slice(0, 10).map(t => `<button data-act="edAddTag" data-t="${esc(t)}">+ ${esc(t)}</button>`).join('');
    const ti = $('#ed-tagin', el);
    ti.addEventListener('keydown', e => {
      if ((e.key === 'Enter' || e.key === ',') && ti.value.trim()) { e.preventDefault(); addTag(ti.value); setTimeout(() => $('#ed-tagin', el)?.focus(), 0); }
      else if (e.key === 'Backspace' && !ti.value && st.tags.length) { st.tags.pop(); drawTags(); $('#ed-tagin', el).focus(); }
    });
    ti.addEventListener('blur', () => { if (ti.value.trim()) addTag(ti.value); });
  };
  const addTag = v => { v = v.replace(/,/g, '').trim(); if (v && !st.tags.some(t => fold(t) === fold(v))) st.tags.push(v.slice(0, 30)); drawTags(); };
  drawPhotos(); drawTags();
  const collect = () => ({
    id, copy_of: copyOf || undefined, title: $('#ed-title', el).value, ingredients: $('#ed-ing', el).value, steps: $('#ed-steps', el).value,
    description: $('#ed-desc', el).value, notes: $('#ed-notes', el).value, source: $('#ed-src', el).value,
    servings: $('#ed-serv', el).value, yield: $('#ed-yield', el).value, prep: $('#ed-prep', el).value, cook: $('#ed-cook', el).value,
    total: $('#ed-total', el).value, tags: st.tags, photos: st.photos, category: st.category,
    oven_temp: $('#ed-temp', el).value, oven_mode: $('#ed-mode', el).value, oven_rack: $('#ed-rack', el).value,
  });
  const initial = JSON.stringify(collect());
  sh.tryClose = async () => {
    if (JSON.stringify(collect()) !== initial && !(await confirmBox('Änderungen verwerfen?', 'Was du eingegeben hast, geht verloren.', 'Verwerfen'))) return;
    sh.close();
  };
  sh.ed = {
    st, drawPhotos, drawTags, addTag, aiImages,
    async save() {
      const data = collect();
      if (!data.title.trim()) { $('#ed-title', el).focus(); toast('Bitte gib dem Rezept einen Namen'); return; }
      try {
        const r = await http('/api/recipe', data);
        await sync(true);
        sh.close();
        UI.from = UI.from || 'rezepte';
        if (location.hash === `#/r/${r.id}`) render(); else location.hash = `#/r/${r.id}`;
        toast(id ? 'Gespeichert' : 'Rezept gespeichert');
        haptic(12);
      } catch (e) { alertBox({ title: 'Nicht gespeichert', text: e.message }); }
    },
  };
  if (!d.title) setTimeout(() => $('#ed-title', el).focus(), 450);
  return sh;
}

// ---------------------------------------------------------------- Kochmodus
const timers = [];
let wake = null, audioCtx = null, timerTick = null;
async function keepAwake() {
  try { wake = await navigator.wakeLock?.request('screen'); } catch { wake = null; }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && $('.cook')) keepAwake(); });
function beep() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = audioCtx.currentTime;
    for (let i = 0; i < 6; i++) {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.frequency.value = i % 2 ? 880 : 1175;
      g.gain.setValueAtTime(0, t0 + i * .22); g.gain.linearRampToValueAtTime(.25, t0 + i * .22 + .02); g.gain.linearRampToValueAtTime(0, t0 + i * .22 + .18);
      o.connect(g).connect(audioCtx.destination); o.start(t0 + i * .22); o.stop(t0 + i * .22 + .2);
    }
  } catch { }
  haptic([200, 100, 200, 100, 300]);
}
function startTimer(sec, label) {
  try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume?.(); } catch { }
  timers.push({ id: Math.random().toString(36).slice(2), label, end: Date.now() + sec * 1000, left: sec * 1000, paused: false, done: false });
  toast(`Timer läuft: ${fmtSec(sec)}`);
  tickTimers();
}
const fmtSec = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
function tickTimers() {
  clearTimeout(timerTick);
  for (const t of timers) {
    if (!t.paused && !t.done) t.left = t.end - Date.now();
    if (!t.done && t.left <= 0) { t.done = true; beep(); toast(`⏰ ${t.label}: Zeit ist um!`); }
  }
  const box = $('#timers');
  if (box) box.innerHTML = timers.map(t => `<div class="timer ${t.done ? 'done' : 'glass'}"><span class="lbl">${esc(t.label)}</span><span>${t.done ? 'Fertig' : fmtSec(t.left / 1000)}</span>
    ${t.done ? '' : `<button data-act="timerPause" data-id="${t.id}" aria-label="${t.paused ? 'Weiter' : 'Pause'}">${I(t.paused ? 'play' : 'pause')}</button>`}<button data-act="timerStop" data-id="${t.id}" aria-label="Beenden">${I('x')}</button></div>`).join('');
  if (timers.length) timerTick = setTimeout(tickTimers, 250);
}
function openCook(id) {
  const r = recipe(id);
  if (!r) return;
  const all = lines(r.steps), ings = lines(r.ingredients).filter(l => !isHead(l));
  const base = r.servings || 0, cur = UI.scale[r.id] ?? (base || 1), f = base ? cur / base : cur;
  const pages = [];
  let head = '';
  for (const s of all) { if (isHead(s)) head = headText(s); else { pages.push({ s, head }); head = ''; } }
  const keys = ings.map(l => [l, ingKey(l)]);
  const el = document.createElement('div');
  el.className = 'cook';
  el.innerHTML = `<div class="cook-top"><button class="nbtn glass" data-act="cookClose" aria-label="Schließen">${I('x')}</button>
    <div class="t"><b>${esc(r.title)}</b><span id="cook-pos"></span></div>
    <button class="nbtn glass" data-act="cookIngs" data-id="${r.id}" aria-label="Zutaten">${I('list')}</button></div>
    <div class="prog"><i id="cook-prog"></i></div>
    <div class="timers" id="timers"></div>
    <div class="cook-pages" id="cook-pages">${pages.map((p, i) => {
      const low = fold(p.s);
      const uses = keys.filter(([, k]) => k && low.includes(k)).map(([l]) => l);
      const oven = r.oven_temp && /back|ofen|vorheiz|einschieb|einschieß/i.test(p.s)
        ? `<div class="oven-pill">${I('flame')}${r.oven_temp} °C ${esc(MODES[r.oven_mode] || '')}${r.oven_rack ? ' · Einschub ' + RACKS[r.oven_rack] : ''}</div>` : '';
      return `<section class="cook-page"><div class="num">${p.head ? esc(p.head) + ' · ' : ''}Schritt ${i + 1}</div>${oven}<div class="txt">${stepHtml(p.s, r.id, i)}</div>
        ${uses.length ? `<div class="uses">${uses.map(l => `<span>${ingHtml(l, f)}</span>`).join('')}</div>` : ''}</section>`;
    }).join('')}<section class="cook-page done"><div class="big">🥨</div><h2 style="font-size:30px;margin:12px 0 6px">Fertig gebacken!</h2><p style="color:var(--label2);margin:0 0 24px">Lass es dir schmecken.</p>
      <button class="btn primary" data-act="cookClose">Fertig</button></section></div>
    <div class="cook-bot"><button class="btn sq" data-act="cookNav" data-d="-1" aria-label="Zurück">${I('back')}</button><button class="btn primary" data-act="cookNav" data-d="1" id="cook-next">Weiter</button></div>`;
  document.body.append(el);
  document.body.style.overflow = 'hidden';
  const pg = $('#cook-pages', el);
  const upd = () => {
    const i = Math.round(pg.scrollLeft / pg.clientWidth), n = pages.length;
    $('#cook-pos', el).textContent = i < n ? `Schritt ${i + 1} von ${n}` : 'Fertig';
    $('#cook-prog', el).style.width = Math.min(100, (i + 1) / n * 100) + '%';
    $('#cook-next', el).textContent = i >= n - 1 ? (i >= n ? 'Fertig' : 'Fertig gekocht') : 'Weiter';
    el.dataset.i = i;
  };
  pg.addEventListener('scroll', () => requestAnimationFrame(upd), { passive: true });
  upd();
  keepAwake();
  tickTimers();
  el.cookKeys = e => {
    if (e.key === 'ArrowRight') { e.preventDefault(); cookNav(1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); cookNav(-1); } else if (e.key === 'Escape') closeCook();
  };
  addEventListener('keydown', el.cookKeys);
}
function cookNav(d) {
  const el = $('.cook'), pg = $('#cook-pages', el);
  const i = +el.dataset.i, n = pg.children.length;
  if (d > 0 && i >= n - 1) return closeCook();
  pg.scrollTo({ left: Math.max(0, Math.min(n - 1, i + d)) * pg.clientWidth, behavior: 'smooth' });
  haptic(6);
}
function closeCook() {
  const el = $('.cook');
  if (!el) return;
  removeEventListener('keydown', el.cookKeys);
  el.remove();
  if (!sheets.length) document.body.style.overflow = '';
  try { wake?.release(); } catch { }
  wake = null;
}

// ---------------------------------------------------------------- Zeitplan rückwärts
function stepMinutes(text) {
  let sum = 0;
  for (const m of text.matchAll(TIME_RE)) {
    const n = num(m[2] || m[1]), u = m[3].toLowerCase();
    sum += /^(std|stunde|hour|hr)/.test(u) ? n * 60 : /^sek/.test(u) ? n / 60 : n;
  }
  return Math.round(sum);
}
const hhmm = d => d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const dayTime = d => {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((new Date(d).setHours(0, 0, 0, 0) - today) / 864e5);
  const day = diff === 0 ? 'heute' : diff === 1 ? 'morgen' : diff === -1 ? 'gestern' : d.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' });
  return `${day}, ${hhmm(d)} Uhr`;
};
const localInput = d => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 6e4); return z.toISOString().slice(0, 16); };
function planOf(r) {
  const steps = lines(r.steps).filter(l => !isHead(l));
  const saved = LS.get('lf-plan-' + r.id, {});
  const mins = steps.map((st, i) => saved.mins?.[i] ?? (stepMinutes(st) || 5));
  const total = mins.reduce((a, b) => a + b, 0);
  let target = saved.target ? new Date(saved.target) : null;
  if (!target || target < new Date(Date.now() + total * 6e4)) {
    target = new Date(Date.now() + total * 6e4);
    target.setMinutes(Math.ceil(target.getMinutes() / 15) * 15, 0, 0);
    // Nicht mitten in der Nacht fertig werden: dann lieber zum Frühstück
    if (target.getHours() >= 22 || target.getHours() < 7) {
      if (target.getHours() >= 22) target.setDate(target.getDate() + 1);
      target.setHours(8, 0, 0, 0);
    }
  }
  const times = [];
  let t = target.getTime();
  for (let i = steps.length - 1; i >= 0; i--) { t -= mins[i] * 6e4; times[i] = new Date(t); }
  return { steps, mins, total, target, times };
}
function openPlan(id) {
  const r = recipe(id);
  const draw = () => {
    const p = planOf(r);
    return sheetHead('Zeitplan') + `<div class="sh-body">
      <p class="sh-sub">Sag, wann ${esc(r.title)} fertig sein soll. Löffele rechnet rückwärts, wann du anfangen musst.</p>
      <div class="list"><label class="row plain"><span class="grow"><b>Fertig</b></span><input type="datetime-local" id="plan-target" value="${localInput(p.target)}" class="dt"></label>
        <div class="row plain"><span class="grow">Anfangen</span><b style="color:var(--accent)">${dayTime(p.times[0] || p.target)}</b></div>
        <div class="row plain"><span class="grow">Dauer insgesamt</span><span class="v">${fmtMin(p.total)}</span></div></div>
      <div class="list-h">Ablauf</div>
      <ol class="timeline">${p.steps.map((st, i) => `<li><time>${hhmm(p.times[i])}</time><div class="grow"><p>${esc(st)}</p></div>
        <label class="mins"><input type="number" inputmode="numeric" min="0" max="2880" data-i="${i}" value="${p.mins[i]}"><span>Min.</span></label></li>`).join('')}
        <li class="end"><time>${hhmm(p.target)}</time><div class="grow"><p><b>Fertig!</b> 🎉</p></div></li></ol>
      <div class="list-foot" style="margin:6px 32px 0">Minuten pro Schritt kannst du anpassen. Schritte ohne Zeitangabe zählen 5 Minuten.</div>
      <div class="sh-pad" style="margin-top:16px;display:grid;gap:10px">
        <button class="btn primary wide" data-act="planIcs" data-id="${r.id}">${I('calendar')} In den Kalender übernehmen</button>
        <button class="btn wide" data-act="planRemind" data-id="${r.id}">${I('bell')} Erinnern, solange Löffele offen ist</button>
      </div>
      <p class="list-foot" style="margin:10px 32px 0;text-align:center">Der Kalender erinnert dich zuverlässig, auch wenn das Handy gesperrt ist.</p>
    </div>`;
  };
  const sh = openSheet(draw(), { full: true });
  sh.kind = 'plan';
  const bind = () => {
    $('#plan-target', sh.el).addEventListener('change', e => {
      const v = e.target.value; if (!v) return;
      const saved = LS.get('lf-plan-' + id, {}); saved.target = new Date(v).toISOString(); LS.set('lf-plan-' + id, saved); redraw();
    });
    $$('.mins input', sh.el).forEach(inp => inp.addEventListener('change', () => {
      const saved = LS.get('lf-plan-' + id, {}); const p = planOf(r);
      saved.mins = p.mins; saved.mins[+inp.dataset.i] = Math.max(0, parseInt(inp.value) || 0); saved.target = saved.target || p.target.toISOString();
      LS.set('lf-plan-' + id, saved); redraw();
    }));
  };
  const redraw = () => { const y = $('.sh-body', sh.el).scrollTop; $('.panel', sh.el).innerHTML = '<div class="grab"><i></i></div>' + draw(); $('.sh-body', sh.el).scrollTop = y; bind(); };
  bind();
}
function icsText(r) {
  const p = planOf(r);
  const f = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const e = t => String(t).replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\n/g, '\\n');
  const fold = l => { const out = []; while (l.length > 60) { out.push(l.slice(0, 60)); l = " " + l.slice(60); } out.push(l); return out.join('\r\n'); };
  // Kurze Schritte ohne Wartezeit zu einem Block zusammenfassen
  const blocks = [];
  p.steps.forEach((st, i) => {
    const b = blocks[blocks.length - 1];
    if (b && p.mins[i] < 10 && b.short) { b.texts.push(st); b.end = new Date(p.times[i].getTime() + p.mins[i] * 6e4); b.n.push(i + 1); }
    else blocks.push({ start: p.times[i], end: new Date(p.times[i].getTime() + p.mins[i] * 6e4), texts: [st], short: p.mins[i] < 10, n: [i + 1] });
  });
  const now = f(new Date());
  const ev = blocks.map((b, k) => {
    const label = b.n.length > 1 ? `Schritte ${b.n[0]}–${b.n[b.n.length - 1]}` : `Schritt ${b.n[0]}`;
    const first = b.texts[0].length > 60 ? b.texts[0].slice(0, 57) + '…' : b.texts[0];
    return ['BEGIN:VEVENT', `UID:${r.id}-${k}-${f(p.target)}@loeffele`, `DTSTAMP:${now}`, `DTSTART:${f(b.start)}`, `DTEND:${f(b.end > b.start ? b.end : new Date(b.start.getTime() + 6e4))}`,
      `SUMMARY:${e(`🥄 ${r.title} – ${label}: ${first}`)}`, `DESCRIPTION:${e(b.texts.map((t, j) => `${b.n[j]}. ${t}`).join('\n'))}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0M', `DESCRIPTION:${e(r.title + ': ' + label)}`, 'END:VALARM', 'END:VEVENT'].map(fold).join('\r\n');
  });
  ev.push(['BEGIN:VEVENT', `UID:${r.id}-fertig-${f(p.target)}@loeffele`, `DTSTAMP:${now}`, `DTSTART:${f(p.target)}`, `DTEND:${f(new Date(p.target.getTime() + 6e4))}`,
    `SUMMARY:${e(`🥄 ${r.title} ist fertig!`)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0M', 'DESCRIPTION:Fertig!', 'END:VALARM', 'END:VEVENT'].join('\r\n'));
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Loeffele//Backplan//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...ev, 'END:VCALENDAR'].join('\r\n');
}
const planTimers = {};
function remindPlan(r) {
  (planTimers[r.id] || []).forEach(clearTimeout);
  const p = planOf(r);
  const notify = (title, body) => {
    beep(); toast(`⏰ ${title}`);
    try { if (Notification?.permission === 'granted') new Notification(title, { body, icon: '/icons/icon-192.png' }); } catch { }
  };
  planTimers[r.id] = p.steps.map((st, i) => {
    const ms = p.times[i] - Date.now();
    return ms > 0 && ms < 2 ** 31 ? setTimeout(() => notify(`${r.title}: Schritt ${i + 1}`, st), ms) : null;
  }).filter(Boolean);
  const end = p.target - Date.now();
  if (end > 0) planTimers[r.id].push(setTimeout(() => notify(`${r.title} ist fertig!`, 'Guten Appetit!'), end));
  return planTimers[r.id].length;
}

// ---------------------------------------------------------------- Weitere Sheets
function viewWelcome() {
  const main = $('#main');
  setNav({});
  $('#tabbar').classList.add('away');
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/.test(navigator.userAgent);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const n = S.recipes.length, p = S.people.length;
  main.innerHTML = `<section class="welcome">
    <img class="w-logo" src="/icons/icon.svg" alt="" width="112" height="112">
    <h1 class="w-word">Löffele</h1>
    <p class="w-tag">Backrezepte für Familie und Freunde</p>
    ${n || p ? `<p class="w-count">${p} ${p === 1 ? 'Person' : 'Leute'} · ${n} ${n === 1 ? 'Rezept' : 'Rezepte'}</p>` : ''}
    <div class="w-feats">
      <div class="w-feat"><span class="oi">${I('paste')}</span><div><b>Einfach einfügen</b><span>Link von Chefkoch &amp; Co., Text aus WhatsApp oder ein Foto von Omas Rezeptkarte.</span></div></div>
      <div class="w-feat"><span class="oi">${I('whisk')}</span><div><b>Schritt für Schritt backen</b><span>Große Schritte, Timer per Tipp, Ofen-Angaben mit Umluft-Umrechnung.</span></div></div>
      <div class="w-feat"><span class="oi">${I('calendar')}</span><div><b>Zeitplan rückwärts</b><span>„Das Brot soll um 12 fertig sein“: Löffele sagt dir, wann du anfangen musst.</span></div></div>
      <div class="w-feat"><span class="oi">${I('people')}</span><div><b>Gemeinsam sammeln</b><span>Alle sehen alle Rezepte, Sammlungen wie „Weihnachten“, kein Konto nötig.</span></div></div>
    </div>
    <button class="btn primary wide w-go" data-act="welcomeGo">Los geht’s</button>
    ${!standalone && (ios || android) ? `<div class="w-install">${I('share')}<span>${ios ? 'Tipp: Unten auf <b>Teilen</b> tippen und <b>Zum Home-Bildschirm</b> wählen, dann ist Löffele wie eine App auf deinem iPhone.' : 'Tipp: Im Chrome-Menü <b>App installieren</b> wählen, dann ist Löffele wie eine App auf deinem Handy und steht im Teilen-Menü.'}</span></div>` : ''}
  </section>`;
}
function openOnboarding() {
  const people = S.people;
  const sh = openSheet(`<div class="sh-body" style="padding-top:20px">
    <h2 class="sh-title">Wie heißt du?</h2>
    <p class="sh-sub">Kein Konto, kein Passwort. Dein Name steht an deinen Rezepten.</p>
    ${people.length ? `<p class="sh-sub" style="margin-bottom:10px;font-weight:600;color:var(--label)">Bist du schon dabei?</p><div class="who">${people.map(p => `<button data-act="pickMe" data-n="${esc(p)}">${avatar(p, 's')}${esc(p)}</button>`).join('')}</div>
      <p class="sh-sub" style="margin:8px 28px 10px">Oder neu:</p>` : ''}
    <div class="sh-pad"><input class="field" id="me-name" placeholder="Dein Vorname" autocomplete="given-name" autocapitalize="words" enterkeyhint="go" maxlength="40"></div>
    <div class="sh-pad" style="margin-top:12px"><button class="btn primary wide" data-act="saveMe">Los geht’s</button></div>
  </div>`);
  const inp = $('#me-name', sh.el);
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') $('[data-act="saveMe"]', sh.el).click(); });
  if (!people.length) setTimeout(() => inp.focus(), 400);
  return sh;
}
async function setMe(name) {
  name = name.trim();
  if (!name) return toast('Bitte gib deinen Namen ein');
  try {
    ME = name;
    await http('/api/person', { name });
    LS.set('lf-user', ME);
    await sync(true);
    topSheet()?.close();
    lastHash = ''; UI.scroll = {};
    window.scrollTo(0, 0);
    render();
    afterStart();
  } catch (e) { ME = ''; alertBox({ title: 'Hat nicht geklappt', text: e.message }); }
}
function openInvite() {
  const base = LS.get('lf-base', '') || location.origin;
  let svg = '';
  try { const q = qrcode(0, 'M'); q.addData(base); q.make(); svg = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); } catch { }
  const local = /^(localhost|127\.|\[::1\])/.test(location.hostname);
  const sh = openSheet(sheetHead('Leute einladen') + `<div class="sh-body">
    <p class="sh-sub">Mit der Handykamera scannen. Danach einfach den eigenen Namen wählen.</p>
    <div class="qr">${svg}</div><p class="url-box">${esc(base)}</p>
    <div class="sh-pad" style="display:flex;gap:10px">${navigator.share ? `<button class="btn primary" style="flex:1" data-act="shareLink">${I('share')} Teilen</button>` : ''}<button class="btn" style="flex:1" data-act="copyLink">${I('copy')} Link kopieren</button></div>
    ${local ? `<div class="banner warn" style="margin-top:16px">${I('warn')}<span>Du nutzt „localhost“. Andere Geräte erreichen das nicht. Trag unten die Adresse deines Servers ein.</span></div>` : ''}
    <div class="list-h">Adresse anpassen</div>
    <div class="list"><label class="row plain"><input class="left" id="base-url" value="${esc(LS.get('lf-base', ''))}" placeholder="${esc(location.origin)}" inputmode="url" style="flex:1;border:0;outline:0;background:none"></label></div>
    <div class="list-foot" style="margin:6px 32px 0;font-size:13px;color:var(--label2)">z. B. https://rezepte.example.de. Leer lassen für die aktuelle Adresse.</div>
    <div class="sh-pad" style="margin-top:12px"><button class="btn wide" data-act="saveBase">Adresse übernehmen</button></div>
  </div>`);
  return sh;
}
function openShareSetup() {
  const base = LS.get('lf-base', '') || location.origin;
  const bm = `javascript:(()=>{const s=String(getSelection()).trim();location.href='${base}/?'+(s.length>40?'text='+encodeURIComponent(s+'\\n\\n'+location.href):'url='+encodeURIComponent(location.href))})()`;
  openSheet(sheetHead('Rezepte teilen') + `<div class="sh-body">
    <p class="sh-sub">Rezept im Browser gefunden? So kommt es am schnellsten in Löffele.</p>
    <div class="list-h">Am einfachsten, überall</div>
    <div class="list" style="padding:12px 16px"><ol class="howto"><li>Im Browser auf <b>Teilen</b> → <b>Kopieren</b> tippen (oder den Link kopieren).</li><li>Löffele öffnen, auf <b>＋</b> und dann <b>Einfügen</b> tippen. Fertig.</li></ol></div>
    <div class="list-h">iPhone &amp; iPad: direkt im Teilen-Menü</div>
    <div class="list" style="padding:12px 16px"><ol class="howto">
      <li>App <b>Kurzbefehle</b> öffnen → <b>＋</b>.</li>
      <li>Aktion <b>URL</b> hinzufügen und eintragen:<div class="code" style="margin:6px 0">${esc(base)}/?url=</div>dahinter die Variable <b>Kurzbefehleingabe</b> einsetzen.</li>
      <li>Aktion <b>URLs öffnen</b> hinzufügen.</li>
      <li>Oben auf den Namen tippen → „In Löffele sichern“, dann <b>ⓘ</b> → <b>Im Teilen-Menü anzeigen</b> einschalten, Typ: URLs.</li>
    </ol><p style="margin:10px 0 0;color:var(--label2);font-size:14px">Ab jetzt in Safari: Teilen → <b>In Löffele sichern</b>.</p></div>
    <div class="list-h">Android</div>
    <div class="list" style="padding:12px 16px"><p style="margin:0;line-height:1.45">Löffele über Chrome-Menü → <b>Zum Startbildschirm hinzufügen</b> installieren. Danach steht Löffele direkt im Teilen-Menü.</p></div>
    <div class="list-h">Computer: Lesezeichen</div>
    <div class="list" style="padding:12px 16px"><p style="margin:0 0 10px;line-height:1.45">Zieh diesen Knopf in deine Lesezeichenleiste. Auf einer Rezeptseite draufklicken, schon ist es drin. Wer vorher Text markiert, schickt den Text.</p>
      <a class="btn primary" href="${esc(bm)}" onclick="return false" draggable="true">${I('spoon')} In Löffele</a></div>
  </div>`, { full: true });
}
function openAiSetup() {
  const ai = S.ai || {};
  const sh = openSheet(sheetHead('KI-Erkennung') + `<div class="sh-body">
    <div style="display:grid;place-items:center;margin:4px 0 10px"><span class="oi" style="width:64px;height:64px;border-radius:18px;display:grid;place-items:center;color:#fff;background:linear-gradient(135deg,#6F6577,#9A6A42)">${I('sparkle')}</span></div>
    <p class="sh-sub">Claude liest Fotos von Backbüchern, handgeschriebenen Rezeptkarten und Screenshots und sortiert unordentlichen Text in Zutaten und Schritte.</p>
    <div class="banner ${ai.ready ? '' : 'warn'}">${I(ai.ready ? 'check' : 'info')}<span>${ai.ready ? (ai.from_env ? 'Eingeschaltet. Der Schlüssel kommt aus der Server-Konfiguration.' : 'Eingeschaltet.') : esc(ai.reason || 'Aus')}</span></div>
    ${ai.from_env ? '' : `<div class="list-h">API-Schlüssel</div>
    <div class="list"><label class="row plain">${I('key')}<input class="left" id="ai-key" type="password" placeholder="${ai.ready ? '••••••••  (gespeichert)' : 'sk-ant-…'}" autocomplete="off" spellcheck="false" style="flex:1;border:0;outline:0;background:none"></label></div>
    <div class="list-foot" style="margin:6px 32px 0;font-size:13px;color:var(--label2);line-height:1.4">Den Schlüssel bekommst du unter <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener">console.anthropic.com</a>. Er bleibt auf deinem Server und wird nie an die Handys geschickt. Ein Foto-Rezept kostet etwa 2–5 Cent.</div>
    <div class="sh-pad" style="margin-top:14px;display:flex;gap:10px">${ai.ready ? '<button class="btn" style="flex:1;color:var(--red)" data-act="aiRemove">Entfernen</button>' : ''}<button class="btn primary" style="flex:2" data-act="aiSave">Speichern</button></div>`}
    <div class="list-h">Ohne KI</div>
    <div class="list" style="padding:12px 16px"><p style="margin:0;line-height:1.45">Links von Rezeptseiten und eingefügter Text klappen auch ohne KI. Für Fotos: in der Fotos-App lange auf den Text drücken → „Alles auswählen“ → „Kopieren“, dann in Löffele einfügen.</p></div>
  </div>`, { full: false });
  return sh;
}
function openPeople() {
  const count = p => S.recipes.filter(r => r.by === p).length;
  openSheet(sheetHead('Wer ist dabei') + `<div class="sh-body"><div class="list">${S.people.map(p => `<div class="row">${avatar(p, 's')}<span class="grow"><span class="t">${esc(p)}${p === ME ? ' (du)' : ''}</span></span><span class="v">${count(p)} Rezepte</span></div>`).join('')}</div>
    <div class="sh-pad" style="margin-top:14px"><button class="btn primary wide" data-act="invite">${I('qr')} Leute einladen</button></div></div>`);
}
function openRename() {
  const sh = openSheet(sheetHead('Dein Name') + `<div class="sh-body"><p class="sh-sub">Alle deine Rezepte und Sammlungen wandern mit.</p>
    <div class="sh-pad"><input class="field" id="rn" value="${esc(ME)}" maxlength="40"></div>
    <div class="sh-pad" style="margin-top:12px;display:flex;gap:10px"><button class="btn" style="flex:1" data-act="switchMe">Andere Person</button><button class="btn primary" style="flex:1" data-act="saveRename">Speichern</button></div></div>`);
  setTimeout(() => $('#rn', sh.el).select(), 350);
}
async function openTrash() {
  await sync(true);
  const items = [...S.trash].reverse();
  openSheet(sheetHead('Papierkorb') + `<div class="sh-body"><p class="sh-sub">Gelöschtes bleibt 30 Tage hier.</p>
    ${items.length ? `<div class="list">${items.map(t => `<div class="row"><span class="grow"><span class="t">${esc(t.label)}</span><span class="s">${t.kind === 'recipe' ? 'Rezept' : 'Sammlung'} · gelöscht von ${esc(t.by)} ${ago(t.at)}</span></span><button class="btn" style="height:34px;padding:0 12px;font-size:15px" data-act="restore" data-tid="${t.tid}">Zurückholen</button></div>`).join('')}</div>`
      : '<div class="empty-state"><p>Der Papierkorb ist leer.</p></div>'}</div>`);
}
async function openBackups() {
  let list = [];
  try { list = (await http('/api/backups')).backups; } catch { }
  const when = n => { const m = n.match(/^(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)/); return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) : n; };
  openSheet(sheetHead('Sicherungen') + `<div class="sh-body"><p class="sh-sub">Der Server sichert höchstens alle 10 Minuten automatisch. Zurückspringen ersetzt den aktuellen Stand (der wird vorher selbst gesichert).</p>
    ${list.length ? `<div class="list">${list.slice(0, 40).map(b => `<div class="row plain"><span class="grow"><span class="t">${when(b.name)}</span><span class="s">${Math.round(b.size / 1024)} KB</span></span><button class="btn" style="height:34px;padding:0 12px;font-size:15px" data-act="restoreBackup" data-n="${esc(b.name)}">Zurückspringen</button></div>`).join('')}</div>`
      : '<div class="empty-state"><p>Noch keine Sicherungen.</p></div>'}</div>`);
}
function openCollectionPicker(rid) {
  const mine = S.collections.filter(c => c.by === ME);
  const draw = () => `${sheetHead('Zu Sammlung hinzufügen')}<div class="sh-body"><div class="list">
    <button class="row" data-act="fav" data-id="${rid}" data-keep="1"><span class="ico" style="background:linear-gradient(135deg,#B88A68,#7E5E48)">${I('heartF')}</span><span class="grow">Meine Favoriten</span>${isFav(rid) ? `<span style="color:var(--accent)">${I('check')}</span>` : ''}</button>
    ${mine.map(c => `<button class="row" data-act="colToggle" data-id="${c.id}" data-rid="${rid}"><span class="ico" style="background:${grad(c.name)}">${I('folder')}</span><span class="grow">${esc(c.name)}</span>${c.recipes.includes(rid) ? `<span style="color:var(--accent)">${I('check')}</span>` : ''}</button>`).join('')}
    <button class="row" data-act="newCollection" data-rid="${rid}"><span class="ico" style="background:var(--fill2);color:var(--accent)">${I('plus')}</span><span class="grow" style="color:var(--accent)">Neue Sammlung …</span></button>
  </div></div>`;
  const sh = openSheet(draw());
  sh.kind = 'picker'; sh.rid = rid;
  sh.redraw = () => { const p = $('.panel', sh.el); p.innerHTML = '<div class="grab"><i></i></div>' + draw(); };
}
function openNewCollection(rid, existing) {
  const sh = openSheet(sheetHead(existing ? 'Sammlung umbenennen' : 'Neue Sammlung') + `<div class="sh-body">
    <div class="sh-pad"><input class="field" id="col-name" placeholder="z. B. Weihnachten, Omas Rezepte" value="${esc(existing?.name || '')}" maxlength="60" enterkeyhint="done"></div>
    <div class="sh-pad" style="margin-top:12px"><button class="btn primary wide" data-act="saveCollection" data-rid="${rid || ''}" data-id="${existing?.id || ''}">${existing ? 'Umbenennen' : 'Anlegen'}</button></div></div>`);
  const inp = $('#col-name', sh.el);
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') $('[data-act="saveCollection"]', sh.el).click(); });
  setTimeout(() => inp.focus(), 380);
}

// ---------------------------------------------------------------- Aktionen (Klicks)
const ACT = {
  closeSheet: () => { const s = topSheet(); s?.tryClose ? s.tryClose() : s?.close(); },
  back: el => { if (UI.pushed > 0) history.back(); else location.hash = el.dataset.to; },
  add: () => openAdd(),
  pasteClip: () => pasteFromClipboard(),
  addGo: () => { const sh = topSheet(); startImport({ text: $('#add-in', sh.el).value.trim() }); },
  addPhotos: () => { const f = $('#file-photo'); f.dataset.for = 'add'; f.removeAttribute('capture'); f.click(); },
  addManual: () => { topSheet()?.close(); openEditor({}); },
  addRmImg: el => { addState.images.splice(+el.dataset.i, 1); const sh = topSheet(); const th = $('#add-thumbs', sh.el); th.hidden = !addState.images.length; th.innerHTML = addState.images.map((d, i) => `<div class="th"><img src="${d}" alt=""><button data-act="addRmImg" data-i="${i}">${I('x')}</button></div>`).join(''); sh.upd(); },
  filter: el => { UI.filter = el.dataset.f; if (el.dataset.go) location.hash = '#/'; render(); },
  ovenSwap: el => { UI.ovenAlt = UI.ovenAlt || {}; UI.ovenAlt[el.dataset.id] = !UI.ovenAlt[el.dataset.id]; const o = $('.oven'); if (o) o.outerHTML = ovenHtml(recipe(el.dataset.id)); haptic(); },
  edCat: el => { const st = topSheet().ed.st; st.category = st.category === el.dataset.k ? '' : el.dataset.k; $$('#ed-cat .chip').forEach(c => c.classList.toggle('on', c.dataset.k === st.category)); },
  plan: el => openPlan(el.dataset.id),
  planIcs: el => {
    const r = recipe(el.dataset.id);
    const url = URL.createObjectURL(new Blob([icsText(r)], { type: 'text/calendar;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `Backplan ${r.title}.ics` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast('Kalender-Datei erstellt: öffnen und „Alle hinzufügen“');
  },
  planRemind: async el => {
    const r = recipe(el.dataset.id);
    try { if (window.Notification && Notification.permission === 'default') await Notification.requestPermission(); } catch { }
    try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume?.(); } catch { }
    const n = remindPlan(r);
    toast(n ? `${n} Erinnerungen aktiv, solange Löffele offen ist` : 'Alle Zeitpunkte liegen schon in der Vergangenheit');
  },
  tagFilter: el => { UI.filter = 'tag:' + el.dataset.t; location.hash = '#/'; render(); },
  searchTag: el => { UI.search = el.dataset.t; render(); },
  clearSearch: () => { UI.search = ''; render(); $('#q')?.focus(); },
  sortMenu: el => menu(el, [['neu', 'Neueste zuerst'], ['az', 'Alphabetisch'], ['schnell', 'Schnellste zuerst']].map(([k, l]) => ({
    label: (UI.sort === k ? '✓ ' : '') + l, run: () => { UI.sort = k; LS.set('lf-sort', k); render(); },
  }))),
  fav: async el => {
    haptic();
    await act('favorite', { id: el.dataset.id });
    const s = topSheet(); if (s?.kind === 'picker') s.redraw();
    if (!el.dataset.keep) toast(isFav(el.dataset.id) ? 'Zu Favoriten hinzugefügt' : 'Aus Favoriten entfernt');
  },
  seg: el => { UI.seg[el.dataset.id] = el.dataset.v; const sb = $('.sheetbody'); const seg = $('.seg', sb); seg.classList.toggle('right', el.dataset.v === 'steps'); const c = $('.cols', sb); c.className = 'cols ' + (el.dataset.v === 'steps' ? 'show-steps' : 'show-ing'); },
  scale: el => {
    const r = recipe(el.dataset.id), base = r.servings || 0, cur = UI.scale[r.id] ?? (base || 1), d = +el.dataset.d;
    UI.scale[r.id] = base ? Math.max(1, cur + d) : Math.max(.5, cur + d * .5);
    haptic(5); render();
  },
  check: el => { const s = UI.checked[el.dataset.id]; const i = +el.dataset.i; s.has(i) ? s.delete(i) : s.add(i); el.classList.toggle('done'); haptic(5); },
  stepFocus: (el, e) => { if (e.target.closest('.tmr')) return; const ol = el.parentElement; const was = el.classList.contains('cur'); $$('li', ol).forEach(li => li.classList.remove('cur')); ol.classList.toggle('focus', !was); if (!was) el.classList.add('cur'); },
  timer: (el, e) => { e.stopPropagation(); startTimer(+el.dataset.sec, el.dataset.label); },
  timerPause: el => { const t = timers.find(x => x.id === el.dataset.id); if (!t) return; if (t.paused) { t.end = Date.now() + t.left; t.paused = false; } else { t.left = t.end - Date.now(); t.paused = true; } tickTimers(); },
  timerStop: el => { const i = timers.findIndex(x => x.id === el.dataset.id); if (i >= 0) timers.splice(i, 1); tickTimers(); },
  cook: el => openCook(el.dataset.id),
  cookClose: () => closeCook(),
  cookNav: el => cookNav(+el.dataset.d),
  cookIngs: el => {
    const r = recipe(el.dataset.id), base = r.servings || 0, cur = UI.scale[r.id] ?? (base || 1), f = base ? cur / base : cur;
    const checked = UI.checked[r.id] || (UI.checked[r.id] = new Set());
    openSheet(sheetHead('Zutaten' + (base ? ` für ${cur}` : '')) + `<div class="sh-body"><div class="sh-pad"><ul class="ings">${lines(r.ingredients).map((l, i) => isHead(l) ? `<li class="h">${esc(headText(l))}</li>` : `<li class="${checked.has(i) ? 'done' : ''}" data-act="check" data-id="${r.id}" data-i="${i}"><span class="ck">${I('check')}</span>${ingHtml(l, f)}</li>`).join('')}</ul></div></div>`);
  },
  recipeMenu: el => {
    const r = recipe(el.dataset.id), mine = r.by === ME;
    menu(el, [
      mine ? { label: 'Bearbeiten', icon: 'pencil', run: () => openEditor(r, { id: r.id }) }
        : { label: 'Kopie bearbeiten', icon: 'copy', run: () => openEditor({ ...r, photos: [...r.photos], title: r.title, source: r.source || `Rezept von ${r.by}` }, { copyOf: r.id }) },
      { label: 'Zu Sammlung hinzufügen', icon: 'folderPlus', run: () => openCollectionPicker(r.id) },
      { label: 'Teilen', icon: 'share', run: () => shareRecipe(r) },
      ...(mine ? ['-', { label: 'Löschen', icon: 'trash', danger: true, run: () => deleteRecipe(r) }] : []),
    ]);
  },
  colMenu: el => {
    const c = S.collections.find(x => x.id === el.dataset.id);
    menu(el, [
      { label: 'Umbenennen', icon: 'pencil', run: () => openNewCollection('', c) },
      '-', { label: 'Sammlung löschen', icon: 'trash', danger: true, run: async () => {
        if (!(await confirmBox(`„${c.name}“ löschen?`, 'Die Rezepte selbst bleiben erhalten.'))) return;
        const r = await act('collection/delete', { id: c.id });
        location.hash = '#/sammlungen';
        toast('Sammlung gelöscht', { label: 'Rückgängig', run: () => act('trash/restore', { tid: r.tid }) });
      } },
    ]);
  },
  newCollection: el => openNewCollection(el.dataset.rid),
  saveCollection: async el => {
    const name = $('#col-name', topSheet().el).value.trim();
    if (!name) return;
    await act('collection', { id: el.dataset.id || undefined, name, recipe: el.dataset.rid || undefined });
    topSheet()?.close();
    const p = topSheet(); if (p?.kind === 'picker') p.redraw();
    toast(el.dataset.id ? 'Umbenannt' : el.dataset.rid ? `In „${name}“ gelegt` : 'Sammlung angelegt');
  },
  colToggle: async el => { await act('collection/toggle', { id: el.dataset.id, recipe: el.dataset.rid }); haptic(); topSheet()?.redraw?.(); },
  edCancel: () => topSheet().tryClose(),
  edSave: () => topSheet().ed.save(),
  edGoto: (el, e) => { e.preventDefault(); const sh = topSheet(); sh.close(); location.hash = el.getAttribute('href'); },
  edAddPhoto: () => { const f = $('#file-photo'); f.dataset.for = 'editor'; f.click(); },
  edUseScan: async el => {
    const ed = topSheet().ed;
    el.disabled = true;
    try { ed.st.photos.push(await uploadPhoto(ed.aiImages[0])); ed.aiImages = null; } catch (e) { toast(e.message); }
    ed.drawPhotos();
  },
  edRmPhoto: el => { const ed = topSheet().ed; ed.st.photos.splice(+el.dataset.i, 1); ed.drawPhotos(); },
  edCover: el => { const ed = topSheet().ed, i = +el.dataset.i; if (!i) return; ed.st.photos.unshift(...ed.st.photos.splice(i, 1)); ed.drawPhotos(); toast('Als Titelbild gesetzt'); },
  edRmTag: el => { const ed = topSheet().ed; ed.st.tags.splice(+el.dataset.i, 1); ed.drawTags(); },
  edAddTag: el => topSheet().ed.addTag(el.dataset.t),
  edDelete: async el => { const r = recipe(el.dataset.id); topSheet().close(); deleteRecipe(r); },
  pickMe: el => setMe(el.dataset.n),
  welcomeGo: () => openOnboarding(),
  saveMe: () => setMe($('#me-name').value),
  rename: () => openRename(),
  saveRename: async () => {
    const n = $('#rn').value.trim();
    if (!n || n === ME) return topSheet().close();
    const r = await act('rename', { name: n });
    ME = r.name; LS.set('lf-user', ME); topSheet().close(); render(); toast('Name geändert');
  },
  switchMe: () => { topSheet().close(); ME = ''; LS.set('lf-user', ''); viewWelcome(); },
  invite: () => openInvite(),
  peopleList: () => openPeople(),
  shareLink: () => navigator.share?.({ title: 'Löffele', text: 'Unsere Rezepte:', url: LS.get('lf-base', '') || location.origin }).catch(() => { }),
  copyLink: async () => { try { await navigator.clipboard.writeText(LS.get('lf-base', '') || location.origin); toast('Link kopiert'); } catch { toast('Kopieren nicht möglich'); } },
  saveBase: () => { const v = $('#base-url').value.trim().replace(/\/+$/, ''); if (v && !/^https?:\/\//.test(v)) return toast('Bitte mit http:// oder https:// beginnen'); LS.set('lf-base', v); topSheet().close(); openInvite(); },
  shareSetup: () => openShareSetup(),
  aiSetup: () => openAiSetup(),
  aiSave: async () => {
    const k = $('#ai-key').value.trim();
    if (!k) return toast('Bitte den Schlüssel einfügen');
    await act('settings', { ai_key: k });
    topSheet().close(); toast('KI-Erkennung eingeschaltet');
  },
  aiRemove: async () => { if (!(await confirmBox('Schlüssel entfernen?', 'Die KI-Erkennung ist danach aus.', 'Entfernen'))) return; await act('settings', { ai_key: '' }); topSheet().close(); },
  trash: () => openTrash(),
  restore: async el => { await act('trash/restore', { tid: el.dataset.tid }, 'Zurückgeholt'); topSheet().close(); openTrash(); },
  backups: () => openBackups(),
  restoreBackup: async el => {
    if (!(await confirmBox('Zu dieser Sicherung zurückspringen?', 'Der aktuelle Stand wird vorher gesichert.', 'Zurückspringen'))) return;
    await act('backup/restore', { name: el.dataset.n }, 'Sicherung wiederhergestellt');
    topSheet().close();
  },
};
async function deleteRecipe(r) {
  if (!(await confirmBox(`„${r.title}“ löschen?`, 'Es landet 30 Tage im Papierkorb.'))) return;
  const res = await act('recipe/delete', { id: r.id });
  if (location.hash.startsWith('#/r/')) location.hash = '#/';
  toast('Rezept gelöscht', { label: 'Rückgängig', run: () => act('trash/restore', { tid: res.tid }, 'Wiederhergestellt') });
}
function shareRecipe(r) {
  const url = (LS.get('lf-base', '') || location.origin) + '/#/r/' + r.id;
  const text = `${r.title}\n\nZutaten:\n${lines(r.ingredients).map(l => isHead(l) ? '\n' + headText(l) + ':' : '• ' + l).join('\n')}\n\nZubereitung:\n${lines(r.steps).filter(l => !isHead(l)).map((l, i) => `${i + 1}. ${l}`).join('\n')}`;
  menu($('#nav-r .nbtn:last-child') || document.body, [
    { label: 'Link teilen', icon: 'link', run: () => navigator.share ? navigator.share({ title: r.title, url }).catch(() => { }) : navigator.clipboard.writeText(url).then(() => toast('Link kopiert')) },
    { label: 'Als Text teilen', icon: 'text', run: () => navigator.share ? navigator.share({ title: r.title, text }).catch(() => { }) : navigator.clipboard.writeText(text).then(() => toast('Rezept als Text kopiert')) },
  ]);
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el && ACT[el.dataset.act]) {
    if (el.tagName === 'A' && el.dataset.act !== 'edGoto') e.preventDefault();
    ACT[el.dataset.act](el, e);
    return;
  }
  const card = e.target.closest('a.card');
  if (card) UI.from = card.dataset.from || 'rezepte';
});

$('#file-photo').addEventListener('change', async e => {
  const files = [...e.target.files];
  e.target.value = '';
  if (!files.length) return;
  if (e.target.dataset.for === 'add') return addImages(files);
  const sh = topSheet();
  if (sh?.kind !== 'editor') return;
  toast('Foto wird hochgeladen …');
  for (const f of files.slice(0, 8)) {
    try { sh.ed.st.photos.push(await uploadPhoto(await shrink(f, 1800, .85))); sh.ed.drawPhotos(); }
    catch (err) { toast(err.message); }
  }
});

// ---------------------------------------------------------------- Überall einfügen & hineinziehen
document.addEventListener('paste', e => {
  if (!ME || e.target.closest('input, textarea, [contenteditable]') || $('.cook')) return;
  const files = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/'));
  const text = e.clipboardData?.getData('text') || '';
  if (!files.length && !text.trim()) return;
  if (topSheet() && topSheet().kind !== 'add') return;
  e.preventDefault();
  const sh = openAdd();
  if (files.length) addImages(files); else useText(sh, text);
});
let dragDepth = 0;
const hasPayload = e => [...(e.dataTransfer?.types || [])].some(t => t === 'Files' || t === 'text/uri-list' || t === 'text/plain');
addEventListener('dragenter', e => { if (!ME || !hasPayload(e)) return; dragDepth++; $('#drop').hidden = false; });
addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('#drop').hidden = true; } });
addEventListener('dragover', e => { if (hasPayload(e)) e.preventDefault(); });
addEventListener('drop', e => {
  if (!hasPayload(e)) return;
  e.preventDefault(); dragDepth = 0; $('#drop').hidden = true;
  if (!ME || $('.cook')) return;
  const files = [...e.dataTransfer.files].filter(f => f.type.startsWith('image/'));
  const text = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
  const ed = topSheet()?.kind === 'editor' ? topSheet() : null;
  if (ed && files.length) { (async () => { for (const f of files) { ed.ed.st.photos.push(await uploadPhoto(await shrink(f))); ed.ed.drawPhotos(); } })(); return; }
  if (topSheet() && topSheet().kind !== 'add') return;
  const sh = openAdd();
  const first = (text || '').split('\n').find(l => l.trim() && !l.startsWith('#')) || '';
  if (files.length) addImages(files); else if (text) useText(sh, isUrl(first) ? first : text);
});
addEventListener('keydown', e => {
  if (e.key === 'Escape' && topSheet() && !topSheet().locked) { const s = topSheet(); s.tryClose ? s.tryClose() : s.close(); }
});

// ---------------------------------------------------------------- Start
function shared() {
  // Geteilt über Kurzbefehl, Lesezeichen oder Android-Teilen-Menü: /?url=… bzw. /?text=…
  const p = new URLSearchParams(location.search);
  const url = (p.get('url') || '').trim(), text = (p.get('text') || '').trim();
  if (p.has('add')) { history.replaceState(null, '', location.pathname + location.hash); return { open: true }; }
  if (!url && !text) return null;
  history.replaceState(null, '', location.pathname + location.hash);
  if (url) return { url };
  // Android teilt Links oft als Text („Titel https://…“)
  if (text.length < 400 && !text.includes('\n') && urlIn(text)) return { url: urlIn(text) };
  return { text };
}
let pendingShare = shared();
function afterStart() {
  if (pendingShare) { const s = pendingShare; pendingShare = null; openAdd(s.open ? {} : s.url ? { url: s.url } : { text: s.text }); }
}
async function boot() {
  await sync(true);
  if (!ME || !S.people.includes(ME)) {
    if (ME && S.rev) { try { await http('/api/person', { name: ME }); await sync(true); } catch { ME = ''; } }
    if (!ME) { viewWelcome(); return; }
  }
  render();
  afterStart();
}
setInterval(async () => { if (document.visibilityState === 'visible' && ME && !topSheet()?.ed) { if (await sync()) { const y = scrollY; render(); scrollTo(0, y); } } }, 20000);
document.addEventListener('visibilitychange', async () => { if (document.visibilityState === 'visible' && ME && !topSheet()?.ed && await sync()) render(); });
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('/sw.js').catch(() => { });
boot();
