import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

// Load .env if present
const envPath = path.join(ROOT_DIR, '.env');
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) {
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim();
      if (!(key in process.env)) process.env[key] = val;
    }
  }
}

const PORT = Number(process.env.PORT || 3001);
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'matanet2026';
const DATA_FILE = path.join(__dirname, 'data', 'bouquets.json');
const SETTINGS_FILE = path.join(__dirname, 'data', 'settings.json');
const UPLOADS_DIR = path.join(__dirname, 'uploads');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });

const DEFAULT_SETTINGS = {
  brandName: 'MATANET',
  brandSub: 'flower',
  geoLine: 'Москва, Мытищи и МО — доставка 24 часа',
  hoursTitle: 'Работаем 24 часа',
  hoursDesc: 'Круглосуточная сборка и доставка по Москве, Мытищам и МО.',
  guaranteeTitle: 'Гарантия свежести 48 часов',
  guaranteeDesc: 'Отбираем каждый цветок вручную и шлём фото перед доставкой.',
  studios: [
    'ул. Разведчика Абеля, 3А',
    'ул. 2-я Институтская, 24',
    'ул. Очаковское шоссе, 5к4',
  ],
  telegramChannelUrl: 'https://t.me/matanetflower',
  telegramChannelHandle: '@matanetflower',
  managerPrimaryHandle: 'matanetflower_moscow2',
  managerPrimaryLabel: 'Москва и МО',
  managerSecondaryHandle: 'matanetflower_delivery',
  managerSecondaryLabel: 'Мытищи',
};

const activeSessions = new Set();
const COOKIE_NAME = 'mf_owner_session';

function parseCookies(header) {
  const result = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    result[k] = decodeURIComponent(v);
  }
  return result;
}

function isOwnerRequest(req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[COOKIE_NAME];
  return Boolean(token && activeSessions.has(token));
}

function requireOwner(req, res, next) {
  if (!isOwnerRequest(req)) {
    return res.status(401).json({ error: 'Требуется вход владельца' });
  }
  next();
}

function readBouquets() {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeBouquets(items) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(items, null, 2), 'utf8');
}

function readSettings() {
  try {
    const raw = fs.readFileSync(SETTINGS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function writeSettings(settings) {
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2), 'utf8');
}

function safeUnlinkUpload(imageUrl) {
  if (typeof imageUrl === 'string' && imageUrl.startsWith('/uploads/')) {
    const safeName = path.basename(imageUrl);
    const full = path.join(UPLOADS_DIR, safeName);
    if (fs.existsSync(full)) {
      fs.unlinkSync(full);
    }
  }
}

const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = MIME_TO_EXT[file.mimetype] || '.jpg';
    const rand = crypto.randomBytes(6).toString('hex');
    cb(null, `bouquet-${Date.now()}-${rand}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype in MIME_TO_EXT) {
      cb(null, true);
    } else {
      cb(new Error('Разрешены только изображения JPG, PNG или WebP'));
    }
  },
});

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '7d' }));

app.get('/api/bouquets', (_req, res) => {
  const all = readBouquets();
  res.json({
    hero: all.filter((b) => b.section === 'hero'),
    catalog: all.filter((b) => b.section !== 'hero'),
    all,
  });
});

app.get('/api/settings', (_req, res) => {
  res.json(readSettings());
});

app.put('/api/settings', requireOwner, (req, res) => {
  const current = readSettings();
  const body = req.body || {};

  const str = (val, fallback) =>
    typeof val === 'string' && val.trim() ? val.trim().slice(0, 180) : fallback;

  let tgUrl = str(body.telegramChannelUrl, current.telegramChannelUrl);
  if (!/^https?:\/\//i.test(tgUrl)) {
    tgUrl = `https://t.me/${tgUrl.replace(/^@/, '')}`;
  }
  const tgHandle =
    typeof body.telegramChannelHandle === 'string' && body.telegramChannelHandle.trim()
      ? body.telegramChannelHandle.trim()
      : `@${tgUrl.replace(/^https?:\/\/t\.me\//i, '').replace(/\/.*$/, '')}`;

  const studios = Array.isArray(body.studios)
    ? body.studios
        .map((s) => String(s).trim())
        .filter(Boolean)
        .slice(0, 5)
    : current.studios;

  const updated = {
    brandName: str(body.brandName, current.brandName),
    brandSub: typeof body.brandSub === 'string' ? body.brandSub.trim().slice(0, 40) : current.brandSub,
    geoLine: str(body.geoLine, current.geoLine),
    hoursTitle: str(body.hoursTitle, current.hoursTitle),
    hoursDesc: str(body.hoursDesc, current.hoursDesc),
    guaranteeTitle: str(body.guaranteeTitle, current.guaranteeTitle),
    guaranteeDesc: str(body.guaranteeDesc, current.guaranteeDesc),
    studios: studios.length > 0 ? studios : current.studios,
    telegramChannelUrl: tgUrl,
    telegramChannelHandle: tgHandle,
    managerPrimaryHandle: str(body.managerPrimaryHandle, current.managerPrimaryHandle).replace(/^@/, ''),
    managerPrimaryLabel: str(body.managerPrimaryLabel, current.managerPrimaryLabel),
    managerSecondaryHandle: str(body.managerSecondaryHandle, current.managerSecondaryHandle).replace(/^@/, ''),
    managerSecondaryLabel: str(body.managerSecondaryLabel, current.managerSecondaryLabel),
  };

  writeSettings(updated);
  res.json(updated);
});

app.get('/api/auth/me', (req, res) => {
  res.json({ isOwner: isOwnerRequest(req) });
});

app.post('/api/auth/login', (req, res) => {
  const password = String(req.body?.password ?? '');
  const a = Buffer.from(password, 'utf8');
  const b = Buffer.from(ADMIN_PASSWORD, 'utf8');
  const valid = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!valid) {
    return res.status(401).json({ error: 'Неверный пароль владельца' });
  }
  const token = crypto.randomBytes(32).toString('hex');
  activeSessions.add(token);
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${60 * 60 * 24 * 7}`
  );
  res.json({ ok: true, isOwner: true });
});

app.post('/api/auth/logout', (req, res) => {
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[COOKIE_NAME]) {
    activeSessions.delete(cookies[COOKIE_NAME]);
  }
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
  res.json({ ok: true, isOwner: false });
});

app.post('/api/bouquets', requireOwner, upload.single('image'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Загрузите фотографию букета' });
  }
  const priceNum = Number(String(req.body?.price ?? '').replace(/[^\d]/g, ''));
  if (!Number.isFinite(priceNum) || priceNum <= 0) {
    fs.unlinkSync(req.file.path);
    return res.status(400).json({ error: 'Укажите корректную цену в рублях' });
  }

  const section = req.body?.section === 'hero' ? 'hero' : 'catalog';
  const rawTitle = String(req.body?.title ?? '').trim();
  const title = rawTitle || 'Авторский букет';
  const subtitle = String(req.body?.subtitle ?? '').trim() || 'Свежая сборка от флористов студии';
  const composition = String(req.body?.composition ?? '').trim() || 'Авторский состав от флористов студии';
  const size = String(req.body?.size ?? '').trim() || (section === 'hero' ? 'Флагманский объём' : 'Авторский букет');
  const rawColor = String(req.body?.accentColor ?? '').trim();
  const accentColor = /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor : '#d78ea8';

  const newItem = {
    id: `bouquet-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    title,
    subtitle,
    price: Math.round(priceNum),
    section,
    image: `/uploads/${req.file.filename}`,
    accentColor,
    composition,
    size,
  };

  const items = readBouquets();
  items.push(newItem);
  writeBouquets(items);
  res.status(201).json(newItem);
});

// Full update with optional photo replacement (multipart/form-data)
app.put('/api/bouquets/:id', requireOwner, upload.single('image'), (req, res) => {
  const items = readBouquets();
  const idx = items.findIndex((b) => b.id === req.params.id);
  if (idx === -1) {
    if (req.file) fs.unlinkSync(req.file.path);
    return res.status(404).json({ error: 'Букет не найден' });
  }

  const current = items[idx];
  const priceRaw = req.body?.price;
  if (priceRaw !== undefined && String(priceRaw).trim() !== '') {
    const priceNum = Number(String(priceRaw).replace(/[^\d]/g, ''));
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      if (req.file) fs.unlinkSync(req.file.path);
      return res.status(400).json({ error: 'Укажите корректную цену в рублях' });
    }
    current.price = Math.round(priceNum);
  }

  if (typeof req.body?.title === 'string' && req.body.title.trim()) {
    current.title = req.body.title.trim();
  }
  if (typeof req.body?.subtitle === 'string') {
    current.subtitle = req.body.subtitle.trim();
  }
  if (typeof req.body?.composition === 'string') {
    current.composition = req.body.composition.trim();
  }
  if (typeof req.body?.size === 'string' && req.body.size.trim()) {
    current.size = req.body.size.trim();
  }
  if (req.body?.section === 'hero' || req.body?.section === 'catalog') {
    current.section = req.body.section;
  }
  if (typeof req.body?.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(req.body.accentColor)) {
    current.accentColor = req.body.accentColor;
  }

  if (req.file) {
    const oldImage = current.image;
    current.image = `/uploads/${req.file.filename}`;
    safeUnlinkUpload(oldImage);
  }

  writeBouquets(items);
  res.json(current);
});

app.delete('/api/bouquets/:id', requireOwner, (req, res) => {
  const items = readBouquets();
  const idx = items.findIndex((b) => b.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Букет не найден' });

  const [removed] = items.splice(idx, 1);
  writeBouquets(items);
  safeUnlinkUpload(removed.image);
  res.json({ ok: true, id: removed.id });
});

app.use((err, _req, res, _next) => {
  res.status(400).json({ error: err?.message || 'Ошибка обработки запроса' });
});

// Serve built frontend in production
const DIST_DIR = path.join(ROOT_DIR, 'dist');
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`MATANET FLOWER API running on http://localhost:${PORT}`);
});
