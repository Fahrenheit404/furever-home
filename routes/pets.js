const express = require('express');
const router = express.Router();
const pet = require('../controllers/petController');

// GET /pets
router.get('/', pet.list);

// GET /pets/:petId
router.get('/:petId', pet.detail);

module.exports = router;
