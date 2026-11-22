'use strict';

const User = require('../models/user.model');

const userRepository = {
  // Obtener usuarios con filtros y paginación
  async findAll(filters = {}, pagination = {}) {
    const query = {};
    if (filters.role) query.role = filters.role;
    if (filters.status) query.status = filters.status;
    if (filters.search) {
      query.$or = [
        { name: { $regex: filters.search, $options: 'i' } },
        { lastName: { $regex: filters.search, $options: 'i' } },
        { email: { $regex: filters.search, $options: 'i' } }
      ];
    }

    const total = await User.countDocuments(query);
    const page = Math.max(1, parseInt(pagination.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(pagination.limit, 10) || 10));
    const skip = (page - 1) * limit;
    const totalPages = Math.ceil(total / limit) || 1;

    let mongoQuery = User.find(query).sort({ createdAt: -1 });
    if (pagination.page || pagination.limit) {
      const results = await mongoQuery.skip(skip).limit(limit);
      return {
        results,
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1
      };
    }

    const results = await mongoQuery;
    return results;
  },

  // Buscar por ID
  async findById(id) {
    return User.findById(id);
  },

  // Buscar por email (sin contraseña por defecto)
  async findByEmail(email) {
    return User.findOne({ email: email.toLowerCase() });
  },

  // Buscar por email incluyendo la contraseña (solo para login)
  async findByEmailWithPassword(email) {
    return User.findOne({ email: email.toLowerCase() }).select('+password');
  },

  // Crear usuario
  async create(userData) {
    const user = new User(userData);
    return user.save();
  },

  // Actualizar usuario
  async updateById(id, data) {
    return User.findByIdAndUpdate(id, data, { returnDocument: 'after', runValidators: true });
  },

  // Eliminar usuario
  async deleteById(id) {
    return User.findByIdAndDelete(id);
  },

  // Buscar usuarios por rol
  async findByRole(role) {
    return User.find({ role }).sort({ createdAt: -1 });
  },

  // Contar usuarios
  async count() {
    return User.countDocuments();
  },

  // Agregar documento a un usuario
  async addDocument(userId, docData) {
    return User.findByIdAndUpdate(
      userId,
      { $push: { documents: docData } },
      { returnDocument: 'after', runValidators: true }
    );
  }
};

module.exports = userRepository;
