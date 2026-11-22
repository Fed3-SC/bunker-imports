'use strict';

const express = require('express');
const router = express.Router();
const deliveryController = require('../controllers/delivery.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const { uploadSingle } = require('../middlewares/upload.middleware');
const { ROLES } = require('../constants');

// Lista de entregas y consulta por ID
router.get('/', authenticate, authorize(ROLES.ADMIN, ROLES.EDITOR, ROLES.COURIER), deliveryController.getAll);
router.get('/:id', authenticate, deliveryController.getById);
router.get('/order/:orderId', authenticate, deliveryController.getByOrderId);

// Comprobantes de entrega / remitos firmados (Módulo 7)
router.post('/:id/receipt', authenticate, authorize(ROLES.ADMIN, ROLES.EDITOR, ROLES.COURIER), uploadSingle('receipt'), deliveryController.uploadReceipt);
router.get('/:id/receipts', authenticate, deliveryController.getReceipts);

// Creación y actualización de entregas
router.post('/', authenticate, authorize(ROLES.ADMIN, ROLES.EDITOR), deliveryController.create);
router.patch('/:id/courier', authenticate, authorize(ROLES.ADMIN, ROLES.EDITOR), deliveryController.assignCourier);
router.patch('/:id/status', authenticate, authorize(ROLES.ADMIN, ROLES.EDITOR, ROLES.COURIER), deliveryController.updateStatus);

module.exports = router;
