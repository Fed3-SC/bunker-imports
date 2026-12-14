'use strict';

const express = require('express');
const router = express.Router();
const orderController = require('../controllers/order.controller');
const { authenticate, authorize, optionalAuth } = require('../middlewares/auth.middleware');
const { uploadSingle } = require('../middlewares/upload.middleware');
const { sensitiveLimiter } = require('../middlewares/rate-limit.middleware');
const { ROLES } = require('../constants');

// Checkout: compra como invitado o con usuario autenticado
router.post('/', sensitiveLimiter, optionalAuth, orderController.create);

// Seguimiento por código de pedido (datos completos solo para el dueño o el personal)
router.get('/code/:code', optionalAuth, orderController.getByCode);

// Comprobante de pago
router.post('/:id/receipt', sensitiveLimiter, optionalAuth, uploadSingle('receipt', 'receipts'), orderController.uploadReceipt);
router.get('/:id/receipts', authenticate, orderController.getReceipts);

// Mis pedidos (usuario logueado)
router.get('/my-orders', authenticate, orderController.getMyOrders);

// Panel de administración de pedidos
router.get('/', authenticate, authorize(ROLES.ADMIN, ROLES.EDITOR), orderController.getAll);
router.get('/:id', authenticate, orderController.getById);
router.patch('/:id/status', authenticate, authorize(ROLES.ADMIN, ROLES.EDITOR), orderController.updateStatus);

module.exports = router;
