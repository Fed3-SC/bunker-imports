'use strict';

const mongoose = require('mongoose');
const { DELIVERY_STATUS, PRIORITY, SHIPPING_METHODS } = require('../constants');

const deliveryReceiptSchema = new mongoose.Schema({
  originalName: { type: String, required: true },
  filename: { type: String, required: true },
  path: { type: String, required: true },
  mimetype: { type: String, required: true },
  size: { type: Number, required: true },
  documentType: { type: String, default: 'delivery_receipt' },
  uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  uploadedAt: { type: Date, default: Date.now }
}, { _id: true });

const deliverySchema = new mongoose.Schema({
  order: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order',
    required: [true, 'El pedido es requerido']
  },
  courier: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
    // Solo usuarios con rol COURIER - se valida en el Service
  },
  shippingMethod: {
    type: String,
    enum: Object.values(SHIPPING_METHODS),
    required: true
  },
  address: {
    street: String,
    city: String,
    province: String,
    postalCode: String
  },
  status: {
    type: String,
    enum: Object.values(DELIVERY_STATUS),
    default: DELIVERY_STATUS.PENDING
  },
  priority: {
    type: String,
    enum: Object.values(PRIORITY),
    default: PRIORITY.NORMAL
  },
  trackingCode: {
    type: String,
    default: null
  },
  assignedAt: { type: Date, default: null },
  dispatchedAt: { type: Date, default: null },
  deliveredAt: { type: Date, default: null },
  receipts: { type: [deliveryReceiptSchema], default: [] },
  notes: { type: String, default: '' }
}, {
  timestamps: true
});

// Una entrega por pedido; búsquedas por repartidor y por código de seguimiento
deliverySchema.index({ order: 1 });
deliverySchema.index({ courier: 1, status: 1 });
deliverySchema.index({ trackingCode: 1 }, { unique: true, partialFilterExpression: { trackingCode: { $type: 'string' } } });

// El código de seguimiento se genera al asignar repartidor
deliverySchema.pre('save', function () {
  if (this.courier && !this.trackingCode) {
    const rand = Math.floor(10000000 + Math.random() * 90000000);
    this.trackingCode = `AND-${rand}AR`;
  }
});

const Delivery = mongoose.model('Delivery', deliverySchema);
module.exports = Delivery;
