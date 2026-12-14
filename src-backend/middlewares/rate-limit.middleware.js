'use strict';

const { rateLimit } = require('express-rate-limit');
const config = require('../config/env.config');
const CustomError = require('../errors/CustomError');
const logger = require('../logger/logger');

// Al superar el límite responde con el formato de error de la API
function createRateLimiter({ name, windowMs = config.rateLimit.windowMs, limit, skipSuccessfulRequests = false, skip }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests,
    skip,
    identifier: name,
    handler: (req, res, next) => {
      logger.warning(`Rate limit "${name}" excedido: ${req.method} ${req.originalUrl.split('?')[0]} desde ${req.ip}`);
      next(new CustomError('TOO_MANY_REQUESTS'));
    }
  });
}

// Docker consulta /api/health todo el tiempo
const EXEMPT_PATHS = ['/health', '/docs'];

const apiLimiter = createRateLimiter({
  name: 'api',
  limit: config.rateLimit.max,
  skip: (req) => EXEMPT_PATHS.some(p => req.path === p || req.path.startsWith(`${p}/`))
});

// Cuenta solo los intentos fallidos
const loginLimiter = createRateLimiter({
  name: 'login',
  limit: config.rateLimit.authMax,
  skipSuccessfulRequests: true
});

const registerLimiter = createRateLimiter({
  name: 'register',
  limit: config.rateLimit.authMax
});

// Pedidos y carga de archivos
const sensitiveLimiter = createRateLimiter({
  name: 'sensitive',
  limit: config.rateLimit.sensitiveMax
});

// Mocks y logger
const internalLimiter = createRateLimiter({
  name: 'internal',
  windowMs: 60 * 1000,
  limit: config.rateLimit.internalMax
});

module.exports = {
  createRateLimiter,
  apiLimiter,
  loginLimiter,
  registerLimiter,
  sensitiveLimiter,
  internalLimiter
};
