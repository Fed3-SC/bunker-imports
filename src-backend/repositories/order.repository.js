'use strict';

const Order = require('../models/order.model');

const orderRepository = {
  async findAll(filters = {}, pagination = {}) {
    const query = {};
    if (filters.status) query.status = filters.status;
    if (filters.user) query.user = filters.user;
    if (filters.paymentMethod) query.paymentMethod = filters.paymentMethod;

    const total = await Order.countDocuments(query);
    const page = Math.max(1, parseInt(pagination.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(pagination.limit, 10) || 10));
    const skip = (page - 1) * limit;
    const totalPages = Math.ceil(total / limit) || 1;

    let mongoQuery = Order.find(query)
      .populate('user', 'name lastName email')
      .populate('items.product', 'name slug imageFile')
      .sort({ createdAt: -1 });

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

  async findById(id) {
    return Order.findById(id)
      .populate('user', 'name lastName email phone')
      .populate('items.product', 'name slug imageFile brand');
  },

  async findByCode(orderCode) {
    return Order.findOne({ orderCode })
      .populate('user', 'name lastName email');
  },

  async create(data) {
    const order = new Order(data);
    return order.save();
  },

  async updateById(id, data) {
    return Order.findByIdAndUpdate(id, data, { returnDocument: 'after', runValidators: true });
  },

  async count() {
    return Order.countDocuments();
  },

  async findByUserId(userId) {
    return Order.find({ user: userId }).sort({ createdAt: -1 });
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
