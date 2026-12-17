export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const COLORS = ['#2f80ed', '#eb5757', '#27ae60', '#9b51e0', '#f2994a', '#e0499b', '#00a7a7', '#8d6e63'];

// ---------- Datos ----------
const pad = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const today = () => iso(new Date());
export const addDays = (s, n) => { const d = parseIso(s); d.setDate(d.getDate() + n); return iso(d); };
export const addMonths = (s, n) => {
  const d = parseIso(s); const day = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last)); return iso(d);
};

export const MONTHS = ['Sausis', 'Vasaris', 'Kovas', 'Balandis', 'Gegužė', 'Birželis', 'Liepa', 'Rugpjūtis', 'Rugsėjis', 'Spalis', 'Lapkritis', 'Gruodis'];
export const MONTHS_GEN = ['sausio', 'vasario', 'kovo', 'balandžio', 'gegužės', 'birželio', 'liepos', 'rugpjūčio', 'rugsėjo', 'spalio', 'lapkričio', 'gruodžio'];
export const WD_SHORT = ['Pr', 'An', 'Tr', 'Kt', 'Pn', 'Še', 'Sk'];
export const WD = ['sekmadienis', 'pirmadienis', 'antradienis', 'trečiadienis', 'ketvirtadienis', 'penktadienis', 'šeštadienis'];

export function niceDate(s, withWeekday = true) {
  if (!s) return '';
  const t = today();
  if (s === t) return 'šiandien';
  if (s === addDays(t, 1)) return 'rytoj';
  if (s === addDays(t, -1)) return 'vakar';
  const d = parseIso(s);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  let out = `${MONTHS_GEN[d.getMonth()]} ${d.getDate()} d.`;
  if (!sameYear) out = `${d.getFullYear()} m. ` + out;
  if (withWeekday) out += `, ${WD[d.getDay()]}`;
  return out;
}

export function nextRepeat(due, repeat) {
  const t = today();
  const step = (s) => repeat === 'daily' ? addDays(s, 1) : repeat === 'weekly' ? addDays(s, 7) : addMonths(s, 1);
  let n = step(due || t);
  while (n < t) n = step(n);
  return n;
}

export const REPEAT_LABEL = { '': 'Nesikartoja', daily: 'Kasdien', weekly: 'Kas savaitę', monthly: 'Kas mėnesį' };

// ---------- Pirkinių kategorijos ----------
export const CATEGORIES = [
  ['veg', '🥦 Daržovės ir vaisiai', ['bulv', 'mork', 'svogūn', 'svogun', 'česnak', 'cesnak', 'pomidor', 'agurk', 'obuol', 'banan', 'citrin', 'apelsin', 'mandarin', 'kopūst', 'kopust', 'salot', 'paprik', 'vaisi', 'daržov', 'darzov', 'uog', 'kriauš', 'vynuog', 'grib', 'krap', 'petražol', 'burok', 'cukinij', 'avokad', 'brokol', 'žirn', 'kivi', 'ananas', 'pomel', 'ridik', 'porai', 'imbier']],
  ['dairy', '🥛 Pieno produktai ir kiaušiniai', ['pien', 'sūr', 'sur', 'jogurt', 'grietin', 'sviest', 'varšk', 'varsk', 'kefyr', 'kiauš', 'kiaus', 'mocarel', 'rūgpien', 'pasukos']],
  ['bread', '🍞 Duona ir kepiniai', ['duon', 'baton', 'bandel', 'pyrag', 'lavaš', 'kruasan', 'bagel', 'tortilij', 'pita']],
  ['meat', '🥩 Mėsa ir žuvis', ['mės', 'mes', 'vištien', 'vistien', 'kiaulien', 'jautien', 'kalakut', 'dešr', 'desr', 'kumpi', 'farš', 'fars', 'žuv', 'zuv', 'lašiš', 'lasis', 'silk', 'šonin', 'sonin', 'krevet', 'tun', 'filė', 'karbonad', 'sprand']],
  ['frozen', '🧊 Šaldyti produktai', ['šaldyt', 'saldyt', 'koldūn', 'koldun', 'virtin', 'pic', 'ledai', 'ledų']],
  ['dry', '🥫 Bakalėja', ['makaron', 'ryž', 'ryz', 'grik', 'milt', 'cukr', 'drusk', 'aliej', 'kav', 'arbat', 'padaž', 'padaz', 'kečup', 'kecup', 'majonez', 'garstyč', 'konserv', 'dribsn', 'prieskon', 'pipir', 'medus', 'medaus', 'uogien', 'acto', 'actas', 'avižin', 'kruop', 'pupel', 'lęšiai', 'lesiai', 'mieli', 'sod', 'kakav', 'spaget', 'trašk', 'trask']],
  ['sweet', '🍫 Saldumynai ir užkandžiai', ['šokolad', 'sokolad', 'saldain', 'sausain', 'riešut', 'riesut', 'zefyr', 'vafl', 'tort', 'kepin']],
  ['drink', '🥤 Gėrimai', ['vanduo', 'vandens', 'vand', 'sult', 'gaiv', 'alus', 'alaus', 'vyn', 'limonad', 'kol', 'gira', 'giros', 'energet', 'mineral']],
  ['home', '🧴 Buitis ir higiena', ['muil', 'šampūn', 'sampun', 'dant', 'tualet', 'servetėl', 'serveteles', 'popier', 'skalb', 'plovikl', 'indaplov', 'kempin', 'šiukšl', 'siuksl', 'maiš', 'mais', 'dezodor', 'skust', 'vatos', 'vatin', 'kremas', 'kremo', 'baliklis', 'valikl', 'folij', 'plėvel', 'lemput', 'baterij', 'dušo', 'duso', 'higien']],
  ['other', '📦 Kita', []]
];
export const CAT_LABEL = Object.fromEntries(CATEGORIES.map(([k, l]) => [k, l]));

export function guessCategory(name) {
  const words = name.toLowerCase().split(/[^a-ząčęėįšųūž]+/).filter(Boolean);
  for (const [k, , keys] of CATEGORIES) {
    if (words.some((w) => keys.some((kw) => w.startsWith(kw)))) return k;
  }
  return 'other';
}

const QTY = '(\\d+(?:[.,]\\d+)?\\s*(?:vnt|kg|g|l|ml|pak|dėž|dez|butel|but)?\\.?)';
export function parseItem(text) {
  let name = text.trim(), qty = '';
  let m = name.match(new RegExp('^' + QTY + '\\s+(.+)$', 'i'));
  if (m) { qty = m[1]; name = m[2]; } else {
    m = name.match(new RegExp('^(.+?)\\s+[x×]?' + QTY + '$', 'i'));
    if (m) { name = m[1]; qty = m[2]; }
  }
  name = name.charAt(0).toUpperCase() + name.slice(1);
  return { name, qty: qty.trim() };
}
