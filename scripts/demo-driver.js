/**
 * Adds fresh test trips for the driver app, dated from today — without erasing anything else.
 *   npm run demo:driver        (stop the dashboard first, then start it again)
 *
 * Re-running replaces the previous test trips (they are marked demo: true, refs TB-3xxxx).
 * Every driver gets trips; the examples below are for Khalid Al Balushi (+968 9223 4731, PIN 4731).
 *   • New requests  — 4 jobs waiting for a chauffeur in the next hours (Offers on Home)
 *   • Upcoming      — assigned jobs for the next days (Schedule)
 *   • Completed     — trips today, this week and this month (Earnings)
 */
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', 'data', 'db.json');
if (!fs.existsSync(FILE)) { console.error('data/db.json not found — start the dashboard once first (npm start).'); process.exit(1); }
const db = JSON.parse(fs.readFileSync(FILE, 'utf8'));

// A time N days from today in Muscat (UTC+4), as ISO; hh:mm local
function at(dayOffset, hhmm) {
  const now = new Date(Date.now() + 4 * 3600e3);
  const d = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + dayOffset);
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(d + (h * 60 + m - 240) * 60e3).toISOString();
}
// N hours from now, rounded to 5 minutes
const inHours = h => new Date(Math.ceil((Date.now() + h * 3600e3) / 300e3) * 300e3).toISOString();

const P = {
  airport: { name: 'Muscat International Airport, Arrivals', geo: { lat: 23.5933, lng: 58.2844 } },
  chedi: { name: 'The Chedi Muscat', geo: { lat: 23.6008, lng: 58.4133 } },
  bustan: { name: 'Al Bustan Palace, a Ritz-Carlton Hotel', geo: { lat: 23.5658, lng: 58.6125 } },
  kempinski: { name: 'Kempinski Hotel Muscat, Al Mouj', geo: { lat: 23.6286, lng: 58.2656 } },
  hyatt: { name: 'Grand Hyatt Muscat', geo: { lat: 23.6011, lng: 58.4325 } },
  opera: { name: 'Royal Opera House Muscat', geo: { lat: 23.6141, lng: 58.4684 } },
  mall: { name: 'Mall of Oman', geo: { lat: 23.5800, lng: 58.3000 } },
  shangrila: { name: 'Shangri-La Al Husn, Muscat', geo: { lat: 23.5150, lng: 58.6470 } },
  nizwa: { name: 'Nizwa Fort, Nizwa', geo: { lat: 22.9333, lng: 57.5300 } },
  khuwair: { name: 'Al Khuwair, Muscat', geo: { lat: 23.6050, lng: 58.4300 } },
  qurum: { name: 'Qurum Beach, Muscat', geo: { lat: 23.6170, lng: 58.4900 } },
  duqm: { name: 'Muscat Hills, Muscat', geo: { lat: 23.5700, lng: 58.3300 } }
};
const CLASS_CAR = { business: 'E-Class', first: 'S-Class', van: 'V-Class' };
const PRICE = { business: 18.5, first: 32, van: 26 };
const customers = db.customers.map(c => c.id);
let ri = 0;
const RATINGS = [
  [5, 'Very professional, the car was spotless.'], [5, ''], [5, 'On time at arrivals with the name sign. Thank you!'], null,
  [4, 'Good drive, a bit cold inside.'], [5, ''], [5, 'Excellent service as always.'], [5, ''], null, [3, 'Took a longer route.'], [5, 'Helped with all our luggage.']
];
const dayIso = n => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10);
let n = 30000, ci = 0;

function trip({ when, from, to, cls = 'first', label = 'airport', service = 'transfer', flight = '', hours = null, driverId = null, status, amount, notes = '' }) {
  return {
    ref: `TB-${++n}`, demo: true, service, label, customerId: customers[ci++ % customers.length],
    pickupAt: when, source: 'app', createdAt: new Date().toISOString(),
    pickup: from.name, pickupGeo: from.geo, dropoff: to ? to.name : '', dropoffGeo: to ? to.geo : null,
    flight, hours, driverId, vehicle: CLASS_CAR[cls], classId: cls, status,
    amount: amount ?? (hours ? hours * (cls === 'first' ? 35 : cls === 'van' ? 30 : 22) : PRICE[cls]),
    method: 'card', payStatus: 'paid', notes,
    ...(status === 'completed' && driverId ? { tripStep: 'completed' } : {})
  };
}

// remove earlier test trips
db.bookings = db.bookings.filter(b => !b.demo);
const add = [];

// 1) New requests — no driver yet, the next hours (show as offers to online drivers)
add.push(
  trip({ when: inHours(1), from: P.airport, to: P.chedi, cls: 'first', flight: 'WY 104', status: 'awaiting', notes: 'Guest: Mr. James Whitfield · 2 bags' }),
  trip({ when: inHours(2.5), from: P.kempinski, to: P.opera, cls: 'first', label: 'city', status: 'awaiting', amount: 24 }),
  trip({ when: inHours(4), from: P.hyatt, cls: 'van', label: 'hourly', service: 'hourly', hours: 3, status: 'awaiting', notes: 'Family of 5, child seat please' }),
  trip({ when: inHours(6), from: P.airport, to: P.bustan, cls: 'business', flight: 'EK 866', status: 'awaiting' })
);

// 2) Each driver: upcoming jobs + completed history
for (const d of db.drivers) {
  const car = db.cars.find(c => c.id === d.carId);
  const cls = ['business', 'first', 'van'].includes(car?.use) ? car.use : 'first';
  add.push(
    trip({ when: at(1, '08:30'), from: P.airport, to: P.shangrila, cls, flight: 'QR 1132', driverId: d.id, status: 'assigned', notes: 'Guest: Ms. Laila Haddad' }),
    trip({ when: at(1, '19:00'), from: P.chedi, to: P.opera, cls, label: 'city', driverId: d.id, status: 'assigned', amount: 22 }),
    trip({ when: at(3, '07:00'), from: P.khuwair, to: P.nizwa, cls, label: 'intercity', driverId: d.id, status: 'assigned', amount: 75 }),
    trip({ when: at(5, '15:30'), from: P.bustan, to: P.airport, cls, flight: 'WY 671', driverId: d.id, status: 'assigned' })
  );
  const done = [
    [0, '07:15', P.airport, P.kempinski], [0, '10:40', P.mall, P.qurum],
    [-1, '09:00', P.hyatt, P.airport], [-1, '18:20', P.airport, P.chedi],
    [-2, '12:00', P.opera, P.bustan], [-3, '08:10', P.airport, P.hyatt],
    [-4, '20:30', P.chedi, P.airport], [-5, '06:45', P.duqm, P.airport],
    [-9, '11:00', P.airport, P.shangrila], [-12, '17:30', P.khuwair, P.nizwa, 75],
    [-15, '09:20', P.airport, P.chedi]
  ];
  for (const [day, t, from, to, amount] of done) {
    if (day === 0 && new Date(at(0, t)) > new Date()) continue; // today's trips only if already past
    const x = trip({ when: at(day, t), from, to, cls, label: amount ? 'intercity' : 'airport', driverId: d.id, status: 'completed', amount });
    const r = RATINGS[(ri++) % RATINGS.length];
    if (r) x.rating = { stars: r[0], comment: r[1] || '', at: x.pickupAt };
    const pu = new Date(x.pickupAt);
    x.tripTimes = { accepted: new Date(pu - 50 * 60e3).toISOString(), on_way: new Date(pu - 35 * 60e3).toISOString(), arrived: new Date(pu - 8 * 60e3).toISOString(),
      on_board: new Date(+pu + 6 * 60e3).toISOString(), completed: new Date(+pu + 38 * 60e3).toISOString() };
    add.push(x);
  }
}

db.bookings.push(...add);
// Documents (no photos yet — drivers can upload them from the app). Khalid's permit expires soon.
for (const d of db.drivers) {
  d.documents = d.documents && Object.values(d.documents).some(x => x.file) ? d.documents : {
    licence: { expiry: dayIso(400), status: 'valid' },
    id: { expiry: dayIso(900), status: 'valid' },
    permit: { expiry: dayIso(d.id === 'd2' ? 18 : 220), status: 'valid' },
    insurance: { expiry: dayIso(150), status: 'valid' },
    registration: { expiry: dayIso(260), status: 'valid' }
  };
}
// Drivers not on a real trip go online, so they see the new requests
for (const d of db.drivers) if (d.status !== 'on_trip') d.status = 'available';
fs.writeFileSync(FILE + '.tmp', JSON.stringify(db, null, 2));
fs.renameSync(FILE + '.tmp', FILE);
console.log(`Added ${add.length} test trips (refs TB-30001…TB-${n}). Start the dashboard: npm start`);
