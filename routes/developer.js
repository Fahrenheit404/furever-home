const express = require('express');
const router = express.Router();
const { requireRole } = require('../middleware/auth');
const developer = require('../controllers/developerController');

// GET /system
router.get('/system', requireRole('developer'), developer.overview);

// GET /logs
router.get('/logs', requireRole('developer'), developer.logs);

// GET /configuration
router.get('/configuration', requireRole('developer'), developer.showConfiguration);

// POST /configuration
router.post('/configuration', requireRole('developer'), developer.updateConfiguration);

// GET /accounts
router.get('/accounts', requireRole('developer'), developer.accounts);

// POST /accounts
router.post('/accounts', requireRole('developer'), developer.createAccount);

// POST /accounts/:username/delete
router.post('/accounts/:username/delete', requireRole('developer'), developer.deleteAccount);

module.exports = router;
