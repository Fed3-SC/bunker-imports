'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const CustomError = require('../errors/CustomError');

// Directorio raíz de uploads (fuera de src-backend para persistencia)
const UPLOADS_ROOT = path.resolve(__dirname, '../../uploads');

// Subdirectorios por categoría
const CATEGORY_DIRS = {
  users: path.join(UPLOADS_ROOT, 'users'),
  licenses: path.join(UPLOADS_ROOT, 'licenses'),
  'delivery-receipts': path.join(UPLOADS_ROOT, 'delivery-receipts'),
  receipts: path.join(UPLOADS_ROOT, 'receipts')
};

// Asegurar existencia de directorios de almacenamiento
function ensureDirectories() {
  if (!fs.existsSync(UPLOADS_ROOT)) {
    fs.mkdirSync(UPLOADS_ROOT, { recursive: true });
  }
  Object.values(CATEGORY_DIRS).forEach(dir => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  });
}

ensureDirectories();

// Tipos MIME y extensiones permitidas
const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf'
];

const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.pdf'];

// Tamaño máximo: 5 MB
const MAX_FILE_SIZE = 5 * 1024 * 1024;

/**
 * Determina el directorio de destino según la ruta o el documentType
 */
function resolveDestination(req) {
  const docType = (req.body && req.body.documentType) ? req.body.documentType.toLowerCase() : '';
  const url = req.originalUrl || req.url || '';

  if (docType === 'license') {
    return CATEGORY_DIRS.licenses;
  }
  if (url.includes('/deliveries') || docType === 'delivery_receipt') {
    return CATEGORY_DIRS['delivery-receipts'];
  }
  if (url.includes('/orders') || docType === 'payment_receipt' || docType === 'receipt') {
    return CATEGORY_DIRS.receipts;
  }
  return CATEGORY_DIRS.users;
}

// Configuración de almacenamiento en disco con nombres únicos
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    try {
      const dest = resolveDestination(req);
      if (!fs.existsSync(dest)) {
        fs.mkdirSync(dest, { recursive: true });
      }
      cb(null, dest);
    } catch (err) {
      cb(err);
    }
  },
  filename: (req, file, cb) => {
    try {
      const ext = path.extname(file.originalname).toLowerCase();
      const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
      const prefix = (req.body && req.body.documentType) ? req.body.documentType : 'doc';
      const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '_');
      cb(null, `${cleanPrefix}-${uniqueSuffix}${ext}`);
    } catch (err) {
      cb(err);
    }
  }
});

// Filtro de validación de tipo de archivo
function fileFilter(req, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  const mime = file.mimetype.toLowerCase();

  const isValidMime = ALLOWED_MIME_TYPES.includes(mime);
  const isValidExt = ALLOWED_EXTENSIONS.includes(ext);

  if (!isValidMime || !isValidExt) {
    const error = new CustomError('INVALID_FILE_TYPE');
    return cb(error, false);
  }

  cb(null, true);
}

// Instancia base de Multer
const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE
  },
  fileFilter
});

module.exports = {
  upload,
  UPLOADS_ROOT,
  CATEGORY_DIRS,
  MAX_FILE_SIZE,
  ALLOWED_MIME_TYPES,
  ALLOWED_EXTENSIONS,
  ensureDirectories
};

