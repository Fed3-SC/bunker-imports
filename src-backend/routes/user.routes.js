'use strict';

const express = require('express');
const router = express.Router();
const userController = require('../controllers/user.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const { uploadSingle } = require('../middlewares/upload.middleware');
const { loginLimiter, registerLimiter, sensitiveLimiter } = require('../middlewares/rate-limit.middleware');
const { ROLES } = require('../constants');

// Autenticación (con límite de intentos)
router.post('/register', registerLimiter, userController.register);
router.post('/login', loginLimiter, userController.login);

// Usuario actual
router.get('/me', authenticate, userController.getCurrentUser);

// Documentos (el propio usuario o el personal)
router.post('/:id/documents', authenticate, sensitiveLimiter, uploadSingle('document', 'users'), userController.uploadDocument);
router.get('/:id/documents', authenticate, userController.getDocuments);

// Administración de usuarios
router.get('/couriers', authenticate, authorize(ROLES.ADMIN, ROLES.EDITOR), userController.getCouriers);
router.get('/', authenticate, authorize(ROLES.ADMIN, ROLES.EDITOR), userController.getAll);
router.get('/:id', authenticate, userController.getById);
router.put('/:id', authenticate, userController.update);
router.delete('/:id', authenticate, authorize(ROLES.ADMIN), userController.remove);

module.exports = router;
