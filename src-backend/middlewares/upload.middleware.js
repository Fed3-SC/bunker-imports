'use strict';

const fs = require('fs');
const multer = require('multer');
const { upload } = require('../config/multer.config');
const CustomError = require('../errors/CustomError');
const logger = require('../logger/logger');

/**
 * Middleware para procesar la carga de un archivo único
 * Admite campos comunes: 'document', 'receipt', 'file' o el especificado
 */
function uploadSingle(expectedField = 'document') {
  return (req, res, next) => {
    // Aceptamos el campo esperado o alternativos estándar
    const allowedFields = Array.from(new Set([expectedField, 'document', 'receipt', 'file']));
    const multerFields = allowedFields.map(name => ({ name, maxCount: 1 }));

    const uploadHandler = upload.fields(multerFields);

    uploadHandler(req, res, (err) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            logger.warning(`Intento de carga que supera el tamaño máximo permitido: ${err.message}`);
            return next(new CustomError('FILE_TOO_LARGE'));
          }
          if (err.code === 'LIMIT_UNEXPECTED_FILE') {
            logger.warning(`Campo de archivo inesperado en carga: ${err.field}`);
            return next(new CustomError('INVALID_FIELD_NAME'));
          }
          logger.error(`Error de Multer al cargar archivo: ${err.message}`);
          return next(new CustomError('UPLOAD_ERROR', `Error en la carga: ${err.message}`));
        }

        // Error proveniente de fileFilter (ej: INVALID_FILE_TYPE)
        if (err instanceof CustomError) {
          logger.warning(`Archivo rechazado por filtro de seguridad: ${err.message}`);
          return next(err);
        }

        logger.error(`Error inesperado al subir archivo: ${err.message}`);
        return next(new CustomError('UPLOAD_ERROR', err.message));
      }

      // Consolidar el archivo encontrado en req.file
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

      req.file = uploadedFile;
      next();
    });
  };
}

/**
 * Función utilitaria para eliminar un archivo si ocurre un error posterior
 */
function cleanupFile(filePath) {
  if (filePath && fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
    } catch (err) {
      logger.error(`No se pudo eliminar archivo huérfano ${filePath}: ${err.message}`);
    }
  }
}

module.exports = {
  uploadSingle,
  cleanupFile
};

