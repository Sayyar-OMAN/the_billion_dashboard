/**
 * Creates data/db.json with demo data from the dashboard design.
 * Runs automatically on first start. Re-run any time: npm run seed  (this ERASES current data)
 */
const fs = require('fs');
const path = require('path');
const { hashPassword } = require('../lib/auth');

const FILE = path.join(__dirname, '..', 'data', 'db.json');

// A time today (or N days from today) in Muscat (UTC+4), as ISO string
function at(dayOffset, hhmm) {
  const now = new Date(Date.now() + 4 * 3600e3);
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + dayOffset));
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(d.getTime() + (h * 60 + m - 240) * 60e3).toISOString();
}
// Deterministic pseudo-random numbers so the demo looks the same every time
let s = 7;
const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
const pick = a => a[Math.floor(rnd() * a.length)];

function build() {
  const pricing = {
    transfer: [
      { id: 'business', name: { en: 'Business', ar: 'بيزنس' }, cars: 'E-Class', airport: 18.5, hourly: 22, perKm: 0.45, freeWait: 60 },
      { id: 'first', name: { en: 'First', ar: 'فيرست' }, cars: 'S-Class', airport: 32, hourly: 35, perKm: 0.7, freeWait: 60 },
      { id: 'van', name: { en: 'Van / SUV', ar: 'فان / SUV' }, cars: 'V-Class', airport: 26, hourly: 30, perKm: 0.6, freeWait: 60 }
    ],
    rental: [
      { id: 's580', name: 'Mercedes-Benz S 580', perDay: 85, week: 75, deposit: 500 },
      { id: 'rr-autobiography', name: 'Range Rover Autobiography', perDay: 95, week: 85, deposit: 500 },
      { id: 'maybach-gls', name: 'Mercedes-Maybach GLS', perDay: 140, week: 125, deposit: 1000 },
      { id: 'bentley-gt', name: 'Bentley Continental GT', perDay: 160, week: 145, deposit: 1000 }
    ],
    airport: [
      { id: 'home-checkin', name: { en: 'Home check-in', ar: 'إنهاء الإجراءات من المنزل' }, price: 25, live: true },
      { id: 'fast-track', name: { en: 'Fast track', ar: 'المسار السريع' }, price: 15, live: true },
      { id: 'lounges', name: { en: 'Lounges', ar: 'القاعات' }, price: 25, live: true },
      { id: 'assistance', name: { en: 'Airport assistance', ar: 'المساعدة في المطار' }, price: 20, live: true },
      { id: 'land-leave', name: { en: 'Land & Leave', ar: 'Land & Leave' }, price: 60, live: false }
    ]
  };

  const drivers = [
    ['d1', 'Salim Al Rawahi', 'on_trip', 'c1', 4.9, 17, 'valid', '', 3],
    ['d2', 'Khalid Al Balushi', 'available', 'c2', 4.9, 15, 'valid', '', 4],
    ['d3', 'Nasser Al Hinai', 'available', 'c3', 4.8, 14, 'expiring', 'permit:21', 7],
    ['d4', 'Yousuf Al Amri', 'available', 'c4', 4.7, 19, 'valid', '', 9],
    ['d5', 'Ahmed Al Maskari', 'on_trip', 'c5', 4.8, 12, 'valid', '', 12],
    ['d6', 'Hamed Al Siyabi', 'off', 'c6', 4.6, 9, 'valid', '', 15],
    ['d7', 'Majid Al Kharusi', 'available', 'c7', 4.9, 16, 'valid', '', 6]
  ].map(([id, name, status, carId, rating, tripsWeek, docs, docNote, km], i) => ({
    id, name, status, carId, rating, tripsWeek, docs, docNote, distanceKm: km,
    phone: `+968 9${(1000000 + i * 1234567).toString().slice(0, 3)} ${(4000 + i * 731).toString().slice(0, 4)}`
  }));

  const cars = [
    ['c1', 'Mercedes-Benz S 580', 'first', '12345 A', 18240, 'in_use', 2025],
    ['c2', 'Mercedes-Benz S 500', 'first', '67890 B', 22110, 'available', 2024],
    ['c3', 'Mercedes-Benz S 500', 'first', '33021 A', 15480, 'available', 2025],
    ['c4', 'Mercedes-Benz E 300', 'business', '11873 C', 31900, 'available', 2024],
    ['c5', 'Mercedes-Benz V 300', 'van', '52240 A', 27650, 'in_use', 2024],
    ['c6', 'Mercedes-Benz V 300', 'van', '67891 B', 40210, 'maintenance', 2023],
    ['c7', 'Mercedes-Benz E 300', 'business', '51177 C', 12900, 'available', 2025],
    ['c8', 'Range Rover Autobiography', 'rental', '22410 B', 9870, 'available', 2025],
    ['c9', 'Mercedes-Maybach GLS', 'rental', '40012 A', 6310, 'in_use', 2024],
    ['c10', 'Bentley Continental GT', 'rental', '70707 A', 4120, 'available', 2024],
    ['c11', 'Mercedes-Benz S 580', 'rental', '90311 A', 7350, 'available', 2025],
    ['c12', 'Mercedes-Benz E 300', 'business', '28844 C', 19430, 'in_use', 2024]
  ].map(([id, model, use, plate, km, status, year]) => ({
    id, model, use, plate, km, status, year,
    serviceDueKm: Math.ceil((km + 1) / 10000) * 10000,
    serviceNote: status === 'maintenance' ? 'service_today' : ''
  }));

  const customers = [
    ['u1', 'A. Al Harthy', '+968 9123 4567', 'private', 'ar', 13, 780.4],
    ['u2', 'M. Al Said', '+968 9234 5678', 'private', 'ar', 5, 1255],
    ['u3', 'Oman Air', '+968 2453 1111', 'corporate', 'en', 95, 11160],
    ['u4', 'L. Hassan', '+968 9345 6789', 'private', 'en', 2, 90],
    ['u5', 'R. Al Busaidi', '+968 9456 7890', 'private', 'ar', 8, 580],
    ['u6', 'S. Chen', '+968 9567 8901', 'guest', 'en', 0, 0],
    ['u7', 'H. Al Kindi', '+968 9678 9012', 'private', 'ar', 4, 296],
    ['u8', 'F. Al Lawati', '+968 9789 0123', 'private', 'ar', 2, 50],
    ['u9', 'J. Whitfield', '+44 7700 900123', 'guest', 'en', 0, 0],
    ['u10', 'E. Rossi', '+39 333 123 4567', 'guest', 'en', 0, 0],
    ['u11', 'O. Al Farsi', '+968 9890 1234', 'private', 'ar', 3, 110.5]
  ].map(([id, name, mobile, type, lang, pastBookings, pastSpent]) => ({ id, name, mobile, type, lang, pastBookings, pastSpent, createdAt: at(-40, '10:00') }));

  const B = (ref, service, label, customerId, pickupAt, extra) => ({
    ref, service, label, customerId, pickupAt, source: 'app', createdAt: at(-1, '20:00'),
    pickup: '', dropoff: '', flight: '', driverId: null, vehicle: '', classId: '', status: 'awaiting', amount: 0, method: 'card', payStatus: 'pending', ...extra
  });
  const bookings = [
    B('TB-20481', 'transfer', 'airport', 'u1', at(0, '14:30'), { classId: 'first', vehicle: 'S-Class', driverId: 'd1', status: 'on_way', amount: 32, pickup: 'Muscat International Airport, Arrivals', dropoff: 'The Chedi Muscat', flight: 'WY 102', method: 'apple_pay', payStatus: 'paid' }),
    B('TB-20482', 'rental', 'rental', 'u2', at(0, '15:00'), { vehicle: 'Range Rover', carId: 'rr-autobiography', days: 3, status: 'confirmed', amount: 285, pickup: 'Al Mouj, Muscat', method: 'visa', card: '4821', payStatus: 'paid' }),
    B('TB-20483', 'airport', 'fast_lounge', 'u4', at(0, '16:10'), { status: 'awaiting', amount: 45, pickup: 'Muscat International Airport', dropoff: 'Al Bustan Palace', flight: 'OV 331', classId: 'first', method: 'card', payStatus: 'paid' }),
    B('TB-20484', 'airport', 'land_leave', 'u5', at(0, '17:45'), { classId: 'van', vehicle: 'V-Class', driverId: 'd5', status: 'assigned', amount: 60, pickup: 'Muscat International Airport, Gate', dropoff: 'Shangri-La Barr Al Jissah', flight: 'QR 1132', method: 'mastercard', card: '3302', payStatus: 'paid' }),
    B('TB-20485', 'hourly', 'hourly', 'u3', at(0, '09:00'), { classId: 'van', vehicle: 'V-Class', driverId: 'd3', status: 'completed', amount: 120, hours: 4, pickup: 'Oman Air HQ', method: 'invoice', payStatus: 'invoice' }),
    B('TB-20486', 'transfer', 'airport', 'u6', at(0, '18:20'), { classId: 'first', vehicle: 'S-Class', status: 'awaiting', amount: 32, pickup: 'Muscat International Airport', dropoff: 'Kempinski Hotel Muscat', flight: 'EK 862', method: 'apple_pay', payStatus: 'paid' }),
    B('TB-20487', 'city', 'city', 'u7', at(0, '19:00'), { classId: 'business', vehicle: 'E-Class', driverId: 'd4', status: 'assigned', amount: 74, pickup: 'Muscat', dropoff: 'Nizwa', method: 'visa', card: '7710', payStatus: 'paid' }),
    B('TB-20488', 'airport', 'home_checkin', 'u8', at(1, '06:00'), { status: 'confirmed', amount: 25, pickup: 'Al Khuwair, Muscat', method: 'card', payStatus: 'paid' }),
    B('TB-20489', 'rental', 'rental', 'u9', at(1, '10:00'), { vehicle: 'Bentley GT', carId: 'bentley-gt', days: 3, status: 'confirmed', amount: 480, pickup: 'W Muscat', method: 'visa', card: '0042', payStatus: 'pending' }),
    B('TB-20490', 'hourly', 'hourly', 'u3', at(0, '17:00'), { classId: 'van', vehicle: 'V-Class', status: 'awaiting', amount: 120, hours: 4, pickup: 'Grand Hyatt Muscat', dropoff: '', method: 'invoice', payStatus: 'invoice' }),
    B('TB-20479', 'transfer', 'airport', 'u10', at(0, '08:15'), { classId: 'first', vehicle: 'S-Class', driverId: 'd1', status: 'completed', amount: 32, pickup: 'Muscat International Airport', dropoff: 'Al Bustan Palace', flight: 'AZ 6511', method: 'apple_pay', payStatus: 'paid' }),
    B('TB-20476', 'transfer', 'airport', 'u11', at(0, '07:40'), { classId: 'business', vehicle: 'E-Class', status: 'cancelled', amount: 0, refund: 18.5, pickup: 'Muscat International Airport', dropoff: 'Mutrah', method: 'visa', card: '1190', payStatus: 'refunded' })
  ];

  // History for the last 13 days (charts and payments)
  let n = 20300;
  const services = [['transfer', 'airport', 32], ['transfer', 'airport', 18.5], ['transfer', 'airport', 26], ['hourly', 'hourly', 120], ['city', 'city', 74], ['airport', 'fast_lounge', 45], ['airport', 'land_leave', 60], ['rental', 'rental', 255]];
  for (let day = -13; day <= -1; day++) {
    const count = 7 + Math.floor(rnd() * 8);
    for (let i = 0; i < count; i++) {
      const [service, label, amount] = pick(services);
      const cust = pick(customers);
      const drv = service === 'rental' || service === 'airport' ? null : pick(drivers).id;
      const hh = String(6 + Math.floor(rnd() * 16)).padStart(2, '0'), mm = pick(['00', '15', '30', '45']);
      bookings.push(B(`TB-${n++}`, service, label, cust.id, at(day, `${hh}:${mm}`), {
        status: rnd() < 0.06 ? 'cancelled' : 'completed', amount, driverId: drv,
        vehicle: service === 'rental' ? 'S 580' : pick(['S-Class', 'E-Class', 'V-Class']),
        method: pick(['apple_pay', 'visa', 'mastercard', 'card', 'cash']), payStatus: 'paid', createdAt: at(day - 1, '12:00')
      }));
    }
  }
  bookings.filter(b => b.status === 'cancelled' && b.ref !== 'TB-20476').forEach(b => { b.refund = b.amount; b.amount = 0; b.payStatus = 'refunded'; });

  return {
    meta: { createdAt: new Date().toISOString(), nextRef: 20491, lastDriverPayout: at(-7, '12:00') },
    users: [{
      id: 'admin', name: 'Admin', email: (process.env.ADMIN_EMAIL || 'admin@thebillion.om').toLowerCase(),
      password: hashPassword(process.env.ADMIN_PASSWORD || 'TheBillion#2026'), role: 'owner'
    }],
    pricing, drivers, cars, customers, bookings, payouts: [], activity: []
  };
}

function seed() {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(build(), null, 2));
  console.log('[seed] Demo data written to data/db.json');
  if (!process.env.ADMIN_PASSWORD) console.log('[seed] Login: admin@thebillion.om / TheBillion#2026  — set ADMIN_EMAIL and ADMIN_PASSWORD in .env before going live.');
}

if (require.main === module) {
  if (fs.existsSync(FILE) && !process.argv.includes('--force')) { console.log('data/db.json already exists. Use --force to replace it.'); process.exit(0); }
  seed();
}
module.exports = { seed, at };
