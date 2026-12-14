'use strict';

const express = require('express');
const router = express.Router();
const healthController = require('../controllers/health.controller');

// Sin autenticación ni rate limit
router.get('/', healthController.check);

module.exports = router;
