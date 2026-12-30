/**
 *   GET /api/pricing   → { pricing: { transfer, rental, airport } }
 *   PUT /api/pricing   same shape (fields not sent keep their value) → { pricing }
 */
const router = require('express').Router();
const pricing = require('../controllers/pricing.controller');

router.get('/pricing', pricing.get);
router.put('/pricing', pricing.save);

module.exports = router;
