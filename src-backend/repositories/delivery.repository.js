'use strict';

const Delivery = require('../models/delivery.model');
const { parsePagination, buildPage } = require('../utils/pagination');

const deliveryRepository = {
  async findAll(filters = {}, pagination = {}) {
    const query = {};
    if (filters.status) query.status = filters.status;
    if (filters.courier) query.courier = filters.courier;
    if (filters.shippingMethod) query.shippingMethod = filters.shippingMethod;

    const pageInfo = parsePagination(pagination);
    const [total, results] = await Promise.all([
      Delivery.countDocuments(query),
      Delivery.find(query)
        .populate('order', 'orderCode status total')
        .populate('courier', 'name lastName email phone')
        .sort({ createdAt: -1 })
        .skip(pageInfo.skip)
        .limit(pageInfo.limit)
    ]);
    return buildPage(results, total, pageInfo);
  },

  async findById(id) {
    return Delivery.findById(id)
      .populate('order', 'orderCode status total customerSnapshot deliveryAddress user')
      .populate('courier', 'name lastName email phone');
  },

  // Sin populate: respuesta liviana tras una actualización
  async findRawById(id) {
    return Delivery.findById(id);
  },

  async findByOrderId(orderId) {
    return Delivery.findOne({ order: orderId })
      .populate('order', 'orderCode status user')
      .populate('courier', 'name lastName email phone');
  },

  async create(data) {
    const delivery = new Delivery(data);
    return delivery.save();
  },

  async updateById(id, data) {
    return Delivery.findByIdAndUpdate(id, data, { returnDocument: 'after', runValidators: true });
  },

  async updateManyByOrder(orderId, filter, data) {
    return Delivery.updateMany({ order: orderId, ...filter }, data);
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
