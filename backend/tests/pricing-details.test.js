/** Pricing page "Edit" dialog: name, passengers, bags and photo of a transfer class or rental car */
const { signIn, staff, PNG } = require('./helpers');
const { fileServer } = require('./mocks');
const app = require('../server');
const db = require('../lib/db');

let s, files, original;
const dataUrl = 'data:image/png;base64,' + PNG.toString('base64');
const page = async () => (await s('get', '/api/pricing')).body.pricing;
const first = async () => (await page()).transfer.find(x => x.id === 'first');
beforeAll(async () => {
  files = await fileServer(process.env.FILE_SERVER_TOKEN, PNG);
  process.env.FILE_SERVER_URL = files.url;
  s = staff(app, await signIn(app));
  original = await db.q("SELECT id, name, seats, bags, photo FROM transfer_classes WHERE id = 'first' UNION ALL SELECT id, name, seats, bags, photo FROM rental_cars WHERE id = 's580'");
});
afterAll(async () => {
  // leave the seed values for the other test files
  for (const r of original) {
    const t = r.id === 'first' ? 'transfer_classes' : 'rental_cars';
    await db.run(`UPDATE ${t} SET name = ?, seats = ?, bags = ?, photo = ? WHERE id = ?`, [typeof r.name === 'string' ? r.name : JSON.stringify(r.name), r.seats, r.bags, r.photo, r.id]);
  }
  await db.close(); await files.close();
});

describe('GET /api/pricing', () => {
  test('classes and rental cars carry name, passengers, bags, stock image and uploaded photo', async () => {
    const p = await page();
    expect(p.transfer.find(x => x.id === 'first')).toMatchObject({ name: { en: 'First', ar: 'فيرست' }, seats: 3, bags: 2, img: 'sclass-dark', photo: '' });
    expect(p.rental.find(x => x.id === 's580')).toMatchObject({ name: 'Mercedes-Benz S 580', seats: expect.any(Number), bags: expect.any(Number), photo: '' });
  });
});

describe('PATCH /api/pricing/:group/:id', () => {
  test('class: name in both languages, passengers and bags are saved; prices stay as they were', async () => {
    const before = await first();
    const r = await s('patch', '/api/pricing/transfer/first', { name: { en: '  First   Class ', ar: 'الدرجة الأولى' }, seats: '4', bags: 3 });
    expect(r.status).toBe(200);
    const c = r.body.pricing.transfer.find(x => x.id === 'first');
    expect(c).toEqual({ ...before, name: { en: 'First Class', ar: 'الدرجة الأولى' }, seats: 4, bags: 3 });
    expect(await db.one("SELECT seats, bags FROM transfer_classes WHERE id = 'first'")).toEqual({ seats: 4, bags: 3 });
    const log = await db.one("SELECT text FROM activity WHERE type = 'pricing' ORDER BY id DESC LIMIT 1");
    expect(log.text).toBe('Class details updated: First');
  });

  test('photo: uploaded to the public cars bucket; a new one replaces it and the old file is deleted; remove → stock photo', async () => {
    let r = await s('patch', '/api/pricing/transfer/first', { photo: dataUrl });
    expect(r.status).toBe(200);
    const one = r.body.pricing.transfer.find(x => x.id === 'first').photo;
    expect(one).toMatch(/^http:\/\/files\.test\/files\/cars\/fMOCK\d+x+$/);
    const post = files.seen.find(x => x.method === 'POST');
    expect(post.url).toBe('/files/cars?owner=transfer-first');
    expect(post.body.equals(PNG)).toBe(true);

    r = await s('patch', '/api/pricing/transfer/first', { photo: dataUrl });
    const two = r.body.pricing.transfer.find(x => x.id === 'first').photo;
    expect(two).not.toBe(one);
    await new Promise(ok => setTimeout(ok, 100));
    expect(files.seen.some(x => x.method === 'DELETE' && x.url === '/files/' + one.split('/').pop())).toBe(true);

    r = await s('patch', '/api/pricing/transfer/first', { removePhoto: true });
    expect(r.body.pricing.transfer.find(x => x.id === 'first')).toMatchObject({ photo: '', img: 'sclass-dark' });
    await new Promise(ok => setTimeout(ok, 100));
    expect(files.seen.some(x => x.method === 'DELETE' && x.url === '/files/' + two.split('/').pop())).toBe(true);
  });

  test('rental car: one name (its model), passengers, bags and photo', async () => {
    const r = await s('patch', '/api/pricing/rental/s580', { name: 'Mercedes-Benz S 680', seats: 4, bags: '2', photo: dataUrl });
    expect(r.status).toBe(200);
    expect(r.body.pricing.rental.find(x => x.id === 's580')).toMatchObject({ name: 'Mercedes-Benz S 680', seats: 4, bags: 2, photo: expect.stringMatching(/^http:\/\/files\.test\/files\/cars\//) });
    expect(files.seen.filter(x => x.method === 'POST').pop().url).toBe('/files/cars?owner=rental-s580');
  });

  test('a photo of up to 8 MB of JSON reaches the check (photo itself limited to 5 MB)', async () => {
    const big = 'data:image/jpeg;base64,' + Buffer.alloc(5.5 * 1024 * 1024).toString('base64');
    const r = await s('patch', '/api/pricing/transfer/first', { photo: big });
    expect(r.status).toBe(400);
    expect(r.body.error).toBe('The photo must be under 5 MB');
  });

  test.each([
    ['class without the Arabic name', 'transfer/first', { name: { en: 'First', ar: '  ' } }, 400, 'Write the name in English and in Arabic'],
    ['class name as plain text', 'transfer/first', { name: 'First' }, 400, 'Write the name in English and in Arabic'],
    ['name too long', 'transfer/first', { name: { en: 'x'.repeat(41), ar: 'س' } }, 400, 'The name can be at most 40 characters'],
    ['empty rental name', 'rental/s580', { name: '' }, 400, 'Write the name'],
    ['no passengers', 'transfer/first', { seats: 0 }, 400, 'Passengers must be a whole number from 1 to 20'],
    ['passengers with a fraction', 'transfer/first', { seats: '2.5' }, 400, 'Passengers must be a whole number from 1 to 20'],
    ['empty passengers', 'rental/s580', { seats: '' }, 400, 'Passengers must be a whole number from 1 to 20'],
    ['too many bags', 'transfer/first', { bags: 21 }, 400, 'Bags must be a whole number from 0 to 20'],
    ['not a photo', 'transfer/first', { photo: 'data:image/gif;base64,R0lG' }, 400, 'Please choose a JPG, PNG or WebP photo'],
    ['unknown class', 'transfer/limo', { seats: 3 }, 404, 'Class "limo" not found'],
    ['unknown group', 'airport/fast-track', { seats: 3 }, 404, 'Not found']
  ])('%s → %i, nothing saved', async (_, path, body, status, error) => {
    const before = await page();
    const r = await s('patch', '/api/pricing/' + path, { ...body, bags: body.bags ?? 5 });
    expect(r.status).toBe(status);
    expect(r.body).toEqual({ ok: false, error });
    expect(await page()).toEqual(before);
  });
});
