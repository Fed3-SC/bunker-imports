'use strict';

const config = require('../config/env.config');
const { authenticate, authorize } = require('./auth.middleware');
const { ROLES } = require('../constants');

// Mocks y logger: libres en desarrollo y test, solo ADMIN en producción.
// Se evalúa en cada request para poder probar los dos modos.
function internalOnly(req, res, next) {
  if (!config.isProduction) {
    return next();
  }
  return authenticate(req, res, (authErr) => {
    if (authErr) return next(authErr);
    return authorize(ROLES.ADMIN)(req, res, next);
  });
}

module.exports = { internalOnly };
