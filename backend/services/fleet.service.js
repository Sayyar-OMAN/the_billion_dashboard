/** Fleet: car list with KPIs, add / edit a car (photo stored on the file server, or a stock photo). */
const db = require('../lib/db');
const rows = require('../lib/rows');
const trips = require('../lib/trips');
const files = require('./files.service');
const { newId } = require('../lib/util');
const { txt, int } = require('./input');
const { loadPeople, publicDriver } = require('./common.service');

const USES = ['first', 'business', 'van', 'rental'];
const CAR_STATUS = ['available', 'in_use', 'maintenance'];
const plateKey = p => String(p || '').replace(/\s/g, '').toUpperCase();
const getCar = async id => rows.car(await db.one('SELECT * FROM cars WHERE id = ?', [id]));
async function plateTaken(plate, exceptId = '') {
  const all = await db.q('SELECT id, plate FROM cars WHERE id <> ?', [exceptId]);
  return all.some(c => plateKey(c.plate) === plateKey(plate));
}

/** photo shipped with the frontend for a car without its own photo */
function stockPhoto(model = '', use = '') {
  const m = model.toLowerCase();
  if (m.includes('bentley')) return '/img/cars/bentley.webp';
  if (m.includes('range rover')) return '/img/cars/range-rover.webp';
  if (m.includes('maybach')) return '/img/cars/maybach.webp';
  if (m.includes(' v ') || m.includes('v-class') || m.includes('v 300') || use === 'van') return '/img/cars/vclass.webp';
  if (m.includes(' e ') || m.includes('e-class') || m.includes('e 300') || use === 'business') return '/img/cars/eclass.webp';
  return '/img/cars/sclass.webp';
}

async function fleet() {
  const P = await loadPeople();
  const cars = P.cars.map(c => ({ ...c, driver: publicDriver(P.drivers.find(d => d.carId === c.id && d.status === 'on_trip')) || null }));
  const count = s => cars.filter(c => c.status === s).length;
  return { cars, kpi: { total: cars.length, available: count('available'), in_use: count('in_use'), maintenance: count('maintenance') } };
}

async function addCar(b) {
  const model = txt(b.model, 60), plate = txt(b.plate, 12).toUpperCase();
  if (!model || !plate) throw new Error('Model and plate are required');
  if (await plateTaken(plate)) throw new Error('A car with this plate already exists');
  const km = int(b.km) ?? 0;
  const use = USES.includes(b.use) ? b.use : 'rental';
  const id = newId('c');
  const photo = b.photo ? (await files.upload('cars', b.photo, id)).url : stockPhoto(model, use);
  await db.tx(async c => {
    await c.run(`INSERT INTO cars (id, model, car_use, plate, km, year, color, seats, status, service_due_km, service_note, photo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'available', ?, '', ?)`, [
      id, model, use, plate, km, int(b.year, 1990) || new Date().getFullYear(), txt(b.color, 20), int(b.seats, 1) || (use === 'van' ? 6 : 3),
      Math.ceil((km + 1) / 10000) * 10000, photo
    ]);
    await trips.log(c, 'car', `${model} (${plate}) added`);
  });
  return { car: await getCar(id) };
}

async function editCar(id, b) {
  const car = await getCar(id);
  if (!car) throw new Error('Car not found');
  const set = {};
  if (b.status !== undefined) {
    if (!CAR_STATUS.includes(b.status)) throw new Error('Unknown status');
    set.status = b.status;
    if (b.status !== 'maintenance' && car.serviceNote === 'service_today') { set.service_note = ''; set.service_due_km = Math.ceil((car.km + 1) / 10000) * 10000 + 10000; }
  }
  if (b.model !== undefined) { const m = txt(b.model, 60); if (!m) throw new Error('Model is required'); set.model = m; }
  if (b.plate !== undefined) {
    const p = txt(b.plate, 12).toUpperCase(); if (!p) throw new Error('Plate is required');
    if (await plateTaken(p, id)) throw new Error('A car with this plate already exists');
    set.plate = p;
  }
  if (b.use !== undefined && USES.includes(b.use)) set.car_use = b.use;
  if (b.year !== undefined && int(b.year, 1990)) set.year = int(b.year, 1990);
  if (b.km !== undefined && int(b.km) !== null) set.km = int(b.km);
  if (b.serviceDueKm !== undefined && int(b.serviceDueKm) !== null) set.service_due_km = int(b.serviceDueKm);
  if (b.color !== undefined) set.color = txt(b.color, 20);
  if (b.seats !== undefined && int(b.seats, 1)) set.seats = int(b.seats, 1);
  if (b.photo) {
    set.photo = (await files.upload('cars', b.photo, id)).url;
    files.remove(car.photo);
  } else if (b.removePhoto) {
    files.remove(car.photo);
    set.photo = stockPhoto(set.model || car.model, set.car_use || car.use);
  }
  const keys = Object.keys(set);
  if (keys.length) await db.run(`UPDATE cars SET ${keys.map(k => `\`${k}\` = ?`).join(', ')} WHERE id = ?`, [...keys.map(k => set[k]), id]);
  return { car: await getCar(id) };
}

module.exports = { fleet, addCar, editCar };
