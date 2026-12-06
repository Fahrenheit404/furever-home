const express = require('express');
const router = express.Router();
const { requireRole } = require('../middleware/auth');
const { parsePhoto } = require('../middleware/uploads');
const staff = require('../controllers/staffController');
const pet = require('../controllers/petController');

// GET /staff
router.get('/', requireRole('admin'), staff.dashboard);

// GET /staff/pets
router.get('/pets', requireRole('admin'), pet.manage);

// GET /staff/pets/new
router.get('/pets/new', requireRole('admin'), pet.showForm);

// POST /staff/pets/new
router.post('/pets/new', requireRole('admin'), parsePhoto, pet.save);

// GET /staff/pets/:id/edit
router.get('/pets/:id/edit', requireRole('admin'), pet.showForm);

// POST /staff/pets/:id/edit
router.post('/pets/:id/edit', requireRole('admin'), parsePhoto, pet.save);

// POST /staff/pets/:id/delete
router.post('/pets/:id/delete', requireRole('admin'), pet.remove);

module.exports = router;
