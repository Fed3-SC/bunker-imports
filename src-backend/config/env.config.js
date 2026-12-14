'use strict';

const path = require('path');
const crypto = require('crypto');
const dotenv = require('dotenv');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..');

// En Docker no hay .env: las variables llegan desde docker-compose
dotenv.config({ path: path.join(PROJECT_ROOT, '.env'), quiet: true });

const VALID_ENVS = ['development', 'production', 'test'];

class ConfigError extends Error {
  constructor(problems) {
    super(`Configuración inválida: ${problems.join(' | ')}`);
    this.name = 'ConfigError';
    this.problems = problems;
  }
}

function toInt(value, fallback) {
  const n = parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

function toBool(value, fallback) {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'si', 'sí'].includes(String(value).toLowerCase());
}

// "false" como texto haría que Express lo tome como una IP
function parseTrustProxy(value) {
  if (value === undefined || value === null) return false;
  const raw = String(value).trim();
  if (raw === '' || ['false', '0', 'no'].includes(raw.toLowerCase())) return false;
  if (raw.toLowerCase() === 'true') return true;
  if (/^\d+$/.test(raw)) return Number(raw);
  return raw;
}

// Recibe las variables por parámetro para poder testearla.
// MONGODB_URI y MONGODB_TEST_URI se aceptan como nombres anteriores.
function loadConfig(env = process.env) {
  const problems = [];
  const nodeEnv = env.NODE_ENV || 'development';

  if (!VALID_ENVS.includes(nodeEnv)) {
    problems.push(`NODE_ENV debe ser uno de: ${VALID_ENVS.join(', ')} (recibido "${nodeEnv}")`);
  }

  const isTest = nodeEnv === 'test';
  const isProduction = nodeEnv === 'production';
  const isDev = nodeEnv === 'development';

  const port = toInt(env.PORT, 5000);
  if (port <= 0 || port > 65535) problems.push('PORT debe ser un número entre 1 y 65535');

  let mongoUri = env.MONGO_URI || env.MONGODB_URI || '';
  const mongoTestUri = env.MONGO_URI_TEST || env.MONGODB_TEST_URI || '';

  if (!mongoUri) {
    if (isProduction) {
      problems.push('MONGO_URI es obligatoria en producción');
    } else {
      mongoUri = 'mongodb://127.0.0.1:27017/bunker_imports';
    }
  }

  let jwtSecret = env.JWT_SECRET || '';
  if (!jwtSecret) {
    if (isTest) {
      // Clave aleatoria efímera: los tests no dependen de secretos reales
      jwtSecret = crypto.randomBytes(32).toString('hex');
    } else {
      problems.push('JWT_SECRET es obligatoria');
    }
  } else if (isProduction && jwtSecret.length < 32) {
    problems.push('JWT_SECRET debe tener al menos 32 caracteres en producción');
  }

  const corsRaw = env.CORS_ORIGIN || '*';
  const corsOrigin = corsRaw === '*'
    ? '*'
    : corsRaw.split(',').map(o => o.trim()).filter(Boolean);

  const maxFileSizeMb = toInt(env.MAX_FILE_SIZE_MB, 5);
  if (maxFileSizeMb <= 0 || maxFileSizeMb > 5) {
    problems.push('MAX_FILE_SIZE_MB debe estar entre 1 y 5');
  }

  if (problems.length > 0) {
    throw new ConfigError(problems);
  }

  // En tests los límites son altos; el rate limiter se prueba aparte
  const rateDefaults = isTest
    ? { max: 10000, auth: 10000, sensitive: 10000, internal: 10000 }
    : { max: 300, auth: 10, sensitive: 30, internal: 30 };

  return {
    projectRoot: PROJECT_ROOT,
    nodeEnv,
    isDev,
    isTest,
    isProd: isProduction,
    isProduction,
    port,
    mongoUri,
    mongoTestUri,
    mongoMemoryFallback: isDev && toBool(env.MONGO_MEMORY_FALLBACK, true),
    jwtSecret,
    jwtExpiresIn: env.JWT_EXPIRES_IN || '8h',
    jwtSecretLooksLikePlaceholder: /^CAMBIAR/i.test(jwtSecret),
    logLevel: env.LOG_LEVEL || (isDev ? 'debug' : 'info'),
    logDir: path.resolve(PROJECT_ROOT, env.LOG_DIR || 'logs'),
    logToConsole: isDev || toBool(env.LOG_CONSOLE, false),
    uploadsDir: path.resolve(PROJECT_ROOT, env.UPLOADS_DIR || 'uploads'),
    maxFileSizeBytes: maxFileSizeMb * 1024 * 1024,
    corsOrigin,
    trustProxy: parseTrustProxy(env.TRUST_PROXY),
    rateLimit: {
      windowMs: toInt(env.RATE_LIMIT_WINDOW_MINUTES, 15) * 60 * 1000,
      max: toInt(env.RATE_LIMIT_MAX, rateDefaults.max),
      authMax: toInt(env.RATE_LIMIT_AUTH_MAX, rateDefaults.auth),
      sensitiveMax: toInt(env.RATE_LIMIT_SENSITIVE_MAX, rateDefaults.sensitive),
      internalMax: toInt(env.RATE_LIMIT_INTERNAL_MAX, rateDefaults.internal)
    },
    transferDiscountPercent: toInt(env.TRANSFER_DISCOUNT_PERCENT, 10),
    freeShippingThreshold: toInt(env.FREE_SHIPPING_THRESHOLD, 80000),
    admin: {
      name: env.ADMIN_INITIAL_NAME || 'Admin Bunker',
      email: env.ADMIN_INITIAL_EMAIL || 'admin@bunkerimports.com',
      password: env.ADMIN_INITIAL_PASSWORD || ''
    }
  };
}

let config;
try {
  config = loadConfig(process.env);
} catch (error) {
  if (error instanceof ConfigError) {
    // Se usa console porque el logger depende de esta configuración
    console.error('[CONFIG] No se puede iniciar BUNKER IMPORTS:');
    error.problems.forEach(p => console.error(`[CONFIG]  - ${p}`));
    console.error('[CONFIG] Copiá .env.example como .env y completá los valores.');
    process.exit(1);
  }
  throw error;
}

module.exports = config;
module.exports.loadConfig = loadConfig;
module.exports.ConfigError = ConfigError;
