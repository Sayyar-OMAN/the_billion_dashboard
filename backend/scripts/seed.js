/**
 * Demo data for a *_staging database (same data as the original dashboard design + the website catalog),
 * with bookings placed around today so the Overview, Dispatch and driver app have something to show.
 * Called by scripts/db-setup.js — do not run against a real database.
 */
const db = require('../lib/db');
const { hashPassword } = require('../lib/auth');
const { key8 } = require('../lib/util');

// A time today (or N days from today) in Muscat (UTC+4) → Date (UTC)
function at(dayOffset, hhmm) {
  const now = new Date(Date.now() + 4 * 3600e3);
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + dayOffset));
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(d.getTime() + (h * 60 + m - 240) * 60e3);
}
const ymd = dayOffset => at(dayOffset, '12:00').toISOString().slice(0, 10);
// Deterministic pseudo-random numbers so the demo looks the same every time
let s = 7;
const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
const pick = a => a[Math.floor(rnd() * a.length)];
const J = v => JSON.stringify(v);

async function insertMany(c, table, cols, list) {
  if (!list.length) return;
  const sql = `INSERT INTO \`${table}\` (${cols.map(x => '`' + x + '`').join(', ')}) VALUES ?`;
  await c.query(sql, [list.map(o => cols.map(k => (o[k] === undefined ? null : o[k])))]);
}

async function seed() {
  s = 7;
  const conn = await db.get().getConnection();
  try {
    await conn.beginTransaction();

    /* ---------- admin + settings ---------- */
    await insertMany(conn, 'users', ['id', 'name', 'email', 'password', 'role'], [{
      id: 'admin', name: 'Admin', email: (process.env.ADMIN_EMAIL || 'admin@thebillion.om').toLowerCase(),
      password: hashPassword(process.env.ADMIN_PASSWORD || 'TheBillion#2026'), role: 'owner'
    }, {
      id: 'ops', name: 'Operations', email: 'ops@thebillion.om', password: hashPassword('TheBillion#2026'), role: 'staff'
    }]);
    await insertMany(conn, 'meta', ['k', 'v'], [
      { k: 'nextRef', v: '20491' }, { k: 'lastDriverPayout', v: at(-7, '12:00').toISOString() }, { k: 'seededAt', v: new Date().toISOString() }
    ]);

    /* ---------- catalog / pricing ---------- */
    await insertMany(conn, 'transfer_classes', ['id', 'name', 'model', 'cars', 'seats', 'bags', 'one_way', 'hourly', 'per_km', 'free_wait', 'img', 'sort_order'], [
      { id: 'business', name: J({ en: 'Business', ar: 'بيزنس' }), model: J({ en: 'E-Class or similar', ar: 'الفئة E أو ما يماثلها' }), cars: 'E-Class', seats: 3, bags: 2, one_way: 18.5, hourly: 22, per_km: 0.45, free_wait: 60, img: 'mercedes-detail', sort_order: 1 },
      { id: 'first', name: J({ en: 'First', ar: 'فيرست' }), model: J({ en: 'S-Class or similar', ar: 'الفئة S أو ما يماثلها' }), cars: 'S-Class', seats: 3, bags: 2, one_way: 32, hourly: 35, per_km: 0.7, free_wait: 60, img: 'sclass-dark', sort_order: 2 },
      { id: 'van', name: J({ en: 'Van / SUV', ar: 'فان / SUV' }), model: J({ en: 'V-Class or similar', ar: 'الفئة V أو ما يماثلها' }), cars: 'V-Class', seats: 6, bags: 6, one_way: 26, hourly: 30, per_km: 0.6, free_wait: 60, img: 'vclass', sort_order: 3 }
    ]);
    await insertMany(conn, 'rental_cars', ['id', 'name', 'type', 'year', 'seats', 'bags', 'per_day', 'week', 'deposit', 'img', 'sort_order'], [
      { id: 's580', name: 'Mercedes-Benz S 580', type: J({ en: 'Sedan', ar: 'سيدان' }), year: 2025, seats: 4, bags: 3, per_day: 85, week: 75, deposit: 500, img: 'sclass-street', sort_order: 1 },
      { id: 'rr-autobiography', name: 'Range Rover Autobiography', type: J({ en: 'SUV', ar: 'SUV' }), year: 2025, seats: 5, bags: 4, per_day: 95, week: 85, deposit: 500, img: 'range-rover', sort_order: 2 },
      { id: 'maybach-gls', name: 'Mercedes-Maybach GLS', type: J({ en: 'SUV', ar: 'SUV' }), year: 2024, seats: 4, bags: 4, per_day: 140, week: 125, deposit: 1000, img: 'mercedes-detail', sort_order: 3 },
      { id: 'bentley-gt', name: 'Bentley Continental GT', type: J({ en: 'Coupé', ar: 'كوبيه' }), year: 2024, seats: 2, bags: 2, per_day: 160, week: 145, deposit: 1000, img: 'bentley', sort_order: 4 }
    ]);
    await insertMany(conn, 'airport_services', ['id', 'name', 'descr', 'icon', 'img', 'price', 'live', 'sort_order'], [
      { id: 'home-checkin', icon: 'house', img: '', price: 25, live: 1, sort_order: 1, name: J({ en: 'Home check-in', ar: 'إنهاء الإجراءات من المنزل' }), descr: J({ en: 'We collect your bags and check you in before you leave home.', ar: 'نستلم حقائبك وننهي إجراءات سفرك قبل خروجك من المنزل.' }) },
      { id: 'fast-track', icon: 'chevrons-right', img: '', price: 15, live: 1, sort_order: 2, name: J({ en: 'Fast track', ar: 'المسار السريع' }), descr: J({ en: 'Priority lanes through security and passport control.', ar: 'مسارات ذات أولوية عبر التفتيش والجوازات.' }) },
      { id: 'lounges', icon: 'sofa', img: 'lounge', price: 25, live: 1, sort_order: 3, name: J({ en: 'Lounges', ar: 'القاعات' }), descr: J({ en: 'Lounge access before departure, whichever airline you fly.', ar: 'دخول القاعة قبل المغادرة أياً كانت شركة الطيران.' }) },
      { id: 'assistance', icon: 'hand-helping', img: 'assistance', price: 20, live: 1, sort_order: 4, name: J({ en: 'Airport assistance', ar: 'المساعدة في المطار' }), descr: J({ en: 'A host who accompanies you from kerb to gate, or gate to car.', ar: 'مرافق يصحبك من الرصيف إلى البوابة، أو من البوابة إلى السيارة.' }) },
      { id: 'land-leave', icon: 'plane-landing', img: 'land-leave', price: 60, live: 0, sort_order: 5, name: J({ en: 'Land & Leave', ar: 'Land & Leave' }), descr: J({ en: 'Met at the aircraft, fast-tracked through arrivals and straight to the car.', ar: 'نستقبلك عند الطائرة، ونسرّع خروجك من القدوم مباشرة إلى السيارة.' }) }
    ]);

    /* ---------- fleet ---------- */
    const stock = (model, use) => {
      const m = model.toLowerCase();
      if (m.includes('bentley')) return '/img/cars/bentley.webp';
      if (m.includes('range rover')) return '/img/cars/range-rover.webp';
      if (m.includes('maybach')) return '/img/cars/maybach.webp';
      if (use === 'van' || m.includes('v 300')) return '/img/cars/vclass.webp';
      if (use === 'business' || m.includes('e 300')) return '/img/cars/eclass.webp';
      return '/img/cars/sclass.webp';
    };
    const cars = [
      ['c1', 'Mercedes-Benz S 580', 'first', '12345 A', 18240, 'in_use', 2025, 'Obsidian black', 3],
      ['c2', 'Mercedes-Benz S 500', 'first', '67890 B', 22110, 'available', 2024, 'Obsidian black', 3],
      ['c3', 'Mercedes-Benz S 500', 'first', '33021 A', 15480, 'available', 2025, 'Selenite grey', 3],
      ['c4', 'Mercedes-Benz E 300', 'business', '11873 C', 31900, 'available', 2024, 'Black', 3],
      ['c5', 'Mercedes-Benz V 300', 'van', '52240 A', 27650, 'in_use', 2024, 'Black', 6],
      ['c6', 'Mercedes-Benz V 300', 'van', '67891 B', 40210, 'maintenance', 2023, 'Black', 6],
      ['c7', 'Mercedes-Benz E 300', 'business', '51177 C', 12900, 'available', 2025, 'Graphite grey', 3],
      ['c8', 'Range Rover Autobiography', 'rental', '22410 B', 9870, 'available', 2025, 'Santorini black', 5],
      ['c9', 'Mercedes-Maybach GLS', 'rental', '40012 A', 6310, 'in_use', 2024, 'Two-tone', 4],
      ['c10', 'Bentley Continental GT', 'rental', '70707 A', 4120, 'available', 2024, 'Glacier white', 2],
      ['c11', 'Mercedes-Benz S 580', 'rental', '90311 A', 7350, 'available', 2025, 'Black', 4],
      ['c12', 'Mercedes-Benz E 300', 'business', '28844 C', 19430, 'in_use', 2024, 'Black', 3]
    ].map(([id, model, use, plate, km, status, year, color, seats]) => ({
      id, model, car_use: use, plate, km, status, year, color, seats,
      service_due_km: Math.ceil((km + 1) / 10000) * 10000, service_note: status === 'maintenance' ? 'service_today' : '', photo: stock(model, use)
    }));
    await insertMany(conn, 'cars', ['id', 'model', 'car_use', 'plate', 'km', 'year', 'color', 'seats', 'status', 'service_due_km', 'service_note', 'photo'], cars);

    const drivers = [
      ['d1', 'Salim Al Rawahi', 'on_trip', 'c1', 4.9, 17, 'valid', '', 3],
      ['d2', 'Khalid Al Balushi', 'available', 'c2', 4.9, 15, 'valid', '', 4],
      ['d3', 'Nasser Al Hinai', 'available', 'c3', 4.8, 14, 'expiring', 'permit:21', 7],
      ['d4', 'Yousuf Al Amri', 'available', 'c4', 4.7, 19, 'valid', '', 9],
      ['d5', 'Ahmed Al Maskari', 'on_trip', 'c5', 4.8, 12, 'valid', '', 12],
      ['d6', 'Hamed Al Siyabi', 'off', 'c6', 4.6, 9, 'valid', '', 15],
      ['d7', 'Majid Al Kharusi', 'available', 'c7', 4.9, 16, 'valid', '', 6]
    ].map(([id, name, status, carId, rating, tripsWeek, docs, docNote, km], i) => {
      const phone = `+968 9${(1000000 + i * 1234567).toString().slice(0, 3)} ${(4000 + i * 731).toString().slice(0, 4)}`;
      return {
        id, name, phone, phone_key: key8(phone), status, car_id: carId, rating, trips_week: tripsWeek, docs, doc_note: docNote, distance_km: km,
        licence_expiry: ymd(400 + i * 30), permit_expiry: docs === 'expiring' ? ymd(21) : ymd(200 + i * 20),
        // Salim (d1) is on a trip near the airport road; Ahmed (d5) near Qurum
        loc_lat: id === 'd1' ? 23.6012 : id === 'd5' ? 23.6155 : null, loc_lng: id === 'd1' ? 58.2901 : id === 'd5' ? 58.4790 : null,
        loc_at: id === 'd1' || id === 'd5' ? new Date() : null,
        // Khalid (d2) already chose his own PIN: 2468. Everyone else: the last 4 digits of their mobile.
        pin: id === 'd2' ? hashPassword('2468') : null
      };
    });
    await insertMany(conn, 'drivers', ['id', 'name', 'phone', 'phone_key', 'status', 'car_id', 'rating', 'trips_week', 'docs', 'doc_note', 'distance_km', 'licence_expiry', 'permit_expiry', 'pin', 'loc_lat', 'loc_lng', 'loc_at'], drivers);
    // documents on record (no image yet — the driver uploads photos from the app)
    const docs = [];
    for (const d of drivers) {
      docs.push({ driver_id: d.id, type: 'licence', expiry: d.licence_expiry, status: 'valid', uploaded_at: at(-60, '10:00'), reviewed_at: at(-59, '10:00') });
      docs.push({ driver_id: d.id, type: 'permit', expiry: d.permit_expiry, status: 'valid', uploaded_at: at(-60, '10:00'), reviewed_at: at(-59, '10:00') });
      docs.push({ driver_id: d.id, type: 'id', expiry: ymd(900), status: 'valid', uploaded_at: at(-60, '10:00'), reviewed_at: at(-59, '10:00') });
    }
    await insertMany(conn, 'driver_documents', ['driver_id', 'type', 'file_id', 'expiry', 'status', 'uploaded_at', 'reviewed_at'], docs);

    /* ---------- customers ---------- */
    const appPw = hashPassword('Passenger#2026');
    const customers = [
      ['u1', 'A. Al Harthy', '+968 9123 4567', 'private', 'ar', 13, 780.4, 'a.alharthy@example.com', true],
      ['u2', 'M. Al Said', '+968 9234 5678', 'private', 'ar', 5, 1255, '', false],
      ['u3', 'Oman Air', '+968 2453 1111', 'corporate', 'en', 95, 11160, 'travel@example.com', false],
      ['u4', 'L. Hassan', '+968 9345 6789', 'private', 'en', 2, 90, 'l.hassan@example.com', true],
      ['u5', 'R. Al Busaidi', '+968 9456 7890', 'private', 'ar', 8, 580, '', false],
      ['u6', 'S. Chen', '+968 9567 8901', 'guest', 'en', 0, 0, '', false],
      ['u7', 'H. Al Kindi', '+968 9678 9012', 'private', 'ar', 4, 296, '', false],
      ['u8', 'F. Al Lawati', '+968 9789 0123', 'private', 'ar', 2, 50, '', false],
      ['u9', 'J. Whitfield', '+44 7700 900123', 'guest', 'en', 0, 0, '', false],
      ['u10', 'E. Rossi', '+39 333 123 4567', 'guest', 'en', 0, 0, '', false],
      ['u11', 'O. Al Farsi', '+968 9890 1234', 'private', 'ar', 3, 110.5, '', false],
      ['u12', 'Muscat Energy LLC', '+968 2470 2200', 'corporate', 'en', 22, 2140, 'admin@example.com', false]
    ].map(([id, name, mobile, type, lang, pastBookings, pastSpent, email, app]) => ({
      id, name, mobile, mobile_key: key8(mobile), email, type, lang, past_bookings: pastBookings, past_spent: pastSpent,
      created_at: at(id === 'u4' ? -3 : -40, '10:00'),
      // demo app accounts (passenger app sign-in: mobile + "Passenger#2026")
      password: app ? appPw : null, verified: app ? 1 : null, app_since: app ? at(-30, '09:00') : null, source: app ? 'app' : '',
      places: app ? J([{ label: 'Home', address: 'Al Mouj, Muscat', geo: { lat: 23.6203, lng: 58.2788 } }, { label: 'Office', address: 'Al Khuwair, Muscat', geo: { lat: 23.5957, lng: 58.4235 } }]) : null,
      prefs: app ? J({ temperature: 21, quiet: id === 'u1', water: true, notes: '' }) : null
    }));
    await insertMany(conn, 'customers', ['id', 'name', 'mobile', 'mobile_key', 'email', 'type', 'lang', 'past_bookings', 'past_spent', 'password', 'verified', 'app_since', 'places', 'prefs', 'source', 'created_at'], customers);

    /* ---------- bookings ---------- */
    const B = (ref, service, label, customerId, pickupAt, extra) => ({
      ref, service, label, customer_id: customerId, pickup_at: pickupAt, source: 'app', created_at: at(-1, '20:00'),
      pickup: '', dropoff: '', flight: '', driver_id: null, vehicle: '', class_id: '', status: 'awaiting', amount: 0, method: 'card', pay_status: 'pending', ...extra
    });
    const AIRPORT = { lat: 23.5933, lng: 58.2844 };
    const bookings = [
      B('TB-20481', 'transfer', 'airport', 'u1', at(0, '14:30'), { class_id: 'first', vehicle: 'S-Class', driver_id: 'd1', status: 'on_way', trip_step: 'on_board', trip_times: J({ accepted: at(0, '12:10'), on_way: at(0, '13:40'), arrived: at(0, '14:20'), on_board: at(0, '14:38') }), amount: 32, pickup: 'Muscat International Airport, Arrivals', dropoff: 'The Chedi Muscat', pickup_geo: J(AIRPORT), dropoff_geo: J({ lat: 23.6011, lng: 58.4067 }), flight: 'WY 102', method: 'apple_pay', pay_status: 'paid' }),
      B('TB-20482', 'rental', 'rental', 'u2', at(0, '15:00'), { vehicle: 'Range Rover', car_id: 'rr-autobiography', days: 3, rent_from: ymd(0), rent_to: ymd(3), status: 'confirmed', amount: 285, pickup: 'Al Mouj, Muscat', method: 'visa', card: '4821', pay_status: 'paid' }),
      B('TB-20483', 'airport', 'fast_lounge', 'u4', at(0, '16:10'), { status: 'awaiting', amount: 45, pickup: 'Muscat International Airport', dropoff: 'Al Bustan Palace', flight: 'OV 331', class_id: 'first', extras: J(['fast-track', 'lounges']), method: 'card', pay_status: 'paid' }),
      B('TB-20484', 'airport', 'land_leave', 'u5', at(0, '17:45'), { class_id: 'van', vehicle: 'V-Class', driver_id: 'd5', status: 'assigned', trip_step: 'accepted', trip_times: J({ accepted: at(0, '11:00') }), amount: 60, pickup: 'Muscat International Airport, Gate', dropoff: 'Shangri-La Barr Al Jissah', flight: 'QR 1132', method: 'mastercard', card: '3302', pay_status: 'paid' }),
      B('TB-20485', 'hourly', 'hourly', 'u3', at(0, '09:00'), { class_id: 'van', vehicle: 'V-Class', driver_id: 'd3', status: 'completed', trip_step: 'completed', amount: 120, hours: 4, pickup: 'Oman Air HQ', method: 'invoice', pay_status: 'invoice', notes: 'Guest: Capt. R. Menon · Source: app' }),
      B('TB-20486', 'transfer', 'airport', 'u6', at(0, '18:20'), { class_id: 'first', vehicle: 'S-Class', status: 'awaiting', amount: 32, pickup: 'Muscat International Airport', dropoff: 'Kempinski Hotel Muscat', pickup_geo: J(AIRPORT), dropoff_geo: J({ lat: 23.6312, lng: 58.2575 }), flight: 'EK 862', method: 'apple_pay', pay_status: 'paid', source: 'website' }),
      B('TB-20487', 'city', 'city', 'u7', at(0, '19:00'), { class_id: 'business', vehicle: 'E-Class', driver_id: 'd4', status: 'assigned', amount: 74, pickup: 'Muscat', dropoff: 'Nizwa', method: 'visa', card: '7710', pay_status: 'paid' }),
      B('TB-20488', 'airport', 'home_checkin', 'u8', at(1, '06:00'), { status: 'confirmed', amount: 25, pickup: 'Al Khuwair, Muscat', extras: J(['home-checkin']), method: 'card', pay_status: 'paid' }),
      B('TB-20489', 'rental', 'rental', 'u9', at(1, '10:00'), { vehicle: 'Bentley GT', car_id: 'bentley-gt', days: 3, rent_from: ymd(1), rent_to: ymd(4), status: 'confirmed', amount: 480, pickup: 'W Muscat', method: 'visa', card: '0042', pay_status: 'pending', source: 'website' }),
      B('TB-20490', 'hourly', 'hourly', 'u3', at(0, '17:00'), { class_id: 'van', vehicle: 'V-Class', status: 'awaiting', amount: 120, hours: 4, pickup: 'Grand Hyatt Muscat', dropoff: '', method: 'invoice', pay_status: 'invoice' }),
      B('TB-20479', 'transfer', 'airport', 'u10', at(0, '08:15'), { class_id: 'first', vehicle: 'S-Class', driver_id: 'd1', status: 'completed', trip_step: 'completed', trip_times: J({ accepted: at(-1, '21:00'), on_way: at(0, '07:30'), arrived: at(0, '08:10'), on_board: at(0, '08:24'), completed: at(0, '08:58') }), amount: 32, pickup: 'Muscat International Airport', dropoff: 'Al Bustan Palace', flight: 'AZ 6511', method: 'apple_pay', pay_status: 'paid', rating_stars: 5, rating_comment: 'Spotless car, waited with a name sign. Thank you.', rated_at: at(0, '10:00') }),
      B('TB-20476', 'transfer', 'airport', 'u11', at(0, '07:40'), { class_id: 'business', vehicle: 'E-Class', status: 'cancelled', amount: 0, refund: 18.5, pickup: 'Muscat International Airport', dropoff: 'Mutrah', method: 'visa', card: '1190', pay_status: 'refunded', cancelled_by: 'customer' }),
      // upcoming app bookings for the demo passenger account (u1) and for the driver schedule
      B('TB-7Q4K2M', 'transfer', 'airport', 'u1', at(2, '05:30'), { class_id: 'first', vehicle: 'S-Class', driver_id: 'd2', status: 'assigned', trip_step: 'accepted', amount: 33.6, pickup: 'Al Mouj, Muscat', dropoff: 'Muscat International Airport, Departures', pickup_geo: J({ lat: 23.6203, lng: 58.2788 }), dropoff_geo: J(AIRPORT), flight: 'WY 101', method: 'card', pay_status: 'pending', source: 'website', notes: 'Payment: card · Source: app', price: J({ currency: 'OMR', lines: [{ key: 'oneway', label: { en: 'First', ar: 'فيرست' }, qty: 1, unit: 32, amount: 32 }], subtotal: 32, vat: 1.6, total: 33.6 }) }),
      B('TB-9H3D7A', 'hourly', 'hourly', 'u4', at(3, '10:00'), { class_id: 'business', vehicle: 'E-Class', status: 'awaiting', hours: 3, amount: 69.3, pickup: 'Grand Hyatt Muscat', method: 'card', pay_status: 'pending', source: 'website', price: J({ currency: 'OMR', lines: [{ key: 'hourly', label: { en: 'Business', ar: 'بيزنس' }, qty: 3, unit: 22, amount: 66 }], subtotal: 66, vat: 3.3, total: 69.3 }) })
    ];

    // History for the last 13 days (charts, payments, driver earnings and ratings)
    let n = 20300;
    const services = [['transfer', 'airport', 32, 'first'], ['transfer', 'airport', 18.5, 'business'], ['transfer', 'airport', 26, 'van'], ['hourly', 'hourly', 120, 'van'], ['city', 'city', 74, 'business'], ['airport', 'fast_lounge', 45, ''], ['airport', 'land_leave', 60, ''], ['rental', 'rental', 255, '']];
    const places = [['Muscat International Airport, Arrivals', 'The Chedi Muscat'], ['W Muscat', 'Muscat International Airport, Departures'], ['Al Bustan Palace', 'Royal Opera House Muscat'], ['Grand Hyatt Muscat', 'Mall of Oman'], ['Muscat', 'Nizwa'], ['Shangri-La Barr Al Jissah', 'Mutrah Corniche']];
    const comments = ['Very professional, thank you.', 'On time and very polite.', 'Smooth ride, cold water in the car.', '', '', 'Great service as always.', ''];
    const histCustomers = customers.filter(c => c.id !== 'u12');
    for (let day = -13; day <= -1; day++) {
      const count = 7 + Math.floor(rnd() * 8);
      for (let i = 0; i < count; i++) {
        const [service, label, amount, cls] = pick(services);
        const cust = pick(histCustomers);
        const drv = service === 'rental' || service === 'airport' ? null : pick(drivers).id;
        const hh = String(6 + Math.floor(rnd() * 16)).padStart(2, '0'), mm = pick(['00', '15', '30', '45']);
        const when = at(day, `${hh}:${mm}`);
        const [from, to] = pick(places);
        const cancelled = rnd() < 0.06;
        const rated = !cancelled && drv && rnd() < 0.55;
        const stars = rated ? (rnd() < 0.8 ? 5 : 4) : null;
        bookings.push(B(`TB-${n++}`, service, label, cust.id, when, {
          status: cancelled ? 'cancelled' : 'completed', amount: cancelled ? 0 : amount, refund: cancelled ? amount : 0, driver_id: drv, class_id: cls,
          trip_step: cancelled ? null : drv ? 'completed' : null,
          trip_times: drv && !cancelled ? J({ accepted: new Date(when - 5 * 3600e3), on_way: new Date(when - 40 * 60e3), arrived: new Date(when - 5 * 60e3), on_board: new Date(when.getTime() + 6 * 60e3), completed: new Date(when.getTime() + 50 * 60e3) }) : null,
          pickup: service === 'rental' ? 'Al Mouj, Muscat' : from, dropoff: service === 'rental' ? '' : to,
          vehicle: service === 'rental' ? 'S 580' : { first: 'S-Class', business: 'E-Class', van: 'V-Class' }[cls] || pick(['S-Class', 'E-Class', 'V-Class']),
          car_id: service === 'rental' ? 's580' : '', days: service === 'rental' ? 3 : null, hours: service === 'hourly' ? 4 : null,
          method: pick(['apple_pay', 'visa', 'mastercard', 'card', 'cash']), pay_status: cancelled ? 'refunded' : 'paid', created_at: at(day - 1, '12:00'),
          rating_stars: stars, rating_comment: stars ? pick(comments) : '', rated_at: stars ? new Date(when.getTime() + 3 * 3600e3) : null
        }));
      }
    }
    const bcols = ['ref', 'service', 'label', 'customer_id', 'pickup_at', 'pickup', 'dropoff', 'pickup_geo', 'dropoff_geo', 'flight', 'class_id', 'car_id', 'vehicle', 'hours', 'days', 'rent_from', 'rent_to', 'extras', 'driver_id', 'status', 'trip_step', 'trip_times', 'amount', 'refund', 'price', 'method', 'card', 'pay_status', 'source', 'notes', 'cancelled_by', 'rating_stars', 'rating_comment', 'rated_at', 'created_at'];
    await insertMany(conn, 'bookings', bcols, bookings.map(b => ({ ...b, trip_times: b.trip_times && typeof b.trip_times !== 'string' ? J(b.trip_times) : b.trip_times, card: b.card || '', notes: b.notes || '', car_id: b.car_id || '', class_id: b.class_id || '', flight: b.flight || '', vehicle: b.vehicle || '', pickup: b.pickup || '', dropoff: b.dropoff || '', cancelled_by: b.cancelled_by || '', rating_comment: b.rating_comment || '', refund: b.refund || 0 })));
    await insertMany(conn, 'booking_declines', ['ref', 'driver_id'], [{ ref: 'TB-20490', driver_id: 'd7' }]);
    await insertMany(conn, 'payments', ['ref', 'amount', 'currency', 'method', 'mode', 'paid_at'], [{ ref: 'TB-20486', amount: 33.6, currency: 'OMR', method: 'visa', mode: 'demo', paid_at: at(-1, '21:10') }]);
    await insertMany(conn, 'payouts', ['at', 'amount', 'trips', 'by_user'], [{ at: at(-7, '12:00'), amount: 1874.4, trips: 58, by_user: 'admin@thebillion.om' }]);

    /* ---------- routes, promotions, business accounts ---------- */
    const per = { business: 0.45, first: 0.7, van: 0.6 };
    const km = { Nizwa: 165, Sur: 205, Duqm: 550, Sohar: 230, 'Jebel Akhdar': 150, Salalah: 1020 };
    await insertMany(conn, 'routes', ['id', 'from_city', 'to_city', 'km', 'hours', 'live', 'prices'], Object.entries(km).map(([to, k], i) => ({
      id: 'r' + (i + 1), from_city: 'Muscat', to_city: to, km: k, hours: Math.round((k / 95) * 10) / 10, live: to !== 'Salalah' ? 1 : 0,
      prices: J({ business: Math.ceil(k * per.business), first: Math.ceil(k * per.first), van: Math.ceil(k * per.van) })
    })));
    await insertMany(conn, 'promos', ['code', 'kind', 'value', 'applies_to', 'max_uses', 'used', 'expires', 'live', 'note'], [
      { code: 'WELCOME10', kind: 'percent', value: 10, applies_to: 'all', max_uses: 500, used: 37, expires: '2027-03-31', live: 1, note: 'First ride' },
      { code: 'AIRPORT5', kind: 'fixed', value: 5, applies_to: 'transfer', max_uses: 0, used: 112, expires: null, live: 1, note: 'Airport transfers' },
      { code: 'NATIONALDAY', kind: 'percent', value: 18, applies_to: 'all', max_uses: 1000, used: 1000, expires: '2026-11-30', live: 0, note: 'National Day' }
    ]);
    await insertMany(conn, 'accounts', ['id', 'customer_id', 'name', 'contact', 'email', 'billing', 'credit_limit', 'discount', 'bookers', 'status', 'created_at'], [
      { id: 'a1', customer_id: 'u3', name: 'Oman Air', contact: '+968 2453 1111', email: 'travel@example.com', billing: 'monthly', credit_limit: 5000, discount: 10, bookers: J([{ name: 'Oman travel desk', mobile: '+968 2453 1111' }]), status: 'active', created_at: at(-40, '10:00') },
      { id: 'a2', customer_id: 'u12', name: 'Muscat Energy LLC', contact: '+968 2470 2200', email: 'admin@example.com', billing: 'per_trip', credit_limit: 2500, discount: 5, bookers: J([{ name: 'Muscat travel desk', mobile: '+968 2470 2200' }]), status: 'active', created_at: at(-20, '10:00') }
    ]);

    /* ---------- inbox + activity ---------- */
    await insertMany(conn, 'messages', ['id', 'name', 'mobile', 'email', 'interests', 'message', 'source', 'done', 'created_at'], [
      { id: 'm1', name: 'Sara Al Habsi', mobile: '+968 9911 2233', email: 'sara@example.com', interests: J(['Chauffeur', 'Events']), message: 'We need three S-Class cars for a wedding on the 14th, from Al Bustan Palace to the Royal Opera House. Can you share a quote?', source: 'website', done: 0, created_at: at(-1, '16:20') },
      { id: 'm2', name: 'David Brooks', mobile: '+44 7700 900555', email: 'david@example.com', interests: J(['Airport services']), message: 'Is Land & Leave available for an arrival at 02:30 next Tuesday?', source: 'website', done: 1, created_at: at(-3, '09:05') },
      { id: 'pw-demo', name: 'O. Al Farsi', mobile: '+968 9890 1234', email: '', interests: J(['Password reset']), message: 'O. Al Farsi forgot the app password. Call the customer to confirm who they are, then set a temporary password from the Customers page.', source: 'app', done: 0, created_at: at(0, '08:40') }
    ]);
    await insertMany(conn, 'activity', ['at', 'type', 'text'], [
      { at: at(0, '08:58'), type: 'trip', text: 'TB-20479: completed (Salim Al Rawahi)' },
      { at: at(0, '12:10'), type: 'assign', text: 'TB-20481 → Salim Al Rawahi' },
      { at: at(0, '13:00'), type: 'sync', text: '1 booking(s) from the website' }
    ]);

    await conn.commit();
  } catch (e) {
    await conn.rollback().catch(() => {});
    throw e;
  } finally {
    conn.release();
  }
}

module.exports = { seed, at };
