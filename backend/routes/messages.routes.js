/**
 *   GET   /api/messages       → { m: { list, open } }
 *   PATCH /api/messages/:id   { done } → { message }
 */
const router = require('express').Router();
const messages = require('../controllers/messages.controller');

router.get('/messages', messages.list);
router.patch('/messages/:id', messages.setDone);

module.exports = router;
