/** Business account statement as a PDF (a download under /export). */
const asyncHandler = require('../middleware/asyncHandler');
const statements = require('../services/statement.service');

const statementPdf = asyncHandler(async (req, res) => {
  try {
    const { buffer, filename } = await statements.statementPdf(req.params.id, req.query.month, req.query.lang);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${filename}"` });
    res.send(buffer);
  } catch (e) {
    if (!e.status) throw e;
    res.status(e.status).type('text/plain; charset=utf-8').send(e.message);
  }
});

module.exports = { statementPdf };
