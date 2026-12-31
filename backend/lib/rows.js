/**
 * Database rows → the objects the pages and the apps already know (same field names as the old JSON database).
 * Shared by the dashboard, website/passenger and driver backends.
 */
const { iso } = require('./util');

const undef = v => (v === null || v === undefined ? undefined : v);

function booking(r) {
  if (!r) return null;
  return {
    ref: r.ref, service: r.service, label: r.label, customerId: r.customer_id,
    pickupAt: iso(r.pickup_at), pickup: r.pickup, dropoff: r.dropoff,
    pickupGeo: r.pickup_geo || null, dropoffGeo: r.dropoff_geo || null,
    flight: r.flight, classId: r.class_id, carId: r.car_id, vehicle: r.vehicle,
    hours: undef(r.hours), days: undef(r.days), passengers: undef(r.passengers),
    from: r.rent_from || undefined, to: r.rent_to || undefined, extras: r.extras || [],
    driverId: r.driver_id || null, status: r.status, tripStep: r.trip_step || null, tripTimes: r.trip_times || {},
    amount: Number(r.amount), refund: Number(r.refund) || undefined, price: r.price || null,
    method: r.method, card: r.card || undefined, payStatus: r.pay_status, source: r.source, lang: r.lang,
    notes: r.notes, email: r.contact_email || '',
    noShow: !!r.no_show, noShowAmount: Number(r.no_show_amount) || 0,
    cancelReason: r.cancel_reason || undefined, cancelledBy: r.cancelled_by || undefined,
    rating: r.rating_stars ? { stars: r.rating_stars, comment: r.rating_comment || '', at: iso(r.rated_at) } : null,
    createdAt: iso(r.created_at)
  };
}

function customer(r) {
  if (!r) return null;
  return {
    id: r.id, name: r.name, mobile: r.mobile, email: r.email, type: r.type, lang: r.lang,
    pastBookings: r.past_bookings, pastSpent: Number(r.past_spent),
    password: r.password || undefined, verified: r.verified === null ? undefined : !!r.verified,
    appSince: iso(r.app_since) || undefined, places: r.places || [], prefs: r.prefs || {},
    source: r.source || undefined, closed: iso(r.closed_at) || undefined, createdAt: iso(r.created_at)
  };
}

function car(r) {
  if (!r) return null;
  return {
    id: r.id, model: r.model, use: r.car_use, plate: r.plate, km: r.km, year: r.year, color: r.color, seats: r.seats,
    status: r.status, serviceDueKm: r.service_due_km, serviceNote: r.service_note, photo: r.photo
  };
}

function driver(r, docs = []) {
  if (!r) return null;
  const documents = {};
  for (const d of docs) {
    documents[d.type] = { file: d.file_id || null, expiry: d.expiry || null, status: d.status, uploadedAt: iso(d.uploaded_at), reviewedAt: iso(d.reviewed_at) || undefined };
  }
  return {
    id: r.id, name: r.name, phone: r.phone, status: r.status, carId: r.car_id || '', rating: Number(r.rating),
    tripsWeek: r.trips_week, docs: r.docs, docNote: r.doc_note, distanceKm: Number(r.distance_km),
    licenceExpiry: r.licence_expiry || '', permitExpiry: r.permit_expiry || '', pin: r.pin || undefined,
    loc: r.loc_lat !== null && r.loc_lat !== undefined ? { lat: Number(r.loc_lat), lng: Number(r.loc_lng), at: iso(r.loc_at) } : undefined,
    documents
  };
}

function transferClass(r) {
  return { id: r.id, name: r.name, model: r.model, cars: r.cars, seats: r.seats, bags: r.bags, oneWay: Number(r.one_way), airport: Number(r.one_way), hourly: Number(r.hourly), perKm: Number(r.per_km), freeWait: r.free_wait, img: r.img, photo: r.photo || '' };
}
function rentalCar(r) {
  return { id: r.id, name: r.name, type: r.type, year: r.year, seats: r.seats, bags: r.bags, perDay: Number(r.per_day), week: Number(r.week), deposit: Number(r.deposit), img: r.img, photo: r.photo || '' };
}
function airportService(r) {
  return { id: r.id, name: r.name, desc: r.descr, icon: r.icon, img: r.img || undefined, price: Number(r.price), live: !!r.live };
}

function message(r) {
  return { id: r.id, name: r.name, mobile: r.mobile, email: r.email, interests: r.interests || [], message: r.message, source: r.source, done: !!r.done, createdAt: iso(r.created_at) };
}

function route(r) {
  return { id: r.id, from: r.from_city, to: r.to_city, km: r.km, hours: Number(r.hours), live: !!r.live, prices: r.prices || {} };
}
function promo(r) {
  return { code: r.code, kind: r.kind, value: Number(r.value), appliesTo: r.applies_to, maxUses: r.max_uses, used: r.used, expires: r.expires || '', live: !!r.live, note: r.note };
}
function account(r) {
  return { id: r.id, customerId: r.customer_id, name: r.name, contact: r.contact, email: r.email, billing: r.billing, creditLimit: Number(r.credit_limit), discount: Number(r.discount), bookers: r.bookers || [], status: r.status, createdAt: iso(r.created_at) };
}

module.exports = { booking, customer, car, driver, transferClass, rentalCar, airportService, message, route, promo, account };
