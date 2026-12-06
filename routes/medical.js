const express = require('express');
const router = express.Router();
const { requireRole } = require('../middleware/auth');
const medical = require('../controllers/medicalController');

// GET /patients
router.get('/patients', requireRole('vet'), medical.patients);

// GET /medical
router.get('/medical', requireRole('vet'), medical.list);

// GET /medical/new/:petId
router.get('/medical/new/:petId', requireRole('vet'), medical.showForm);

// POST /medical/new/:petId
router.post('/medical/new/:petId', requireRole('vet'), medical.save);

// GET /medical/:id/edit
router.get('/medical/:id/edit', requireRole('vet'), medical.showForm);

// POST /medical/:id/edit
router.post('/medical/:id/edit', requireRole('vet'), medical.save);

// POST /medical/:id/delete
router.post('/medical/:id/delete', requireRole('vet'), medical.remove);

module.exports = router;
