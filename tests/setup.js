'use strict';

const fs = require('fs');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const config = require('../src-backend/config/env.config');
const { assertSafeTestDatabase, maskUri } = require('../src-backend/config/database');
const User = require('../src-backend/models/user.model');
const { ROLES } = require('../src-backend/constants');
const { UPLOADS_ROOT } = require('../src-backend/config/multer.config');

let mongoServer = null;

// Usa MONGO_URI_TEST si es una base de test válida y responde; si no, MongoDB en memoria
async function connectTestDatabase() {
  if (config.mongoTestUri) {
    try {
      assertSafeTestDatabase(config.mongoTestUri, config.mongoUri);
      await mongoose.connect(config.mongoTestUri, { serverSelectionTimeoutMS: 3000 });
      console.log(`      [tests] Base de datos de testing: ${maskUri(config.mongoTestUri)}`);
      return;
    } catch (err) {
      if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
      console.warn(`      [tests] MONGO_URI_TEST no utilizable (${err.message}). Se usa MongoDB en memoria.`);
    }
  }
  const { MongoMemoryServer } = require('mongodb-memory-server');
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri('bunker_imports_test'));
  console.log('      [tests] Base de datos de testing: MongoDB en memoria (bunker_imports_test)');
}

async function clearCollections() {
  const dbName = mongoose.connection.name || '';
  // Nunca vaciar una base que no sea de test
  if (!/test/i.test(dbName)) {
    throw new Error(`Se abortó la limpieza: la base "${dbName}" no es de testing.`);
  }
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
}

function removeTestUploads() {
  // UPLOADS_ROOT apunta a una carpeta temporal propia de la suite (tests/env.js)
  if (UPLOADS_ROOT.includes('bunker-imports-test-uploads') && fs.existsSync(UPLOADS_ROOT)) {
    fs.rmSync(UPLOADS_ROOT, { recursive: true, force: true });
  }
}

before(async function () {
  this.timeout(60000);
  await connectTestDatabase();
  await clearCollections();
  // Índices únicos (email, sku, orderCode) creados antes de las pruebas
  await Promise.all(Object.values(mongoose.models).map(m => m.syncIndexes()));
});

afterEach(async function () {
  // Cada test arranca con la base vacía
  if (mongoose.connection.readyState === 1) {
    await clearCollections();
  }
});

after(async function () {
  this.timeout(20000);
  if (mongoose.connection.readyState === 1) {
    await clearCollections();
    await mongoose.disconnect();
  }
  if (mongoServer) await mongoServer.stop();
  removeTestUploads();
});

let userCounter = 0;

function createTestToken(user) {
  return jwt.sign({ id: user._id || user.id, role: user.role || ROLES.USER }, config.jwtSecret, { expiresIn: '1h' });
}

async function createAndAuthUser(role = ROLES.USER, overrides = {}) {
  userCounter += 1;
  const email = overrides.email || `test.${role.toLowerCase()}.${Date.now()}.${userCounter}@bunkerimports.test`;
  const user = await User.create({
    name: 'Usuario',
    lastName: 'Test',
    password: 'Password123!',
    role,
    status: 'active',
    ...overrides,
    email
  });
  return { user, token: createTestToken(user) };
}

module.exports = {
  createTestToken,
  createAndAuthUser
};
