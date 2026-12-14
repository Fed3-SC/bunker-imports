'use strict';

const jwt = require('jsonwebtoken');
const config = require('../config/env.config');
const userRepository = require('../repositories/user.repository');
const CustomError = require('../errors/CustomError');
const { toStoredPath } = require('../config/multer.config');
const { isAdmin, assertSelfOrStaff } = require('../utils/access');
const { ROLES, USER_STATUS, USER_DOCUMENT_TYPES } = require('../constants');
const logger = require('../logger/logger');

// Campos que cada perfil puede modificar
const SELF_EDITABLE_FIELDS = ['name', 'lastName', 'phone', 'address'];
const ADMIN_EDITABLE_FIELDS = [...SELF_EDITABLE_FIELDS, 'email', 'role', 'status'];
const ADDRESS_FIELDS = ['street', 'city', 'province', 'postalCode'];

function pick(source, fields) {
  const out = {};
  for (const field of fields) {
    if (source[field] !== undefined) out[field] = source[field];
  }
  return out;
}

function sanitizeAddress(address) {
  if (!address || typeof address !== 'object') return undefined;
  const clean = {};
  for (const key of ADDRESS_FIELDS) {
    if (address[key] !== undefined) clean[key] = String(address[key]).trim().slice(0, 120);
  }
  return clean;
}

function generateToken(user) {
  return jwt.sign(
    { id: user._id, role: user.role },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

const userService = {
  // Registro público de clientes: siempre con rol USER
  async register(userData = {}) {
    if (userData.role && userData.role !== ROLES.USER) {
      throw new CustomError('CANNOT_SELF_ASSIGN_ADMIN');
    }

    const data = pick(userData, ['name', 'lastName', 'email', 'password', 'phone']);
    const address = sanitizeAddress(userData.address);
    if (address) data.address = address;

    if (data.password !== undefined && typeof data.password !== 'string') {
      throw new CustomError('VALIDATION_ERROR', 'La contraseña debe ser un texto.');
    }

    if (data.email) {
      const existing = await userRepository.findByEmail(data.email);
      if (existing) throw new CustomError('EMAIL_ALREADY_EXISTS');
    }

    const user = await userRepository.create({ ...data, role: ROLES.USER, status: USER_STATUS.ACTIVE });
    logger.info(`Nuevo usuario registrado: ${user._id} (${user.role})`);

    return { user, token: generateToken(user) };
  },

  async login(email, password) {
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      throw new CustomError('VALIDATION_ERROR', 'Email y contraseña son obligatorios.');
    }

    const user = await userRepository.findByEmailWithPassword(email);
    if (!user || user.status !== USER_STATUS.ACTIVE) {
      throw new CustomError('INVALID_CREDENTIALS');
    }

    const passwordOk = await user.comparePassword(password);
    if (!passwordOk) {
      logger.warning(`Intento de login fallido para el usuario ${user._id}`);
      throw new CustomError('INVALID_CREDENTIALS');
    }

    logger.info(`Login exitoso: usuario ${user._id} (${user.role})`);
    return { user, token: generateToken(user) };
  },

  async getAll(filters = {}, pagination = {}) {
    return userRepository.findAll(filters, pagination);
  },

  // Un usuario ve su propio perfil; el personal ve cualquiera
  async getById(id, actor) {
    assertSelfOrStaff(actor, id);
    const user = await userRepository.findById(id);
    if (!user) throw new CustomError('USER_NOT_FOUND');
    return user;
  },

  async update(id, data = {}, actor) {
    assertSelfOrStaff(actor, id);

    const adminActor = isAdmin(actor);
    const privileged = ['role', 'status', 'email'].filter(f => data[f] !== undefined);
    if (!adminActor && privileged.length > 0) {
      throw new CustomError('FORBIDDEN', `Solo un administrador puede modificar: ${privileged.join(', ')}.`);
    }

    const updates = pick(data, adminActor ? ADMIN_EDITABLE_FIELDS : SELF_EDITABLE_FIELDS);
    if (updates.address !== undefined) updates.address = sanitizeAddress(updates.address) || {};
    if (updates.role !== undefined && !Object.values(ROLES).includes(updates.role)) {
      throw new CustomError('VALIDATION_ERROR', `Rol inválido. Permitidos: ${Object.values(ROLES).join(', ')}.`);
    }
    if (updates.status !== undefined && !Object.values(USER_STATUS).includes(updates.status)) {
      throw new CustomError('VALIDATION_ERROR', `Estado inválido. Permitidos: ${Object.values(USER_STATUS).join(', ')}.`);
    }
    if (Object.keys(updates).length === 0) {
      throw new CustomError('VALIDATION_ERROR', `No se enviaron campos para actualizar. Editables: ${(adminActor ? ADMIN_EDITABLE_FIELDS : SELF_EDITABLE_FIELDS).join(', ')}.`);
    }

    const user = await userRepository.updateById(id, updates);
    if (!user) throw new CustomError('USER_NOT_FOUND');
    logger.info(`Usuario ${user._id} actualizado (${Object.keys(updates).join(', ')})`);
    return user;
  },

  async remove(id) {
    const user = await userRepository.deleteById(id);
    if (!user) throw new CustomError('USER_NOT_FOUND');
    logger.warning(`Usuario eliminado: ${id}`);
    return user;
  },

  async getCouriers() {
    return userRepository.findByRole(ROLES.COURIER);
  },

  async uploadDocument(userId, file, documentType, actor) {
    if (!file) throw new CustomError('FILE_REQUIRED');
    assertSelfOrStaff(actor, userId);

    const type = (documentType || 'identification').toLowerCase();
    if (!USER_DOCUMENT_TYPES.includes(type)) {
      throw new CustomError('INVALID_DOCUMENT_TYPE', `Tipo de documento inválido. Permitidos: ${USER_DOCUMENT_TYPES.join(', ')}`);
    }

    const user = await userRepository.findById(userId);
    if (!user) throw new CustomError('USER_NOT_FOUND');

    const docMetadata = {
      originalName: file.originalname,
      filename: file.filename,
      path: toStoredPath(file.path),
      mimetype: file.mimetype,
      size: file.size,
      documentType: type,
      uploadedBy: actor._id,
      uploadedAt: new Date()
    };

    const updatedUser = await userRepository.addDocument(userId, docMetadata);
    const savedDocument = updatedUser.documents[updatedUser.documents.length - 1];
    logger.info(`Documento cargado para usuario ${userId}: ${file.filename} (${type})`);

    return { user: updatedUser, document: savedDocument };
  },

  async getDocuments(userId, actor) {
    assertSelfOrStaff(actor, userId);
    const user = await userRepository.findById(userId);
    if (!user) throw new CustomError('USER_NOT_FOUND');
    return user.documents || [];
  }
};

module.exports = userService;
