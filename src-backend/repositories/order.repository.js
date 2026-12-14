'use strict';

const Order = require('../models/order.model');
const { parsePagination, buildPage } = require('../utils/pagination');

const orderRepository = {
  async findAll(filters = {}, pagination = {}) {
    const query = {};
    if (filters.status) query.status = filters.status;
    if (filters.user) query.user = filters.user;
    if (filters.paymentMethod) query.paymentMethod = filters.paymentMethod;

    const pageInfo = parsePagination(pagination);
    const [total, results] = await Promise.all([
      Order.countDocuments(query),
      Order.find(query)
        .populate('user', 'name lastName email')
        .populate('items.product', 'name slug imageFile')
        .sort({ createdAt: -1 })
        .skip(pageInfo.skip)
        .limit(pageInfo.limit)
    ]);
    return buildPage(results, total, pageInfo);
  },

  async findById(id) {
    return Order.findById(id)
      .populate('user', 'name lastName email phone')
      .populate('items.product', 'name slug imageFile brand');
  },

  // Sin populate: se usa para validaciones internas
  async findRawById(id) {
    return Order.findById(id);
  },

  async findByCode(orderCode) {
    return Order.findOne({ orderCode: String(orderCode).toUpperCase() })
      .populate('user', 'name lastName email');
  },

  async create(data) {
    const order = new Order(data);
    return order.save();
  },

  async updateById(id, data) {
    return Order.findByIdAndUpdate(id, data, { returnDocument: 'after', runValidators: true });
  },

  // Solo actualiza si nadie cambió el estado mientras tanto
  async updateStatusIfCurrent(id, currentStatus, updates) {
    return Order.findOneAndUpdate(
      { _id: id, status: currentStatus },
      updates,
      { returnDocument: 'after', runValidators: true }
    );
  },

  async count() {
    return Order.countDocuments();
  },

  async findByUserId(userId, pagination = {}) {
    return this.findAll({ user: userId }, pagination);
  },

  async addReceipt(orderId, receiptData) {
    return Order.findByIdAndUpdate(
      orderId,
      { $push: { receipts: receiptData } },
      { returnDocument: 'after', runValidators: true }
    );
  }
};

module.exports = orderRepository;
