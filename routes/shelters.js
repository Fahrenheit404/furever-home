const express = require('express');
const router = express.Router();
const { requireRole } = require('../middleware/auth');
const shelter = require('../controllers/shelterController');
const staff = require('../controllers/staffController');

// GET /shelters
router.get('/shelters', shelter.list);

// POST /shelters
router.post('/shelters', requireRole('admin'), shelter.update);

// POST /reviews/:sid/:action
router.post('/reviews/:sid/:action', requireRole('user'), shelter.review);

// GET /team
router.get('/team', requireRole('admin'), staff.team);

module.exports = router;
