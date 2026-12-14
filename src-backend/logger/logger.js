'use strict';

const fs = require('fs');
const path = require('path');
const winston = require('winston');
const config = require('../config/env.config');

// Niveles personalizados (de mayor a menor severidad)
const customLevels = {
  levels: {
    fatal: 0,
    error: 1,
    warning: 2,
    info: 3,
    http: 4,
    debug: 5
  },
  colors: {
    fatal: 'red bold',
    error: 'red',
    warning: 'yellow',
    info: 'green',
    http: 'magenta',
    debug: 'white'
  }
};

winston.addColors(customLevels.colors);

// Oculta contraseñas, tokens y secretos que lleguen al log
const SENSITIVE_KEY = /pass(word)?|token|secret|authorization|jwt|cookie|api[-_]?key/i;
const REDACTED = '[REDACTADO]';

function redactValue(value, depth = 0) {
  if (depth > 5 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(v => redactValue(v, depth + 1));
  const out = {};
  for (const [key, val] of Object.entries(value)) {
    out[key] = SENSITIVE_KEY.test(key) ? REDACTED : redactValue(val, depth + 1);
  }
  return out;
}

function redactString(text) {
  if (typeof text !== 'string') return text;
  return text
    .replace(/Bearer\s+[A-Za-z0-9\-_.]+/gi, `Bearer ${REDACTED}`)
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, REDACTED)
    .replace(/((?:password|pass|token|secret)["']?\s*[:=]\s*["']?)[^\s"',}]+/gi, `$1${REDACTED}`)
    .replace(/(mongodb(?:\+srv)?:\/\/)[^@/\s]+@/gi, '$1<credenciales>@');
}

const redactFormat = winston.format((info) => {
  info.message = redactString(info.message);
  for (const key of Object.keys(info)) {
    if (key === 'level' || key === 'message' || key === 'timestamp') continue;
    if (SENSITIVE_KEY.test(key)) {
      info[key] = REDACTED;
    } else if (typeof info[key] === 'string') {
      info[key] = redactString(info[key]);
    } else {
      info[key] = redactValue(info[key]);
    }
  }
  return info;
});

// Formato de consola (solo desarrollo)
const consoleFormat = winston.format.combine(
  redactFormat(),
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.colorize({ all: true }),
  winston.format.printf(({ timestamp, level, message }) => `[${timestamp}] ${level}: ${message}`)
);

// Formato de archivos: JSON estructurado
const fileFormat = winston.format.combine(
  redactFormat(),
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  winston.format.json()
);

// Rota a los 5 MB y conserva 5 archivos
const fileTransport = (logDir, filename, level) => new winston.transports.File({
  filename: path.join(logDir, filename),
  level,
  format: fileFormat,
  maxsize: 5 * 1024 * 1024,
  maxFiles: 5,
  tailable: true
});

// development: consola + archivos. production: archivos (consola con LOG_CONSOLE).
// test: nada.
function buildTransports({ nodeEnv, logLevel, logDir, logToConsole }) {
  if (nodeEnv === 'test') {
    return [new winston.transports.Console({ silent: true })];
  }

  const transports = [
    fileTransport(logDir, 'error.log', 'error'), // error y fatal
    fileTransport(logDir, 'combined.log', logLevel)
  ];

  if (logToConsole) {
    transports.push(new winston.transports.Console({
      level: nodeEnv === 'development' ? 'debug' : logLevel,
      format: consoleFormat
    }));
  }

  return transports;
}

if (!config.isTest && !fs.existsSync(config.logDir)) {
  fs.mkdirSync(config.logDir, { recursive: true });
}

const logger = winston.createLogger({
  levels: customLevels.levels,
  level: config.logLevel,
  transports: buildTransports(config),
  exitOnError: false
});

module.exports = logger;
module.exports.buildTransports = buildTransports;
module.exports.redactString = redactString;
module.exports.redactValue = redactValue;
module.exports.levels = customLevels.levels;
