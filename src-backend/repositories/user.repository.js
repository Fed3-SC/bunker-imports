'use strict';

const User = require('../models/user.model');
const { PAGINATION } = require('../constants');
const { parsePagination, buildPage, escapeRegex } = require('../utils/pagination');

const userRepository = {
  async findAll(filters = {}, pagination = {}) {
    const query = {};
    if (filters.role) query.role = filters.role;
    if (filters.status) query.status = filters.status;
    if (filters.search) {
      const q = new RegExp(escapeRegex(String(filters.search).slice(0, 100)), 'i');
      query.$or = [{ name: q }, { lastName: q }, { email: q }];
    }

    const pageInfo = parsePagination(pagination);
    const [total, results] = await Promise.all([
      User.countDocuments(query),
      User.find(query).sort({ createdAt: -1 }).skip(pageInfo.skip).limit(pageInfo.limit)
    ]);
    return buildPage(results, total, pageInfo);
  },

  async findById(id) {
    return User.findById(id);
  },

  async findByEmail(email) {
    return User.findOne({ email: String(email).toLowerCase().trim() });
  },

  // Incluye la contraseña (solo para login)
  async findByEmailWithPassword(email) {
    return User.findOne({ email: String(email).toLowerCase().trim() }).select('+password');
  },

  async create(userData) {
    const user = new User(userData);
    return user.save();
  },

  async updateById(id, data) {
    return User.findByIdAndUpdate(id, data, { returnDocument: 'after', runValidators: true });
  },

  async deleteById(id) {
    return User.findByIdAndDelete(id);
  },

  // Usuarios por rol (ej. repartidores) con tope máximo
  async findByRole(role, limit = PAGINATION.MAX_LIMIT) {
    return User.find({ role }).sort({ createdAt: -1 }).limit(Math.min(limit, PAGINATION.MAX_LIMIT));
  },

  async count() {
    return User.countDocuments();
  },

  async addDocument(userId, docData) {
    return User.findByIdAndUpdate(
      userId,
      { $push: { documents: docData } },
      { returnDocument: 'after', runValidators: true }
    );
  }
};

module.exports = userRepository;
