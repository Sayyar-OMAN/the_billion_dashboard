/** Cars (photos on the file server), drivers, document review + private document photo */
const { request, signIn, staff, PNG } = require('./helpers');
const { fileServer } = require('./mocks');
const app = require('../server');
const db = require('../lib/db');
const auth = require('../lib/auth');

let s, files;
const dataUrl = 'data:image/png;base64,' + PNG.toString('base64');
beforeAll(async () => {
  files = await fileServer(process.env.FILE_SERVER_TOKEN, PNG);
  process.env.FILE_SERVER_URL = files.url;
  s = staff(app, await signIn(app));
});
afterAll(async () => { await db.close(); await files.close(); });

describe('cars', () => {
  let id;
  test('add with a photo → uploaded to the public cars bucket, URL stored', async () => {
    const r = await s('post', '/api/cars', { model: 'Mercedes-Benz S 680', plate: '99 999 z', use: 'first', km: '12500', year: 2026, color: 'Black', seats: 3, photo: dataUrl });
    expect(r.status).toBe(200);
    id = r.body.car.id;
    expect(r.body.car).toMatchObject({ model: 'Mercedes-Benz S 680', plate: '99 999 Z', use: 'first', km: 12500, serviceDueKm: 20000, status: 'available' });
    expect(r.body.car.photo).toMatch(/^http:\/\/files\.test\/files\/cars\/fMOCK\d+x+$/);
    const up = files.seen.find(x => x.method === 'POST');
    expect(up.url).toBe(`/files/cars?owner=${id}`);
    expect(up.headers['content-type']).toBe('image/png');
    expect(up.body.equals(PNG)).toBe(true);
  });
  test('add without a photo → stock photo by model / use', async () => {
    const r = await s('post', '/api/cars', { model: 'Mercedes-Benz V 250', plate: '11 222 X', use: 'van' });
    expect(r.body.car).toMatchObject({ photo: '/img/cars/vclass.webp', seats: 6, km: 0 });
  });
  test.each([
    [{ plate: '1 A' }, 'Model and plate are required'],
    [{ model: 'X' }, 'Model and plate are required'],
    [{ model: 'X', plate: '99999Z' }, 'A car with this plate already exists'], // same plate, other spacing
    [{ model: 'X', plate: '1 B', photo: 'data:image/gif;base64,R0lG' }, 'Please choose a JPG, PNG or WebP photo']
  ])('add %j → 400', async (body, error) => {
    const r = await s('post', '/api/cars', body);
    expect(r.status).toBe(400);
    expect(r.body.error).toBe(error);
  });
  test('edit: status, km, plate clash, new photo replaces the old one (old deleted), remove photo → stock', async () => {
    const old = (await db.one('SELECT photo FROM cars WHERE id = ?', [id])).photo;
    let r = await s('patch', `/api/cars/${id}`, { status: 'maintenance', km: 15000 });
    expect(r.body.car).toMatchObject({ status: 'maintenance', km: 15000 });
    expect((await s('patch', `/api/cars/${id}`, { status: 'flying' })).body.error).toBe('Unknown status');
    expect((await s('patch', `/api/cars/${id}`, { plate: '12345 A' })).body.error).toBe('A car with this plate already exists');
    expect((await s('patch', `/api/cars/${id}`, { model: '  ' })).body.error).toBe('Model is required');
    files.seen.length = 0;
    r = await s('patch', `/api/cars/${id}`, { photo: dataUrl });
    expect(r.body.car.photo).not.toBe(old);
    await new Promise(x => setTimeout(x, 300));
    expect(files.seen.map(x => x.method + ' ' + x.url)).toEqual([`POST /files/cars?owner=${id}`, `DELETE /files/${old.split('/').pop()}`]);
    r = await s('patch', `/api/cars/${id}`, { removePhoto: true });
    expect(r.body.car.photo).toBe('/img/cars/sclass.webp');
    expect((await s('patch', '/api/cars/nope', { km: 1 })).body.error).toBe('Car not found');
  });
  test('car photos up to 8 MB of JSON are accepted on /api/cars (photo itself limited to 5 MB)', async () => {
    const big = 'data:image/png;base64,' + Buffer.alloc(5.5 * 1024 * 1024).toString('base64');
    const r = await s('post', '/api/cars', { model: 'Big', plate: 'BIG 1', photo: big });
    expect(r.status).toBe(400);
    expect(r.body.error).toBe('The photo must be under 5 MB');
  });
});

describe('drivers', () => {
  let id;
  test('add: PIN hashed, car moved from its previous driver', async () => {
    const r = await s('post', '/api/drivers', { name: 'New Driver', phone: '+968 7222 3344', pin: '4321', carId: 'c4', licenceExpiry: '2030-01-01' });
    expect(r.status).toBe(200);
    id = r.body.driver.id;
    expect(r.body.driver).toMatchObject({ name: 'New Driver', status: 'off', carId: 'c4', licenceExpiry: '2030-01-01' });
    expect(r.body.driver.pin).toBeUndefined();
    expect(r.body.driver.hasPin).toBe(true); // same shape as GET /api/drivers
    expect(id).toMatch(/^d[a-z0-9]+[0-9a-f]{6}$/);
    expect((await db.one("SELECT car_id FROM drivers WHERE id = 'd4'")).car_id).toBeNull();
    expect((await db.one('SELECT pin FROM drivers WHERE id = ?', [id])).pin).toMatch(/^[0-9a-f]{32}:/);
  });
  test.each([
    [{ name: '', phone: '+968 7222 0000' }, 'Name and a valid mobile are required'],
    [{ name: 'A', phone: 'abc' }, 'Name and a valid mobile are required'],
    [{ name: 'A', phone: '+968 7222 3344' }, 'A driver with this mobile already exists'],
    [{ name: 'A', phone: '+968 7222 0001', pin: '12' }, 'PIN must be 4 to 6 digits']
  ])('add %j → 400', async (body, error) => {
    expect((await s('post', '/api/drivers', body)).body.error).toBe(error);
  });
  test('edit: status, permit expiring soon flags the documents, PIN, car, validation', async () => {
    const soon = new Date(Date.now() + 10 * 86400e3).toISOString().slice(0, 10);
    const r = await s('patch', `/api/drivers/${id}`, { status: 'available', permitExpiry: soon, pin: '987654' });
    expect(r.body.driver).toMatchObject({ status: 'available', docs: 'expiring', permitExpiry: soon, hasPin: true });
    expect(r.body.driver.docNote).toMatch(/^permit:\d+$/);
    expect((await s('patch', `/api/drivers/${id}`, { status: 'on_trip' })).body.error).toBe('Unknown status');
    expect((await s('patch', `/api/drivers/${id}`, { pin: 'abcd' })).body.error).toBe('PIN must be 4 to 6 digits');
    expect((await s('patch', `/api/drivers/${id}`, { carId: 'nope' })).body.error).toBe('Car not found');
    expect((await s('patch', `/api/drivers/${id}`, { phone: '+968 9840 8386' })).body.error).toBe('A driver with this mobile already exists');
    expect((await s('patch', '/api/drivers/nope', { name: 'x' })).body.error).toBe('Driver not found');
  });
  test('a driver on a trip cannot be switched off', async () => {
    await db.run("UPDATE drivers SET status = 'on_trip' WHERE id = 'd5'");
    expect((await s('patch', '/api/drivers/d5', { status: 'off' })).body.error).toBe('The driver is on a trip');
  });
});

describe('documents', () => {
  beforeAll(async () => {
    await db.run(`INSERT INTO driver_documents (driver_id, type, file_id, expiry, status, uploaded_at) VALUES ('d2', 'insurance', 'fMOCKDOC1xxxxxxxxxxxx', '2031-02-03', 'pending', ?)
      ON DUPLICATE KEY UPDATE file_id = VALUES(file_id), expiry = VALUES(expiry), status = 'pending'`, [new Date()]);
    await db.run("UPDATE driver_documents SET file_id = 'fMOCKDOC2xxxxxxxxxxxx', expiry = '2032-04-05', status = 'pending' WHERE driver_id = 'd2' AND type = 'licence'");
  });
  test('approve a licence → valid, the driver licence expiry follows', async () => {
    expect((await s('post', '/api/drivers/d2/documents/licence', { status: 'valid' })).body).toEqual({ ok: true });
    expect(await db.one("SELECT status FROM driver_documents WHERE driver_id = 'd2' AND type = 'licence'")).toEqual({ status: 'valid' });
    expect((await db.one("SELECT licence_expiry FROM drivers WHERE id = 'd2'")).licence_expiry).toBe('2032-04-05');
  });
  test('anything but "valid" rejects', async () => {
    await s('post', '/api/drivers/d2/documents/insurance', { status: 'whatever' });
    expect((await db.one("SELECT status, reviewed_at FROM driver_documents WHERE driver_id = 'd2' AND type = 'insurance'")).status).toBe('rejected');
  });
  test('unknown document / driver → 400', async () => {
    expect((await s('post', '/api/drivers/d2/documents/registration', { status: 'valid' })).body.error).toBe('Document not found');
    expect((await s('post', '/api/drivers/nope/documents/licence', { status: 'valid' })).body.error).toBe('Document not found');
  });
  test('document photo: staff only, streamed from the private bucket with the server token', async () => {
    const r = await s('get', '/api/drivers/d2/documents/licence/file').buffer(true).parse((res, cb) => { const c = []; res.on('data', d => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c))); });
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toBe('image/png');
    expect(r.headers['cache-control']).toBe('private, no-store');
    expect(r.body.equals(PNG)).toBe(true);
    const asked = files.seen.filter(x => x.method === 'GET').pop();
    expect(asked.url).toBe('/files/docs/fMOCKDOC2xxxxxxxxxxxx');
    expect(asked.headers.authorization).toBe('Bearer ' + process.env.FILE_SERVER_TOKEN);
    expect((await request(app).get('/api/drivers/d2/documents/licence/file')).status).toBe(401);
    expect((await request(app).get('/api/drivers/d2/documents/licence/file').set('Authorization', 'Bearer ' + auth.makeToken('drv:d2', 1))).status).toBe(401);
  });
  test('no photo on record / unknown → 404', async () => {
    const r = await s('get', '/api/drivers/d2/documents/id/file');
    expect([r.status, r.body]).toEqual([404, { ok: false, error: 'Document not found' }]);
    await db.run("UPDATE driver_documents SET file_id = 'fGONExxxxxxxxxxxxxxxx' WHERE driver_id = 'd2' AND type = 'id'");
    const gone = await s('get', '/api/drivers/d2/documents/id/file');
    expect([gone.status, gone.body]).toEqual([404, { ok: false, error: 'Document photo not found' }]); // file server has no such file
    expect((await s('get', '/api/drivers/nope/documents/licence/file')).status).toBe(404);
    expect((await s('get', '/api/drivers/d2/documents/..%2F..%2Fetc/file')).status).toBe(404);
  });
});
