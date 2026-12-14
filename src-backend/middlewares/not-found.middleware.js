'use strict';

const logger = require('../logger/logger');

function notFoundHandler(req, res) {
  const route = `${req.method} ${req.originalUrl.split('?')[0]}`;
  logger.warning(`Ruta inexistente solicitada: ${route}`);

  res.status(404).json({
    status: 'error',
    code: 'NOT_FOUND',
    message: `La ruta solicitada ${route} no existe en este servidor.`
  });
}

module.exports = notFoundHandler;
