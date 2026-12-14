'use strict';

const { connectDB, disconnectDB } = require('../config/database');
const runSeed = require('./seed-runner');
const logger = require('../logger/logger');

// Carga el catálogo de la tienda en la base configurada en MONGO_URI.
// En producción solo carga productos (sin usuarios de demostración).
async function seed() {
  try {
    await connectDB();
    const result = await runSeed();
    logger.info(`Seed finalizado: ${result.inserted} productos insertados, ${result.updated} actualizados.`);
    console.log(`Seed finalizado: ${result.inserted} productos insertados, ${result.updated} actualizados.`);
    await disconnectDB();
    process.exit(0);
  } catch (error) {
    logger.error(`Error durante la ejecución del seed: ${error.message}`);
    console.error(`Error durante la ejecución del seed: ${error.message}`);
    process.exit(1);
  }
}

seed();
