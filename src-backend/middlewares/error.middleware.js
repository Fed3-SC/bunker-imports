'use strict';

const config = require('../config/env.config');
const logger = require('../logger/logger');
const CustomError = require('../errors/CustomError');
const ERROR_DICTIONARY = require('../errors/error.dictionary');
const { cleanupRequestFiles } = require('./upload.middleware');

const MONGO_CONNECTION_ERRORS = new Set([
  'MongoNetworkError',
  'MongoServerSelectionError',
  'MongooseServerSelectionError',
  'MongoNotConnectedError',
  'MongoTopologyClosedError'
]);

const MULTER_CODES = {
  LIMIT_FILE_SIZE: 'FILE_TOO_LARGE',
  LIMIT_UNEXPECTED_FILE: 'INVALID_FIELD_NAME',
  LIMIT_FILE_COUNT: 'INVALID_FIELD_NAME'
};

function fromDictionary(key, overrides = {}) {
  const entry = ERROR_DICTIONARY[key];
  return {
    statusCode: overrides.statusCode || entry.status,
    code: entry.code,
    message: overrides.message || entry.message,
    details: overrides.details || null
  };
}

// Convierte cualquier error al formato { status, code, message, details }
function normalizeError(err) {
  if (err instanceof CustomError) {
    return { statusCode: err.statusCode, code: err.code, message: err.message, details: err.details || null };
  }

  // Mongoose: validación de schema
  if (err.name === 'ValidationError' && err.errors) {
    const details = Object.values(err.errors).map(e => ({ field: e.path, message: e.message }));
    return fromDictionary('VALIDATION_ERROR', {
      message: details.map(d => d.message).join('. '),
      details
    });
  }

  // Mongoose: ID con formato inválido
  if (err.name === 'CastError') {
    return fromDictionary('INVALID_ID', { message: `Identificador inválido en el campo "${err.path}".` });
  }

  // MongoDB: clave única duplicada
  if (err.code === 11000) {
    const fields = Object.keys(err.keyPattern || err.keyValue || {});
    if (fields.includes('email')) {
      return fromDictionary('EMAIL_ALREADY_EXISTS');
    }
    return fromDictionary('DUPLICATE_KEY', {
      message: `Ya existe un registro con el mismo valor en: ${fields.join(', ') || 'campo único'}.`,
      details: fields
    });
  }

  // MongoDB: problemas de conexión
  if (MONGO_CONNECTION_ERRORS.has(err.name)) {
    return fromDictionary('DATABASE_UNAVAILABLE');
  }

  // JWT
  if (err.name === 'TokenExpiredError') return fromDictionary('TOKEN_EXPIRED');
  if (err.name === 'JsonWebTokenError' || err.name === 'NotBeforeError') {
    return fromDictionary('UNAUTHORIZED', { message: 'Token de autenticación inválido.' });
  }

  // Multer
  if (err.name === 'MulterError') {
    const key = MULTER_CODES[err.code] || 'UPLOAD_ERROR';
    return fromDictionary(key);
  }

  // body-parser (express.json / urlencoded)
  if (err.type === 'entity.parse.failed') return fromDictionary('INVALID_JSON');
  if (err.type === 'entity.too.large') return fromDictionary('PAYLOAD_TOO_LARGE');

  // Error inesperado
  return fromDictionary('INTERNAL_SERVER_ERROR');
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  // Si la solicitud ya había guardado un archivo, se elimina para no dejar huérfanos
  cleanupRequestFiles(req);

  const { statusCode, code, message, details } = normalizeError(err);
  const route = `${req.method} ${req.originalUrl.split('?')[0]}`;

  if (statusCode >= 500) {
    logger.error(`[${route}] ${statusCode} ${code} - ${err.message}`, { stack: err.stack });
  } else {
    logger.warning(`[${route}] ${statusCode} ${code} - ${message}`);
  }

  const response = { status: 'error', code, message };

  if (details) {
    response.details = details;
  }

  if (config.isDev && statusCode >= 500 && err.stack) {
    response.stack = err.stack;
  }

  return res.status(statusCode).json(response);
}

module.exports = errorHandler;
module.exports.normalizeError = normalizeError;
