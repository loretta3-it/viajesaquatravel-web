import fs from 'node:fs/promises';
import path from 'node:path';
import { siteConfig } from '../src/config/siteConfig.js';

const OUT_DIR = path.resolve('_whatsapp_catalog_images');
const NOW = Date.now();

const slugify = (str = '') =>
  str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

// Optimiza URLs de Unsplash a 1080x1080 JPG (formato ideal para WhatsApp Business)
function toWhatsAppUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.hostname.includes('unsplash.com')) {
      u.searchParams.set('w', '1080');
      u.searchParams.set('h', '1080');
      u.searchParams.set('fit', 'crop');
      u.searchParams.set('fm', 'jpg');
      u.searchParams.set('q', '85');
      return u.toString();
    }
    return rawUrl;
  } catch {
    return rawUrl;
  }
}

const FOLDER_MAP = {
  volume: '02_Caribe',
  local: '03_Colombia',
  southAmerica: '04_Suramerica',
  margin: '05_BucketList',
};

const items = [];

// 1. Ofertas vigentes
for (const o of siteConfig.seed.offers || []) {
  const validUntil = o.validUntil ? new Date(o.validUntil).getTime() : Infinity;
  if (o.status === 'published' && o.isActive !== false && validUntil >= NOW && o.media?.[0]?.url) {
    items.push({ folder: '01_Ofertas_Vigentes', id: o.id, title: o.title, url: o.media[0].url });
  }
}

// 2. Destinos publicados
for (const d of siteConfig.seed.destinations || []) {
  if (d.status === 'published' && d.isActive !== false && d.media?.[0]?.url) {
    const folder = FOLDER_MAP[d.businessLine] || 'Otros';
    items.push({ folder, id: d.id, title: d.title, url: d.media[0].url });
  }
}

// 3. Aqua Woman publicados
for (const aw of siteConfig.seed.aquawoman_retreats || []) {
  if (aw.status === 'published' && aw.isActive !== false && aw.media?.[0]?.url) {
    items.push({ folder: '06_AquaWoman', id: aw.id, title: aw.title, url: aw.media[0].url });
  }
}

console.log(`Descargando ${items.length} imágenes en formato WhatsApp (1080x1080 JPG)...\n`);

let ok = 0;
for (const item of items) {
  const dir = path.join(OUT_DIR, item.folder);
  await fs.mkdir(dir, { recursive: true });
  const filePath = path.join(dir, `${item.id}_${slugify(item.title)}.jpg`);

  try {
    const res = await fetch(toWhatsAppUrl(item.url));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buffer = Buffer.from(await res.arrayBuffer());
    await fs.writeFile(filePath, buffer);
    console.log(`OK  [${item.folder}] ${path.basename(filePath)}`);
    ok++;
  } catch (err) {
    console.error(`ERR [${item.id}] ${err.message}`);
  }
}

console.log(`\nListo: ${ok}/${items.length} imágenes guardadas en ${OUT_DIR}`);