'use strict';

const config = require('../config/env.config');
const { PAYMENT_METHODS, SHIPPING_METHODS, SHIPPING_COSTS } = require('../constants');

// Descuento por transferencia y envío Andreani gratis desde FREE_SHIPPING_THRESHOLD
function calculateTotals(items, paymentMethod, shippingMethod) {
  const subtotal = items.reduce((acc, item) => acc + Number(item.price) * Number(item.qty), 0);

  const discount = paymentMethod === PAYMENT_METHODS.TRANSFER
    ? Math.round(subtotal * (config.transferDiscountPercent / 100))
    : 0;

  let shippingCost = SHIPPING_COSTS[shippingMethod] || 0;
  if (shippingMethod === SHIPPING_METHODS.STANDARD && subtotal >= config.freeShippingThreshold) {
    shippingCost = 0;
  }

  const total = Math.max(0, subtotal - discount + shippingCost);
  return { subtotal, discount, shippingCost, total };
}

module.exports = { calculateTotals };
