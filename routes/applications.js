const express = require('express');
const router = express.Router();
const { requireRole } = require('../middleware/auth');
const adoption = require('../controllers/adoptionController');

// GET /applications
router.get('/', requireRole('user', 'admin'), adoption.list);

// POST /applications
router.post('/', requireRole('user'), adoption.create);

// POST /applications/:id/:action
router.post('/:id/:action', requireRole('user', 'admin'), adoption.update);

module.exports = router;
