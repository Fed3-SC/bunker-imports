'use strict';

const config = require('./src-backend/config/env.config');
const logger = require('./src-backend/logger/logger');
const { connectDB, disconnectDB } = require('./src-backend/config/database');
const app = require('./src-backend/app');

let server = null;
let shuttingDown = false;

async function shutdown(signal, exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info(`Señal ${signal} recibida: cerrando servidor HTTP y conexiones...`);

  const forceExit = setTimeout(() => process.exit(exitCode || 1), 10000);
  forceExit.unref();

  try {
    if (server) await new Promise(resolve => server.close(resolve));
    await disconnectDB();
    logger.info('Servidor detenido de manera limpia.');
  } catch (err) {
    logger.error(`Error durante el apagado: ${err.message}`);
  } finally {
    process.exit(exitCode);
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

process.on('unhandledRejection', (reason) => {
  logger.fatal(`Promesa rechazada sin manejar: ${reason instanceof Error ? reason.stack : reason}`);
});

process.on('uncaughtException', (err) => {
  logger.fatal(`Excepción no capturada: ${err.stack || err.message}`);
  shutdown('uncaughtException', 1);
});

async function startServer() {
  try {
    if (config.jwtSecretLooksLikePlaceholder) {
      logger.warning('JWT_SECRET conserva el valor de ejemplo de .env.example: reemplazalo por una clave aleatoria.');
    }

    await connectDB();

    server = app.listen(config.port, () => {
      logger.info(`BUNKER IMPORTS backend activo en modo ${config.nodeEnv} — puerto ${config.port}`);
      logger.info(`Health check: http://localhost:${config.port}/api/health`);
      logger.info(`Swagger:      http://localhost:${config.port}/api/docs`);
      logger.info(`Tienda:       http://localhost:${config.port}/`);
      logger.info(`Panel admin:  http://localhost:${config.port}/admin/index.html`);
    });
  } catch (error) {
    logger.fatal(`Fallo fatal al iniciar el servidor: ${error.message}`);
    // También por consola: si la consola está desactivada (producción) el
    // motivo queda visible en "docker compose logs".
    console.error(`[BUNKER IMPORTS] No se pudo iniciar el servidor: ${error.message}`);
    // Dar tiempo a que Winston escriba el archivo antes de salir
    setTimeout(() => process.exit(1), 300);
  }
}

startServer();
