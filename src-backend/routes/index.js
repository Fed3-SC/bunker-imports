'use strict';

const express = require('express');
const router = express.Router();

const userRoutes = require('./user.routes');
const productRoutes = require('./product.routes');
const orderRoutes = require('./order.routes');
const deliveryRoutes = require('./delivery.routes');
const mockRoutes = require('./mock.routes');
const loggerRoutes = require('./logger.routes');
const healthRoutes = require('./health.routes');

// Registro único de módulos: se usa para montar las rutas y para verificar
// en los tests que la documentación Swagger coincide con las rutas reales.
const ROUTE_MODULES = [
  { prefix: '/health', router: healthRoutes },
  { prefix: '/users', router: userRoutes },
  { prefix: '/products', router: productRoutes },
  { prefix: '/orders', router: orderRoutes },
  { prefix: '/deliveries', router: deliveryRoutes },
  { prefix: '/mocks', router: mockRoutes },
  { prefix: '/logger', router: loggerRoutes }
];

ROUTE_MODULES.forEach(({ prefix, router: moduleRouter }) => router.use(prefix, moduleRouter));

module.exports = router;
module.exports.ROUTE_MODULES = ROUTE_MODULES;
