'use strict';

const { buildHealthStatus } = require('../services/health.service');

const healthController = {
  check(req, res) {
    const { httpStatus, body } = buildHealthStatus();
    res.set('Cache-Control', 'no-store');
    res.status(httpStatus).json(body);
  }
};

module.exports = healthController;
