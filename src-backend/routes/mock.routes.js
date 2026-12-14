'use strict';

const express = require('express');
const router = express.Router();
const mockController = require('../controllers/mock.controller');
const { internalOnly } = require('../middlewares/internal.middleware');
const { internalLimiter } = require('../middlewares/rate-limit.middleware');

// Endpoints internos: libres en desarrollo/test, solo ADMIN en producción
router.use(internalLimiter, internalOnly);

// Generación de datos simulados en memoria (no se guardan)
router.get('/users', mockController.getUsers);
router.get('/couriers', mockController.getCouriers);
router.get('/products', mockController.getProducts);
router.get('/orders', mockController.getOrders);
router.get('/deliveries', mockController.getDeliveries);

// Carga controlada en la base de datos (deshabilitada en producción)
router.post('/seed', mockController.seed);

module.exports = router;
