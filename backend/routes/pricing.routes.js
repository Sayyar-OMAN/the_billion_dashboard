/**
 *   GET /api/pricing   → { pricing: { transfer, rental, airport } }
 *   PUT /api/pricing   same shape (fields not sent keep their value) → { pricing }
 *   PATCH /api/pricing/:group/:id   group transfer | rental: { name, seats, bags, photo | removePhoto } → { pricing }
 */
const router = require('express').Router();
const pricing = require('../controllers/pricing.controller');

router.get('/pricing', pricing.get);
router.put('/pricing', pricing.save);
router.patch('/pricing/:group/:id', pricing.details);

module.exports = router;
