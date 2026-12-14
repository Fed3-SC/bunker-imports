'use strict';

const express = require('express');
const router = express.Router();
const loggerController = require('../controllers/logger.controller');
const { internalOnly } = require('../middlewares/internal.middleware');
const { internalLimiter } = require('../middlewares/rate-limit.middleware');

// Diagnóstico de niveles de Winston (endpoint interno)
router.get('/test', internalLimiter, internalOnly, loggerController.test);

module.exports = router;
