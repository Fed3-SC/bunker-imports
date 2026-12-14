'use strict';

const express = require('express');
const router = express.Router();
const deliveryController = require('../controllers/delivery.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const { uploadSingle } = require('../middlewares/upload.middleware');
const { sensitiveLimiter } = require('../middlewares/rate-limit.middleware');
const { ROLES } = require('../constants');

// Listado (un repartidor solo ve las entregas asignadas a él)
router.get('/', authenticate, authorize(ROLES.ADMIN, ROLES.EDITOR, ROLES.COURIER), deliveryController.getAll);
router.get('/order/:orderId', authenticate, deliveryController.getByOrderId);
router.get('/:id', authenticate, deliveryController.getById);

// Comprobantes de entrega
router.post('/:id/receipt', authenticate, authorize(ROLES.ADMIN, ROLES.EDITOR, ROLES.COURIER), sensitiveLimiter, uploadSingle('receipt', 'delivery-receipts'), deliveryController.uploadReceipt);
router.get('/:id/receipts', authenticate, deliveryController.getReceipts);

// Creación, asignación de repartidor y avance de estado
router.post('/', authenticate, authorize(ROLES.ADMIN, ROLES.EDITOR), deliveryController.create);
router.patch('/:id/courier', authenticate, authorize(ROLES.ADMIN, ROLES.EDITOR), deliveryController.assignCourier);
router.patch('/:id/status', authenticate, authorize(ROLES.ADMIN, ROLES.EDITOR, ROLES.COURIER), deliveryController.updateStatus);

module.exports = router;
