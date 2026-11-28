import {
  Client,
  GatewayIntentBits,
  SlashCommandBuilder,
  REST,
  Routes,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  ChannelType,
  MessageFlags,
  AttachmentBuilder,
} from 'discord.js';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const token = process.env.DISCORD_TOKEN;
const LOG_CHANNEL_ID = '1576276587299475476';
const GUILD_ID = '1569401871158870016';
const MEMBER_ROLE_ID = '1569782700062015558';

const ADMIN = PermissionFlagsBits.Administrator;

const COLORS = {
  support: 0x8fd3ff,
  buy: 0x9be59b,
  admin: 0xff9e9e,
  log: 0x2b2d31,
  ok: 0x57f287,
  bad: 0xed4245,
};

const LABELS = { support: 'Support', buy: 'Buy', admin: 'Admin' };
const ICONS = { support: '✉️', buy: '💰', admin: '🛠️' };

const TICKET_INTRO = {
  support: 'Describe your request in as much detail as you can. Screenshots and message links help a lot.',
  buy: 'Tell us exactly what you want and how much. A staff member will confirm the price and stock.',
  admin: 'Explain the issue and a manager will pick this up as soon as possible.',
};

const DEGRADE = {
  1: "You're so useless, {user}",
  2: 'Such a bad boy, {user}, such a bad boy.',
  3: 'Mhm mommy might have to punish you for that, you pathetic fucking puppy, {user}',
};

const PRAISE = {
  1: 'You did very good, {user}!',
  2: "I'm so proud of you {user}, you did so good!",
  3: "Mhm mommy's so proud of you {user}, you've been such a good boy!",
};

const DATA_FILE = './data.json';
let data = { counters: {}, tickets: {}, open: {} };
try {
  if (fs.existsSync(DATA_FILE)) data = { ...data, ...JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) };
} catch {}
const saveData = () => fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));

// ───────────────────────────── shop assets ─────────────────────────────

const ASSET_DIR = './assets';
const ASSET_SOURCES = {
  banner:
    'https://media.discordapp.net/attachments/1576203607806714027/1576215142142713989/assetsbanner.png?ex=6b0c1c3e&is=6b0acabe&hm=3c99264d7fcbebe634ab1c56d9358e5642706d4acb6f3275d7c2f20b08549f0d&format=webp&quality=lossless',
  logo:
    'https://media.discordapp.net/attachments/1576203607806714027/1576215125940109422/logo.png?ex=6b0c1c3a&is=6b0acaba&hm=12bfa9dcea39dcb7658bfac0af5582712024d519e0b9bf79dc2c282945c67be0&format=webp&quality=lossless',
};

const assets = { banner: null, logo: null };

async function ensureAsset(key, url) {
  fs.mkdirSync(ASSET_DIR, { recursive: true });

  const cached = fs.readdirSync(ASSET_DIR).find((f) => f.startsWith(`${key}.`));
  if (cached) {
    assets[key] = { buf: fs.readFileSync(path.join(ASSET_DIR, cached)), name: cached };
  }

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 500) throw new Error('empty body');
    const type = res.headers.get('content-type') ?? '';
    const ext = type.includes('png') ? '.png' : type.includes('gif') ? '.gif' : '.webp';
    const name = key + ext;
    if (cached && cached !== name) fs.rmSync(path.join(ASSET_DIR, cached), { force: true });
    fs.writeFileSync(path.join(ASSET_DIR, name), buf);
    assets[key] = { buf, name };
    console.log(`asset ${key} cached (${buf.length} bytes)`);
  } catch (err) {
    console.log(`asset ${key} download failed (${err.message})${assets[key] ? ', using cached copy' : ''}`);
  }
}

const assetUrl = (key) => (assets[key] ? `attachment://${assets[key].name}` : null);

const assetFiles = () => {
  const files = [];
  if (assets.logo) files.push(new AttachmentBuilder(assets.logo.buf, { name: assets.logo.name }));
  if (assets.banner) files.push(new AttachmentBuilder(assets.banner.buf, { name: assets.banner.name }));
  return files;
};

// ───────────────────────────── vouch engine ─────────────────────────────

const VOUCH_USERNAMES = [
  'wimp', 'apron', 'lure', 'holystone', 'wealthy', 'alert', 'terrible', 'kindly',
  'colt', 'heritage', 'deliver', 'income', 'plunk', 'awed', 'total', 'anybody',
  'temporary', 'raven', 'stick', 'enjoin', 'frighten', 'excuse', 'hunt', 'kettle',
  'tea', 'converting', 'kneel', 'bracelet', 'bazaar', 'pitch', 'promotion',
  'pplover', 'weekend', 'browtf', 'sugary', 'hazmat', 'honeycomb', 'waffle',
  'magistrate', 'strip', 'winning', 'ribbon', 'cete', 'upon', 'growth', 'mute',
  'cheerful', 'employer', 'normally', 'rinse', 'cyclist', 'thorns75', 'fez',
  'coati', 'hyena', 'trite', 'mercurial', 'wildebeest', 'garment', 'aberrant',
  'enormous', 'celebrity', 'grass', 'peaceful', 'threat', 'ship', 'shooting',
  'flowerpot', 'emotion', 'below33', 'attract', 'horseradish', 'undershirt',
  'corncob', 'latch', 'sullen', 'dormant', 'yodel', 'crate', 'fumble', 'jagged',
  'kelp', 'lunar', 'mossy', 'nimbus', 'obsidian', 'pylon', 'quilt', 'radish',
  'stark', 'tundra', 'umber', 'vellum', 'wicker', 'xenon', 'yarrow', 'zephyr',
  'anvil', 'bramble', 'cinder', 'dusk', 'ember', 'hollow', 'harbor', 'pilot',
  'signal', 'gravel', 'marble', 'sorrel', 'thistle', 'vapid',
];

const CATEGORIES = {
  robux: { label: 'Robux™', badge: 'R$', banner: 'SHOP | GG/ROHUBB', emoji: '<:robux:1576218485665702061>', top: [28, 28, 30], bottom: [150, 150, 156] },
  boosts: { label: 'Discord Boosts', badge: 'B+', banner: 'SHOP | GG/ROHUBB', emoji: '<:booster:1576218772224610544>', top: [30, 20, 42], bottom: [146, 84, 188] },
  nitro: { label: 'Discord Nitro', badge: 'N', banner: 'SHOP | GG/ROHUBB', emoji: '<:nitro:1576218646282510376>', top: [28, 18, 48], bottom: [152, 92, 222] },
  rap: { label: 'RAP', badge: 'RH', banner: 'SHOP | GG/ROHUBB', emoji: '<:limiteds:1576218308082925730>', top: [20, 22, 24], bottom: [120, 160, 130] },
};

const CRYPTO_EMOJI = '<:crypto:1576218522210668784>';

const ROLE_WEIGHTS = { buyer: 0.66, seller: 0.34 };
const PURCHASE_WEIGHTS = { robux: 0.55, boosts: 0.30, nitro: 0.15 };
const RATING_WEIGHTS = { 5: 0.20, 4: 0.45, 3: 0.35 };

const STOCK = {
  boostPackages: { 1: 2.0, 2: 3.5, 3: 4.5, 5: 6.0, 7: 8.0, 10: 10.0, 14: 12.0 },
  nitro: { 'Discord Nitro (1 Month)': 4.99, 'Discord Nitro (3 Month)': 12.99 },
  robuxTiers: [5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100],
  robuxPricePer10k: 8,
  rapTiers: [
    [300, 999, 0.22], [1000, 4500, 0.40], [4500, 12000, 0.24],
    [12000, 30000, 0.10], [30000, 60000, 0.03], [60000, 110000, 0.01],
  ],
  rapBundleChance: 0.13,
  rapBundleCeiling: 15000,
};

const PAYMENTS = {
  small: { LTC: 0.46, 'USDT (TRC20)': 0.20, SOL: 0.12, BTC: 0.12, 'USDC (SOL)': 0.06, ETH: 0.04 },
  large: { BTC: 0.34, LTC: 0.24, ETH: 0.20, 'USDT (TRC20)': 0.14, SOL: 0.05, 'USDC (SOL)': 0.03 },
};
const LARGE_TICKET = 40;

const PAYOUT_BY_RATING = {
  5: ['instant', 'under 1 min', 'same minute', 'paid up front'],
  4: ['under 5 min', 'few mins', 'under 10 min', 'instant'],
  3: ['~30 min', 'took a bit', 'under 2 hrs', 'late but paid'],
};

const NOTES = {
  buyer: {
    5: ['W seller', 'legit', 'clean', 'goes hard', 'instant', 'vouch', 'big vouch', 'smooth', 'no issues', 'all good', 'fast as hell', 'paid n got it', 'clutch', 'goated', 'fire', 'ez', 'trusted', 'my go to', 'clean deal', 'quick drop', 'solid', 'underrated', '10/10', 'returning again', '3rd time now', 'sorted in seconds', 'no hassle at all', 'fair rates', 'proper plug', 'gas service', 'blessed', 'cheap n quick', 'would vouch again', 'all legit', 'got it in a minute'],
    4: ['all good', 'small wait', 'fine', 'worked fine', 'no complaints', 'took a few mins', 'sound', 'ok deal', 'decent', 'would buy again', 'not instant but fine', 'got what i paid for', 'waited a bit', 'fine overall', 'legit', 'sorted', 'happy', 'fair deal', 'no issues after', 'would come back', 'works fine', 'bit of a wait', 'slow start but fine', 'good price', 'still good', 'all sorted', 'nothing bad to say', 'fine service', 'got there', 'no fuss'],
    3: ['took a while', 'bit slow', 'slow but legit', 'worked out in the end', 'delivered eventually', 'mid', 'took ages', 'had to message twice', 'not fast', 'waited longer than said', 'eventually sorted', 'average', 'meh', 'got there in the end', 'just slow', 'slow start', 'had to nudge', 'long wait', 'not quick', 'took its time', 'waited ages', 'works but slow', 'bit of a drag', 'got it tho'],
  },
  seller: {
    5: ['paid instantly', 'clean sale', 'no fuss', 'big vouch', 'quick payer', 'no haggling', 'legit buyer', 'W buyer', 'paid up front', 'trusted', 'ez deal', 'polite and quick', 'instant payout', 'would sell again', 'paid before i asked', 'straight payment', 'no stress', 'respect', 'goated', 'smooth', 'no games', 'fair offer', 'paid asking', 'sorted in seconds', 'best buyer', 'no lowballing', 'instant', '10/10', 'proper sound', 'clutch buyer'],
    4: ['paid fine', 'small wait', 'all good', 'sold fine', 'no issues', 'paid after a few mins', 'good', 'no complaints', 'minor delay', 'would sell again', 'fair buyer', 'paid', 'fine overall', 'sound', 'ok deal', 'decent', 'sorted', 'happy', 'paid in the end', 'took a few mins', 'works fine', 'no fuss', 'legit', 'would deal again', 'fine deal', 'good buyer', 'straight deal', 'easy'],
    3: ['slow payer', 'paid eventually', 'took a while to pay', 'mid', 'bit of a wait', 'had to remind him', 'not quick', 'paid late', 'waited longer than agreed', 'dead replies', 'average buyer', 'meh', 'got there in the end', 'slow one', 'just slow', 'paid tho', 'dragged it out', 'slow but paid', 'took ages', 'long wait', 'slow start', 'not fast', 'paid in the end', 'bit of a drag'],
  },
};

const VOUCH_EMOJI = ['🔥', '💯', '🙏', '⚡', '✅', '🤝', '🫡', '👑', '🥶'];

// ───────────────────────────── png fallback art ─────────────────────────────

const FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  3: ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  9: ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '/': ['00001', '00001', '00010', '00100', '01000', '10000', '10000'],
  '|': ['00100', '00100', '00100', '00100', '00100', '00100', '00100'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  $: ['00100', '01111', '10100', '01110', '00101', '11110', '00100'],
};

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

const pngChunk = (tag, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(tag, 'latin1'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};

const makePng = (width, height, rows) => {
  const raw = Buffer.concat(rows.map((r) => Buffer.concat([Buffer.from([0]), r])));
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 6 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
};

const makeCanvas = (width, height, top, bottom) => {
  const rows = [];
  for (let y = 0; y < height; y++) {
    const t = y / Math.max(height - 1, 1);
    const rgb = Buffer.from([0, 1, 2].map((i) => Math.round(top[i] + (bottom[i] - top[i]) * t)));
    rows.push(Buffer.concat(Array(width).fill(rgb)));
  }
  const edge = Buffer.from([0, 1, 2].map((i) => Math.min(255, bottom[i] + 70)));
  rows[0] = Buffer.concat(Array(width).fill(edge));
  rows[height - 1] = Buffer.concat(Array(width).fill(edge));
  return rows;
};

const drawText = (rows, text, scale, colour) => {
  const width = rows[0].length / 3;
  const height = rows.length;
  text = text.toUpperCase();
  const span = text.length * 6 * scale - scale;
  let x = Math.floor((width - span) / 2);
  const y = Math.floor((height - 7 * scale) / 2);
  const col = Buffer.from(colour);
  for (const char of text) {
    const glyph = FONT[char] ?? FONT[' '];
    for (let gy = 0; gy < glyph.length; gy++) {
      for (let gx = 0; gx < glyph[gy].length; gx++) {
        if (glyph[gy][gx] !== '1') continue;
        for (let dy = 0; dy < scale; dy++) {
          for (let dx = 0; dx < scale; dx++) {
            const px = x + gx * scale + dx;
            const py = y + gy * scale + dy;
            if (px < 0 || px >= width || py < 0 || py >= height) continue;
            col.copy(rows[py], px * 3);
          }
        }
      }
    }
    x += 6 * scale;
  }
};

const fitScale = (text, width, limit) => {
  for (let scale = limit; scale > 2; scale--) {
    if (text.length * 6 * scale - scale <= width - 24) return scale;
  }
  return 3;
};

const makeBanner = (text, top, bottom) => {
  const w = 520;
  const h = 128;
  const rows = makeCanvas(w, h, top, bottom);
  drawText(rows, text, fitScale(text, w, 6), [248, 244, 232]);
  return makePng(w, h, rows);
};

const makeBadge = (text, top, bottom) => {
  const s = 112;
  const rows = makeCanvas(s, s, top, bottom);
  drawText(rows, text, fitScale(text, s, 9), [250, 248, 240]);
  return makePng(s, s, rows);
};

// ───────────────────────────── vouch generation ─────────────────────────────

const rnd = (lo, hi) => Math.floor(Math.random() * (hi - lo + 1)) + lo;
const choice = (arr) => arr[Math.floor(Math.random() * arr.length)];

const recent = { users: [], notes: [], products: [], payments: [], cats: [], ratings: [] };
const push = (key, value, cap) => {
  recent[key].push(value);
  if (recent[key].length > cap) recent[key].shift();
};

const pickFresh = (pool, key, cap) => {
  const options = pool.filter((v) => !recent[key].includes(v));
  const value = choice(options.length ? options : pool);
  push(key, value, cap);
  return value;
};

const weighted = (map) => {
  const keys = Object.keys(map);
  const total = keys.reduce((a, k) => a + Number(map[k]), 0);
  let roll = Math.random() * total;
  for (const key of keys) {
    roll -= Number(map[key]);
    if (roll <= 0) return key;
  }
  return keys[keys.length - 1];
};

const money = (v) => `$${v.toFixed(2)}`;
const rapLabel = (v) => (v < 1000 ? `RAP ${v}` : v < 10000 ? `RAP ${(v / 1000).toFixed(1)}K` : `RAP ${Math.round(v / 1000)}K`);
const stars = (r) => '★'.repeat(r) + '☆'.repeat(5 - r);

const nextCategory = () => {
  if (Math.random() < ROLE_WEIGHTS.seller) {
    push('cats', 'rap', 2);
    return ['seller', 'rap'];
  }
  let kind = weighted(PURCHASE_WEIGHTS);
  if (recent.cats.slice(-2).every((c) => c === kind)) {
    const alt = Object.keys(PURCHASE_WEIGHTS).filter((k) => k !== kind);
    kind = choice(alt);
  }
  push('cats', kind, 2);
  return ['buyer', kind];
};

const nextRating = () => {
  let rating = Number(weighted(RATING_WEIGHTS));
  if (recent.ratings.slice(-2).every((r) => r === rating)) {
    const alt = [5, 4, 3].filter((r) => r !== rating);
    rating = Number(weighted(Object.fromEntries(alt.map((r) => [r, RATING_WEIGHTS[r]]))));
  }
  push('ratings', rating, 2);
  return rating;
};

const paymentLine = (price) =>
  `${CRYPTO_EMOJI} ${pickFresh(Object.keys(price >= LARGE_TICKET ? PAYMENTS.large : PAYMENTS.small), 'payments', 2)}`;

const makeNote = (role, rating) => {
  let note = choice(NOTES[role][rating]);
  for (let i = 0; i < 8; i++) {
    note = choice(NOTES[role][rating]);
    if (!recent.notes.includes(note)) break;
  }
  push('notes', note, 30);
  if (rating === 5 && Math.random() < 0.1) note += ` (${rnd(2, 9)}x)`;
  if (/^[a-z]/.test(note) && !/[.!?]$/.test(note) && Math.random() < 0.16) {
    note = note[0].toUpperCase() + note.slice(1);
  }
  if (Math.random() < { 5: 0.26, 4: 0.18, 3: 0.09 }[rating]) note += ` ${choice(VOUCH_EMOJI)}`;
  return note;
};

const purchase = (kind) => {
  if (kind === 'robux') {
    const tier = pickFresh(STOCK.robuxTiers, 'products', 2);
    return { product: `${tier}k Robux`, price: (tier / 10) * STOCK.robuxPricePer10k };
  }
  if (kind === 'boosts') {
    const count = pickFresh(Object.keys(STOCK.boostPackages), 'products', 2);
    return { product: `${count}x Discord Boosts`, price: STOCK.boostPackages[count] };
  }
  const name = pickFresh(Object.keys(STOCK.nitro), 'products', 2);
  return { product: name, price: STOCK.nitro[name] };
};

const demandFor = (value) => {
  if (value < 5000) return choice(['Low', 'Low', 'Mid']);
  if (value < 15000) return choice(['Mid', 'Mid-High']);
  if (value < 40000) return choice(['High', 'Mid-High']);
  return choice(['High', 'Very High']);
};

const rapValue = () => {
  const idx = Number(weighted(Object.fromEntries(STOCK.rapTiers.map((t, i) => [i, t[2]]))));
  const [lo, hi] = STOCK.rapTiers[idx];
  return rnd(lo, hi);
};

const stampNow = () => {
  const d = new Date();
  return `Today at ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const artFiles = (category) => {
  const files = [];
  let thumb;
  let image;

  if (assets.logo) {
    files.push(new AttachmentBuilder(assets.logo.buf, { name: assets.logo.name }));
    thumb = assetUrl('logo');
  }
  if (assets.banner) {
    files.push(new AttachmentBuilder(assets.banner.buf, { name: assets.banner.name }));
    image = assetUrl('banner');
  }

  const meta = CATEGORIES[category];
  if (!thumb) {
    const name = `badge-${category}.png`;
    files.push(new AttachmentBuilder(makeBadge(meta.badge, meta.top, meta.bottom), { name }));
    thumb = `attachment://${name}`;
  }
  if (!image) {
    const name = `banner-${category}.png`;
    files.push(new AttachmentBuilder(makeBanner(meta.banner, meta.top, meta.bottom), { name }));
    image = `attachment://${name}`;
  }

  return { files, thumb, image };
};

const buildVouch = () => {
  data.counters.vouch = (data.counters.vouch ?? rnd(240, 1180)) + 1;
  saveData();
  const number = String(data.counters.vouch).padStart(4, '0');

  const [role, category] = nextCategory();
  const rating = nextRating();
  const when = stampNow();
  const note = makeNote(role, rating);

  let title;
  let fields;
  let footer;

  if (role === 'buyer') {
    const meta = CATEGORIES[category];
    const { product, price } = purchase(category);
    title = `${meta.label} | New Completed Order!`;
    fields = [
      ['Star Rating', `${stars(rating)} (${rating}/5)`, true],
      ['Product Purchased', `${meta.emoji} ${product}`, false],
      ['USD Spent', money(price), true],
      ['Payment Method', paymentLine(price), false],
    ];
    footer = `🤖 Rohubb • Thank you for purchasing • ${when}`;
  } else {
    const first = rapValue();
    let total = first;
    let label = `${rapLabel(first)} item`;
    if (first <= STOCK.rapBundleCeiling && Math.random() < STOCK.rapBundleChance) {
      const second = rnd(250, Math.max(Math.floor(first / 2), 300));
      total = first + second;
      label = `${rapLabel(first)} + ${rapLabel(second).replace('RAP ', '')} bundle`;
    }
    title = `${rapLabel(first)} | New Completed Sale!`;
    fields = [
      ['Star Rating', `${stars(rating)} (${rating}/5)`, true],
      ['Item Sold', `${CATEGORIES.rap.emoji} ${label}`, false],
      ['Demand', demandFor(total), true],
      ['Payout Speed', `${CRYPTO_EMOJI} ${choice(PAYOUT_BY_RATING[rating])}`, false],
      ['Paid Via', paymentLine(20), false],
    ];
    footer = `🤖 Rohubb • Thank you for selling • ${when}`;
  }

  const embed = new EmbedBuilder().setColor(0xffffff).setTitle(title).setFooter({ text: footer });
  for (const [name, value, pill] of fields) {
    embed.addFields({ name, value: pill ? `\`${value}\`` : value });
  }

  const { files, thumb, image } = artFiles(category);
  embed.setThumbnail(thumb).setImage(image);

  return { embed, files, number, note, rating };
};

const PACES = { slow: [600, 3300], normal: [90, 420], fast: [12, 45] };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const vouchJobs = new Set();

// ───────────────────────────── commands ─────────────────────────────

const commands = [
  new SlashCommandBuilder()
    .setName('purge')
    .setDescription('Delete messages in this channel')
    .addIntegerOption((o) =>
      o.setName('amount').setDescription('How many messages (1-100)').setRequired(true).setMinValue(1).setMaxValue(100)
    )
    .setDefaultMemberPermissions(ADMIN),

  new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Ban a member')
    .addUserOption((o) => o.setName('member').setDescription('Who to ban').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Why').setRequired(true))
    .setDefaultMemberPermissions(ADMIN),

  new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Kick a member')
    .addUserOption((o) => o.setName('member').setDescription('Who to kick').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Why').setRequired(true))
    .setDefaultMemberPermissions(ADMIN),

  new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('Timeout a member')
    .addUserOption((o) => o.setName('member').setDescription('Who to timeout').setRequired(true))
    .addIntegerOption((o) =>
      o.setName('minutes').setDescription('Duration in minutes').setRequired(true).setMinValue(1).setMaxValue(40320)
    )
    .addStringOption((o) => o.setName('reason').setDescription('Why').setRequired(true))
    .setDefaultMemberPermissions(ADMIN),

  new SlashCommandBuilder().setName('panel').setDescription('Send the ticket panel').setDefaultMemberPermissions(ADMIN),

  new SlashCommandBuilder()
    .setName('message')
    .setDescription('Repost a message, fully')
    .addStringOption((o) => o.setName('message_id').setDescription('Message ID').setRequired(true))
    .setDefaultMemberPermissions(ADMIN),

  new SlashCommandBuilder()
    .setName('degrade')
    .setDescription('Degrade someone')
    .addUserOption((o) => o.setName('user').setDescription('Who').setRequired(true))
    .addIntegerOption((o) => o.setName('level').setDescription('1-3').setRequired(true))
    .setDefaultMemberPermissions(ADMIN),

  new SlashCommandBuilder()
    .setName('praise')
    .setDescription('Praise someone')
    .addUserOption((o) => o.setName('user').setDescription('Who').setRequired(true))
    .addIntegerOption((o) => o.setName('level').setDescription('1-3').setRequired(true))
    .setDefaultMemberPermissions(ADMIN),

  new SlashCommandBuilder()
    .setName('vouch')
    .setDescription('Post completed-order vouches')
    .addIntegerOption((o) =>
      o.setName('amount').setDescription('How many vouches').setRequired(true).setMinValue(1).setMaxValue(25)
    )
    .addStringOption((o) =>
      o
        .setName('pace')
        .setDescription('Spacing between posts')
        .addChoices(
          { name: 'fast (15-45s)', value: 'fast' },
          { name: 'normal (2-7 min)', value: 'normal' },
          { name: 'slow (10-55 min)', value: 'slow' }
        )
    ),
].map((c) => c.toJSON());

const rest = new REST({ version: '10' }).setToken(token);
const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers] });

const log = async (embed) => {
  const ch = await client.channels.fetch(LOG_CHANNEL_ID).catch(() => null);
  if (ch) ch.send({ embeds: [embed] }).catch(() => {});
};

const base = (title, color) =>
  new EmbedBuilder().setColor(color).setTitle(title).setTimestamp().setFooter({ text: 'ROHUBB' });

client.once('ready', async () => {
  console.log(`online as ${client.user.tag}`);
  await rest.put(Routes.applicationCommands(client.user.id), { body: [] }).catch(() => {});
  await rest.put(Routes.applicationGuildCommands(client.user.id, GUILD_ID), { body: commands });
  console.log('commands registered');
  await ensureAsset('banner', ASSET_SOURCES.banner);
  await ensureAsset('logo', ASSET_SOURCES.logo);
});

client.on('guildMemberAdd', async (member) => {
  if (member.guild.id !== GUILD_ID) return;
  await member.roles.add(MEMBER_ROLE_ID).catch((e) => console.log(`autorole failed: ${e.message}`));
});

client.on('interactionCreate', async (i) => {
  try {
    if (i.isStringSelectMenu()) return handleSelect(i);
    if (i.isButton()) return handleButton(i);
    if (!i.isChatInputCommand()) return;

    if (i.commandName === 'degrade' || i.commandName === 'praise') {
      const user = i.options.getUser('user');
      const level = i.options.getInteger('level');
      if (level < 1 || level > 3) {
        return i.reply({ content: 'Type a number from 1-3.', flags: MessageFlags.Ephemeral });
      }
      const table = i.commandName === 'degrade' ? DEGRADE : PRAISE;
      await i.reply({ content: table[level].replace('{user}', `${user}`), allowedMentions: { parse: ['users'] } });
      return;
    }

    if (i.commandName === 'vouch') {
      if (!i.memberPermissions?.has(ADMIN)) {
        return i.reply({
          content: '**This channel is for customers.**\n\nBuy something and your order gets posted here.\n\n-# Open a ticket with `/panel` to order',
          flags: MessageFlags.Ephemeral,
        });
      }
      if (vouchJobs.has(i.channelId)) {
        return i.reply({ content: 'Already posting vouches here.', flags: MessageFlags.Ephemeral });
      }
      const amount = i.options.getInteger('amount');
      const pace = i.options.getString('pace') ?? 'normal';
      await i.reply({
        content: `Posting **${amount}** vouch${amount === 1 ? '' : 'es'} · **${pace}**`,
        flags: MessageFlags.Ephemeral,
      });
      runVouches(i.channel, amount, pace);
      return;
    }

    if (i.commandName === 'purge') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const amount = i.options.getInteger('amount');
      const deleted = await i.channel.bulkDelete(amount, true);
      await i.editReply(`Deleted **${deleted.size}** message(s).`);
      await log(
        base('Messages Purged', COLORS.log).addFields(
          { name: 'Channel', value: `<#${i.channelId}>`, inline: true },
          { name: 'Amount', value: `${deleted.size}`, inline: true },
          { name: 'By', value: `${i.user}`, inline: true }
        )
      );
      return;
    }

    if (i.commandName === 'ban') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const user = i.options.getUser('member');
      const reason = i.options.getString('reason');
      const member = await i.guild.members.fetch(user.id).catch(() => null);
      if (member) await member.ban({ reason });
      else await i.guild.bans.create(user.id, { reason });
      await i.editReply(`Banned **${user.tag}**.`);
      await log(
        base('Member Banned', COLORS.bad)
          .setThumbnail(user.displayAvatarURL())
          .addFields(
            { name: 'User', value: `${user} \`${user.id}\`` },
            { name: 'Reason', value: reason },
            { name: 'By', value: `${i.user}`, inline: true }
          )
      );
      return;
    }

    if (i.commandName === 'kick') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const user = i.options.getUser('member');
      const reason = i.options.getString('reason');
      const member = await i.guild.members.fetch(user.id);
      await member.kick(reason);
      await i.editReply(`Kicked **${user.tag}**.`);
      await log(
        base('Member Kicked', COLORS.bad)
          .setThumbnail(user.displayAvatarURL())
          .addFields(
            { name: 'User', value: `${user} \`${user.id}\`` },
            { name: 'Reason', value: reason },
            { name: 'By', value: `${i.user}`, inline: true }
          )
      );
      return;
    }

    if (i.commandName === 'timeout') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const user = i.options.getUser('member');
      const minutes = i.options.getInteger('minutes');
      const reason = i.options.getString('reason');
      const member = await i.guild.members.fetch(user.id);
      await member.timeout(minutes * 60 * 1000, reason);
      await i.editReply(`Timed out **${user.tag}** for **${minutes}m**.`);
      await log(
        base('Member Timed Out', COLORS.bad)
          .setThumbnail(user.displayAvatarURL())
          .addFields(
            { name: 'User', value: `${user} \`${user.id}\`` },
            { name: 'Duration', value: `${minutes} minute(s)`, inline: true },
            { name: 'Reason', value: reason },
            { name: 'By', value: `${i.user}`, inline: true }
          )
      );
      return;
    }

    if (i.commandName === 'panel') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });

      const embed = new EmbedBuilder()
        .setColor(0x2b2d31)
        .setDescription(
          [
            '# Rohub - Tickets',
            '',
            '*Pick the correct category, that way we can assist you properly!*',
            '',
            '',
            '> <:support:1576377047440298064> **SUPPORT** - For general support, questions, guidance, anything.',
            '',
            '',
            '> <:cart:1576377007057539143> **BUY** - For purchasing or questions regarding purchasing.',
            '',
            '',
            '> <:admin:1576377543819399280> **ADMIN** - For admin only support, bug reporting, private questions.',
            '',
            '',
            '___Please stick to one ticket at a time!___',
          ].join('\n')
        );

      if (assets.logo) embed.setThumbnail(assetUrl('logo'));
      if (assets.banner) embed.setImage(assetUrl('banner'));

      const menu = new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId('ticket:select')
          .setPlaceholder('Select a category')
          .addOptions(
            { label: 'Support', value: 'support', emoji: { id: '1576377047440298064' }, description: 'General support, questions, guidance' },
            { label: 'Buy', value: 'buy', emoji: { id: '1576377007057539143' }, description: 'Purchasing or questions regarding purchasing' },
            { label: 'Admin', value: 'admin', emoji: { id: '1576377543819399280' }, description: 'Admin only support, bug reports, private questions' }
          )
      );

      await i.channel.send({ embeds: [embed], components: [menu], files: assetFiles() });
      await i.editReply('Panel sent.');
      return;
    }

    if (i.commandName === 'message') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const id = i.options.getString('message_id').trim();
      const found = await findMessage(i.guild, i.channel, id);
      if (!found) return i.editReply('Message not found.');

      const embeds = found.embeds.map((raw) => {
        const embed = EmbedBuilder.from(raw);
        if (assets.logo) embed.setThumbnail(assetUrl('logo'));
        if (assets.banner) embed.setImage(assetUrl('banner'));
        return embed;
      });

      const files = embeds.length ? assetFiles() : [];

      for (const att of found.attachments.values()) {
        const res = await fetch(att.url).catch(() => null);
        if (!res || !res.ok) continue;
        files.push(new AttachmentBuilder(Buffer.from(await res.arrayBuffer()), { name: att.name }));
      }

      await i.channel.send({
        content: found.content || undefined,
        embeds,
        files,
        allowedMentions: { parse: [] },
      });
      await i.editReply('Reposted.');
      return;
    }
  } catch (err) {
    console.error(err);
    const msg = `Error: ${err.message ?? err}`;
    if (i.deferred || i.replied) i.editReply(msg).catch(() => {});
    else i.reply({ content: msg, flags: MessageFlags.Ephemeral }).catch(() => {});
  }
});

async function runVouches(channel, amount, pace) {
  vouchJobs.add(channel.id);
  const [lo, hi] = PACES[pace] ?? PACES.normal;
  try {
    for (let n = 0; n < amount; n++) {
      if (n > 0) await sleep(rnd(lo, hi) * 1000);
      const { embed, files, number, rating, note } = buildVouch();
      await channel.send({ embeds: [embed], files }).catch((e) => console.error(number, e.message));
      console.log(`vouch #${number} ${rating}/5 ${note}`);
    }
  } finally {
    vouchJobs.delete(channel.id);
  }
}

async function findMessage(guild, currentChannel, id) {
  let msg = await currentChannel.messages.fetch(id).catch(() => null);
  if (msg) return msg;
  for (const ch of guild.channels.cache.values()) {
    if (ch.id === currentChannel.id) continue;
    if (ch.type !== ChannelType.GuildText && ch.type !== ChannelType.GuildAnnouncement) continue;
    msg = await ch.messages.fetch(id).catch(() => null);
    if (msg) return msg;
  }
  return null;
}

async function handleSelect(i) {
  if (i.customId !== 'ticket:select') return;
  await openTicket(i, i.values[0]);
}

async function handleButton(i) {
  if (i.customId === 'ticket:close') return closeTicket(i);
}

async function openTicket(i, type) {
  if (!LABELS[type]) return;

  await i.deferReply({ flags: MessageFlags.Ephemeral });

  const guild = i.guild;
  data.counters[type] = (data.counters[type] ?? 0) + 1;
  const uid = `${type}-${String(data.counters[type]).padStart(4, '0')}`;

  const overwrites = [
    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
    {
      id: i.user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
      ],
    },
    {
      id: client.user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.ReadMessageHistory,
      ],
    },
  ];

  for (const role of guild.roles.cache.values()) {
    if (role.id === guild.roles.everyone.id) continue;
    if (!role.permissions.has(PermissionFlagsBits.Administrator)) continue;
    overwrites.push({
      id: role.id,
      allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory],
    });
  }

  const channel = await guild.channels.create({
    name: uid,
    type: ChannelType.GuildText,
    permissionOverwrites: overwrites,
  });

  data.tickets[uid] = { userId: i.user.id, type, createdAt: Date.now() };
  data.open[channel.id] = { uid, userId: i.user.id, type };
  saveData();

  const intro = new EmbedBuilder()
    .setColor(COLORS[type])
    .setDescription(
      [
        `### ${ICONS[type]} ${LABELS[type]} · \`${uid}\``,
        '',
        `Hey ${i.user}, thanks for opening a ticket.`,
        '',
        TICKET_INTRO[type],
        '',
        '**Before you close it:**',
        '-# Make sure everything is sorted, and leave the order details in here.',
        '',
        '-# Close with the button below when you are done.',
      ].join('\n')
    )
    .setFooter({ text: 'ROHUBB' })
    .setTimestamp();

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('ticket:close').setLabel('Close Ticket').setEmoji('🔒').setStyle(ButtonStyle.Secondary)
  );

  await channel.send({ content: `${i.user}`, embeds: [intro], components: [row] });
  await i.editReply(`Opened ${channel}`);

  await log(
    base('Ticket Opened', COLORS.ok).addFields(
      { name: 'Ticket', value: `\`${uid}\``, inline: true },
      { name: 'Type', value: LABELS[type], inline: true },
      { name: 'Channel', value: `<#${channel.id}>`, inline: true },
      { name: 'User', value: `${i.user} \`${i.user.id}\`` }
    )
  );
}

async function closeTicket(i) {
  const info = data.open[i.channelId];
  if (!info) return i.reply({ content: 'Not a tracked ticket.', flags: MessageFlags.Ephemeral });

  const isOwner = info.userId === i.user.id;
  const isAdmin = i.member.permissions.has(PermissionFlagsBits.Administrator);
  if (!isOwner && !isAdmin) {
    return i.reply({ content: 'Only the owner or an admin can close this.', flags: MessageFlags.Ephemeral });
  }

  await i.reply({ content: `Closing \`${info.uid}\`…` });

  const record = data.tickets[info.uid] ?? {};
  record.closedAt = Date.now();
  record.closedBy = i.user.id;
  data.tickets[info.uid] = record;
  delete data.open[i.channelId];
  saveData();

  await log(
    base('Ticket Closed', COLORS.log).addFields(
      { name: 'Ticket', value: `\`${info.uid}\``, inline: true },
      { name: 'Type', value: LABELS[info.type] ?? info.type, inline: true },
      { name: 'Opened by', value: `<@${info.userId}>`, inline: true },
      { name: 'Closed by', value: `${i.user} \`${i.user.id}\`` }
    )
  );

  setTimeout(() => i.channel.delete().catch(() => {}), 3000);
}

client.login(token);
