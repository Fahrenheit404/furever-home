const express = require('express');
const router = express.Router();
const { requireRole } = require('../middleware/auth');
const auth = require('../controllers/authController');

// GET /
router.get('/', auth.home);

// GET /login
router.get('/login', auth.showLogin);

// POST /login
router.post('/login', auth.login);

// GET /register
router.get('/register', auth.showRegister);

// POST /register
router.post('/register', auth.register);

// POST /logout
router.post('/logout', auth.logout);

// GET /profile
router.get('/profile', requireRole(), auth.showProfile);

// POST /profile
router.post('/profile', requireRole(), auth.updateProfile);

module.exports = router;
