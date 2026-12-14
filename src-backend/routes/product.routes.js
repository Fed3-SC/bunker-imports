'use strict';

const express = require('express');
const router = express.Router();
const productController = require('../controllers/product.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const { ROLES } = require('../constants');

// Catálogo público (paginado, sin costPrice ni productos inactivos)
router.get('/', productController.getAll);
router.get('/slug/:slug', productController.getBySlug);

// Listado administrativo (debe ir antes de /:id)
router.get('/admin', authenticate, authorize(ROLES.ADMIN, ROLES.EDITOR), productController.getAllAdmin);

// Detalle público
router.get('/:id', productController.getById);

// Gestión protegida del catálogo e inventario
router.post('/', authenticate, authorize(ROLES.ADMIN, ROLES.EDITOR), productController.create);
router.put('/:id', authenticate, authorize(ROLES.ADMIN, ROLES.EDITOR), productController.update);
router.patch('/:id/stock', authenticate, authorize(ROLES.ADMIN, ROLES.EDITOR), productController.updateStock);
router.delete('/:id', authenticate, authorize(ROLES.ADMIN), productController.remove);

module.exports = router;
