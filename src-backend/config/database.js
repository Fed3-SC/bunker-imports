'use strict';

const mongoose = require('mongoose');
const config = require('./env.config');
const logger = require('../logger/logger');

let memoryServerInstance = null;

const MAX_ATTEMPTS = 5;
const RETRY_DELAY_MS = 3000;

function maskUri(uri) {
  return String(uri).replace(/\/\/[^@/]*@/, '//<credenciales>@');
}

function getDatabaseName(uri) {
  const match = String(uri).match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]*)/);
  return match ? decodeURIComponent(match[1]) : '';
}

// La base de test tiene que tener "test" en el nombre y no ser la principal
function assertSafeTestDatabase(testUri, mainUri) {
  const testDb = getDatabaseName(testUri);
  if (!testDb) {
    throw new Error('MONGO_URI_TEST debe indicar el nombre de la base (ej. mongodb://localhost:27017/bunker_imports_test).');
  }
  if (!/test/i.test(testDb)) {
    throw new Error(`La base de tests "${testDb}" debe contener la palabra "test" en su nombre.`);
  }
  if (mainUri) {
    const sameHost = String(testUri).split('/')[2] === String(mainUri).split('/')[2];
    const mainDb = getDatabaseName(mainUri) || 'test';
    if (sameHost && mainDb === testDb) {
      throw new Error('MONGO_URI_TEST no puede apuntar a la misma base que MONGO_URI.');
    }
  }
  return testDb;
}

function connectionOptions(uri) {
  const options = { serverSelectionTimeoutMS: 5000 };
  // Si la URI no indica base, se usa "bunker_imports" (y no "test", el default del driver)
  if (!getDatabaseName(uri)) options.dbName = 'bunker_imports';
  return options;
}

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function connectWithRetry(uri, attempts) {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      await mongoose.connect(uri, connectionOptions(uri));
      logger.info(`MongoDB conectado: ${maskUri(uri)} (base: ${mongoose.connection.name})`);
      return;
    } catch (error) {
      logger.warning(`Intento ${attempt}/${attempts} de conexión a MongoDB fallido: ${error.message}`);
      if (attempt === attempts) throw error;
      await sleep(RETRY_DELAY_MS);
    }
  }
}

async function startMemoryServer() {
  const { MongoMemoryServer } = require('mongodb-memory-server');
  memoryServerInstance = await MongoMemoryServer.create();
  const memUri = memoryServerInstance.getUri('bunker_imports');
  await mongoose.connect(memUri);
  logger.info('MongoDB en memoria iniciado para desarrollo (los datos se pierden al detener el servidor).');

  // Catálogo inicial para que la tienda tenga productos
  const Product = require('../models/product.model');
  if (await Product.countDocuments() === 0) {
    const runSeed = require('../scripts/seed-runner');
    await runSeed();
  }
}

async function connectDB() {
  const uri = config.mongoUri;

  try {
    // En desarrollo con fallback se intenta una sola vez para no demorar el arranque
    await connectWithRetry(uri, config.mongoMemoryFallback ? 1 : MAX_ATTEMPTS);
  } catch (error) {
    if (!config.mongoMemoryFallback) {
      logger.fatal(`No se pudo conectar a MongoDB (${maskUri(uri)}): ${error.message}`);
      throw error;
    }
    logger.warning(`MongoDB no disponible en ${maskUri(uri)}. Se usará una instancia en memoria (MONGO_MEMORY_FALLBACK=true).`);
    await startMemoryServer();
  }
}

async function disconnectDB() {
  await mongoose.connection.close();
  if (memoryServerInstance) {
    await memoryServerInstance.stop();
    memoryServerInstance = null;
  }
}

mongoose.connection.on('disconnected', () => {
  if (!config.isTest) logger.warning('MongoDB desconectado');
});

mongoose.connection.on('error', (err) => {
  logger.error(`Error de MongoDB: ${err.message}`);
});

module.exports = connectDB;
module.exports.connectDB = connectDB;
module.exports.disconnectDB = disconnectDB;
module.exports.getDatabaseName = getDatabaseName;
module.exports.assertSafeTestDatabase = assertSafeTestDatabase;
module.exports.maskUri = maskUri;
