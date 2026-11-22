'use strict';

const Delivery = require('../models/delivery.model');

const deliveryRepository = {
  async findAll(filters = {}, pagination = {}) {
    const query = {};
    if (filters.status) query.status = filters.status;
    if (filters.courier) query.courier = filters.courier;
    if (filters.shippingMethod) query.shippingMethod = filters.shippingMethod;

    const total = await Delivery.countDocuments(query);
    const page = Math.max(1, parseInt(pagination.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(pagination.limit, 10) || 10));
    const skip = (page - 1) * limit;
    const totalPages = Math.ceil(total / limit) || 1;

    let mongoQuery = Delivery.find(query)
      .populate('order', 'orderCode status total')
      .populate('courier', 'name lastName email phone')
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
    return Delivery.findById(id)
      .populate('order', 'orderCode status total customerSnapshot deliveryAddress')
      .populate('courier', 'name lastName email phone');
  },

  async findByOrderId(orderId) {
    return Delivery.findOne({ order: orderId })
      .populate('order', 'orderCode status')
      .populate('courier', 'name lastName email phone');
  },

  async create(data) {
    const delivery = new Delivery(data);
    return delivery.save();
  },

  async updateById(id, data) {
    return Delivery.findByIdAndUpdate(id, data, { returnDocument: 'after', runValidators: true });
  },

  async count() {
    return Delivery.countDocuments();
  },

  async addReceipt(deliveryId, receiptData) {
    return Delivery.findByIdAndUpdate(
      deliveryId,
      { $push: { receipts: receiptData } },
      { returnDocument: 'after', runValidators: true }
    );
  }
};

module.exports = deliveryRepository;
