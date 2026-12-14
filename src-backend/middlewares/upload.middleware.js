'use strict';

const fs = require('fs');
const multer = require('multer');
const { createUploader, hasValidSignature } = require('../config/multer.config');
const CustomError = require('../errors/CustomError');
const logger = require('../logger/logger');

// Borra el archivo si la operación falla después de que Multer lo guardó
function cleanupFile(filePath) {
  if (filePath && fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
    } catch (err) {
      logger.error(`No se pudo eliminar archivo huérfano ${filePath}: ${err.message}`);
    }
  }
}

function cleanupRequestFiles(req) {
  if (!req) return;
  if (req.file && req.file.path) cleanupFile(req.file.path);
  if (req.files && typeof req.files === 'object') {
    Object.values(req.files).flat().forEach(f => f && f.path && cleanupFile(f.path));
  }
}

// Un archivo por request en el campo expectedField (también se acepta "file")
function uploadSingle(expectedField = 'document', category = 'users') {
  const uploader = createUploader(category);
  const allowedFields = Array.from(new Set([expectedField, 'file']));
  const handler = uploader.fields(allowedFields.map(name => ({ name, maxCount: 1 })));

  return (req, res, next) => {
    handler(req, res, (err) => {
      if (err) {
        cleanupRequestFiles(req);

        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            logger.warning(`Archivo rechazado por superar el tamaño máximo (${req.originalUrl})`);
            return next(new CustomError('FILE_TOO_LARGE'));
          }
          if (err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT') {
            logger.warning(`Campo de archivo no permitido en ${req.originalUrl}: ${err.field || ''}`);
            return next(new CustomError('INVALID_FIELD_NAME', `El campo de archivo debe llamarse "${expectedField}" y se admite un único archivo.`));
          }
          logger.error(`Error de Multer al cargar archivo: ${err.message}`);
          return next(new CustomError('UPLOAD_ERROR'));
        }

        if (err instanceof CustomError) {
          logger.warning(`Archivo rechazado por el filtro de seguridad: ${err.message}`);
          return next(err);
        }

        logger.error(`Error inesperado al subir archivo: ${err.message}`);
        return next(new CustomError('UPLOAD_ERROR'));
      }

      let uploadedFile = null;
      if (req.files) {
        for (const fieldName of allowedFields) {
          if (req.files[fieldName] && req.files[fieldName][0]) {
            uploadedFile = req.files[fieldName][0];
            break;
          }
        }
      }

      if (!uploadedFile) {
        return next(new CustomError('FILE_REQUIRED'));
      }

      // El MIME lo manda el cliente: se revisa el contenido real
      if (!hasValidSignature(uploadedFile.path, uploadedFile.originalname)) {
        cleanupRequestFiles(req);
        logger.warning(`Contenido de archivo no coincide con su extensión: ${uploadedFile.originalname}`);
        return next(new CustomError('INVALID_FILE_TYPE', 'El contenido del archivo no corresponde a una imagen (JPG, PNG, WEBP) o PDF válido.'));
      }

      req.file = uploadedFile;
      req.files = undefined;
      next();
    });
  };
}

module.exports = {
  uploadSingle,
  cleanupFile,
  cleanupRequestFiles
};
