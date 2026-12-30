/** Drivers: list, add / edit, document review and document photo. */
const driversService = require('../services/drivers.service');
const files = require('../services/files.service');
const asyncHandler = require('../middleware/asyncHandler');
const { read, act } = require('../middleware/handle');

const list = read(async () => { const { cars, ...d } = await driversService.drivers(); return { d, cars }; });
const add = act(req => driversService.addDriver(req.body || {}));
const edit = act(req => driversService.editDriver(req.params.id, req.body || {}));
const reviewDocument = act(req => driversService.reviewDocument(req.params.id, req.params.type, req.body?.status));

// document photo from the private file bucket — never cached
const documentFile = asyncHandler(async (req, res) => {
  const id = await driversService.documentFileId(req.params.id, req.params.type);
  if (!id) return res.status(404).json({ ok: false, error: 'Document not found' });
  const file = await files.getPrivate(id);
  if (!file) return res.status(404).json({ ok: false, error: 'Document photo not found' });
  res.set({ 'Content-Type': file.type, 'Cache-Control': 'private, no-store' });
  res.send(file.body);
});

module.exports = { list, add, edit, reviewDocument, documentFile };
