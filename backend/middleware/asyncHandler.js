/** Wraps an async (req, res, next) handler: a rejected promise goes to the error handler (next(err)). */
const asyncHandler = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = asyncHandler;
