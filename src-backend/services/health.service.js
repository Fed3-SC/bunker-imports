'use strict';

const mongoose = require('mongoose');
const config = require('../config/env.config');

const DB_STATES = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' };

// Responde 503 si MongoDB no está conectado (lo usa el healthcheck de Docker)
function buildHealthStatus(readyState = mongoose.connection.readyState) {
  const uptimeSeconds = Math.floor(process.uptime());
  const database = DB_STATES[readyState] || 'unknown';
  const healthy = readyState === 1;

  return {
    httpStatus: healthy ? 200 : 503,
    body: {
      status: healthy ? 'success' : 'error',
      message: healthy ? 'Bunker Imports API operativa' : 'Bunker Imports API sin conexión a la base de datos',
      environment: config.nodeEnv,
      database,
      uptime: `${uptimeSeconds}s`,
      uptimeSeconds,
      timestamp: new Date().toISOString()
    }
  };
}

module.exports = { buildHealthStatus };
