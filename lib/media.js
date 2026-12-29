/**
 * Car photos: uploaded from the dashboard (resized in the browser), stored in data/uploads/cars,
 * served at /media/cars/<file> (public, so the website and apps can show the same photos).
 * Cars without an upload get a stock photo by model from public/img/cars.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');

const DIR = path.join(__dirname, '..', 'data', 'uploads', 'cars');
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX = 5 * 1024 * 1024;

function stockPhoto(model = '', use = '') {
  const m = model.toLowerCase();
  if (m.includes('bentley')) return '/img/cars/bentley.webp';
  if (m.includes('range rover')) return '/img/cars/range-rover.webp';
  if (m.includes('maybach')) return '/img/cars/maybach.webp';
  if (m.includes(' v ') || m.includes('v-class') || m.includes('v 300') || use === 'van') return '/img/cars/vclass.webp';
  if (m.includes(' e ') || m.includes('e-class') || m.includes('e 300') || use === 'business') return '/img/cars/eclass.webp';
  return '/img/cars/sclass.webp';
}

/** dataUrl "data:image/jpeg;base64,..." → saved file → public URL */
function saveCarPhoto(carId, dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) throw new Error('Please choose a JPG, PNG or WebP photo');
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length || buf.length > MAX) throw new Error('The photo must be under 5 MB');
  fs.mkdirSync(DIR, { recursive: true });
  const file = `${String(carId).replace(/[^a-z0-9]/gi, '')}-${crypto.randomBytes(4).toString('hex')}.${TYPES[m[1]]}`;
  fs.writeFileSync(path.join(DIR, file), buf);
  return `/media/cars/${file}`;
}

function removeCarPhoto(url) {
  const m = /^\/media\/cars\/([a-z0-9-]+\.(?:jpg|png|webp))$/i.exec(String(url || ''));
  if (!m) return;
  fs.promises.unlink(path.join(DIR, m[1])).catch(() => {});
}

const router = express.Router();
router.get('/cars/:file', (req, res) => {
  const f = String(req.params.file);
  if (!/^[a-z0-9-]+\.(jpg|png|webp)$/i.test(f)) return res.status(404).end();
  const p = path.join(DIR, f);
  if (!fs.existsSync(p)) return res.status(404).end();
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Cross-Origin-Resource-Policy', 'cross-origin');
  res.sendFile(p);
});

module.exports = { router, saveCarPhoto, removeCarPhoto, stockPhoto };
