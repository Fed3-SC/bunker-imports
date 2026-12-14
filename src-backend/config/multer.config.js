'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const config = require('./env.config');
const CustomError = require('../errors/CustomError');

// En los tests UPLOADS_DIR apunta a una carpeta temporal
const UPLOADS_ROOT = config.uploadsDir;

const CATEGORY_DIRS = {
  users: path.join(UPLOADS_ROOT, 'users'),
  licenses: path.join(UPLOADS_ROOT, 'licenses'),
  'delivery-receipts': path.join(UPLOADS_ROOT, 'delivery-receipts'),
  receipts: path.join(UPLOADS_ROOT, 'receipts')
};

function ensureDirectories() {
  Object.values(CATEGORY_DIRS).forEach(dir => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  });
}

ensureDirectories();

// La extensión y el MIME declarado tienen que coincidir. Después de guardar
// el archivo también se revisa su contenido (hasValidSignature).
const EXTENSION_MIME_MAP = Object.freeze({
  '.jpg': ['image/jpeg', 'image/jpg', 'image/pjpeg'],
  '.jpeg': ['image/jpeg', 'image/jpg', 'image/pjpeg'],
  '.png': ['image/png'],
  '.webp': ['image/webp'],
  '.pdf': ['application/pdf']
});

const ALLOWED_EXTENSIONS = Object.keys(EXTENSION_MIME_MAP);

const MAX_FILE_SIZE = config.maxFileSizeBytes;

// Las licencias de conducir se guardan en su propia carpeta
function resolveDestination(req, category) {
  const docType = (req.body && typeof req.body.documentType === 'string')
    ? req.body.documentType.toLowerCase()
    : '';

  if (category === 'users' && docType === 'license') {
    return CATEGORY_DIRS.licenses;
  }
  return CATEGORY_DIRS[category] || CATEGORY_DIRS.users;
}

// No se usa el nombre original para evitar path traversal y colisiones
function buildStoredFilename(category, originalName) {
  const ext = path.extname(originalName || '').toLowerCase();
  const safeExt = ALLOWED_EXTENSIONS.includes(ext) ? ext : '';
  const unique = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}`;
  return `${category}-${unique}${safeExt}`;
}

function fileFilter(req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();
  const allowedMimes = EXTENSION_MIME_MAP[ext];

  if (!allowedMimes || !allowedMimes.includes(mime)) {
    return cb(new CustomError('INVALID_FILE_TYPE'), false);
  }
  cb(null, true);
}

function createUploader(category) {
  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      try {
        const dest = resolveDestination(req, category);
        fs.mkdirSync(dest, { recursive: true });
        cb(null, dest);
      } catch (err) {
        cb(err);
      }
    },
    filename: (req, file, cb) => {
      cb(null, buildStoredFilename(category, file.originalname));
    }
  });

  return multer({
    storage,
    fileFilter,
    limits: {
      fileSize: MAX_FILE_SIZE,
      files: 1,
      fields: 5,
      fieldNameSize: 50,
      fieldSize: 1024
    }
  });
}

// Firmas binarias reconocidas
function detectFileKind(buffer) {
  if (!buffer || buffer.length < 4) return null;
  if (buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) return 'jpeg';
  if (buffer.length >= 8 && buffer.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))) return 'png';
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  if (buffer.toString('ascii', 0, 5) === '%PDF-') return 'pdf';
  return null;
}

const EXTENSION_KIND = Object.freeze({
  '.jpg': 'jpeg',
  '.jpeg': 'jpeg',
  '.png': 'png',
  '.webp': 'webp',
  '.pdf': 'pdf'
});

// Compara los primeros bytes del archivo con la extensión declarada
function hasValidSignature(filePath, originalName) {
  const expected = EXTENSION_KIND[path.extname(originalName || '').toLowerCase()];
  if (!expected) return false;

  let fd;
  try {
    fd = fs.openSync(filePath, 'r');
    const header = Buffer.alloc(12);
    const bytesRead = fs.readSync(fd, header, 0, 12, 0);
    return detectFileKind(header.slice(0, bytesRead)) === expected;
  } catch {
    return false;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

// Ruta que se guarda en la base (relativa, sin la ruta absoluta del servidor)
function toStoredPath(absolutePath) {
  return path.posix.join('uploads', path.relative(UPLOADS_ROOT, absolutePath).split(path.sep).join('/'));
}

module.exports = {
  createUploader,
  UPLOADS_ROOT,
  hasValidSignature,
  toStoredPath
};
