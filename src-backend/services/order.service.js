'use strict';

const orderRepository = require('../repositories/order.repository');
const productRepository = require('../repositories/product.repository');
const deliveryRepository = require('../repositories/delivery.repository');
const CustomError = require('../errors/CustomError');
const { calculateTotals } = require('./pricing.service');
const { toStoredPath } = require('../config/multer.config');
const { isStaff, sameId, assertSelfOrStaff, assertValidObjectId } = require('../utils/access');
const {
  ORDER_STATUS,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TRANSITIONS,
  PAYMENT_METHODS,
  PAYMENT_STATUS,
  SHIPPING_METHODS,
  DELIVERY_STATUS,
  PRIORITY,
  PRODUCT_STATUS,
  ORDER_LIMITS,
  ORDER_RECEIPT_TYPES
} = require('../constants');
const logger = require('../logger/logger');

const PAYMENT_METHOD_VALUES = [...new Set(Object.values(PAYMENT_METHODS))];
const SHIPPING_METHOD_VALUES = [...new Set(Object.values(SHIPPING_METHODS))];

function pickStrings(source, keys, maxLength = 200) {
  const out = {};
  if (!source || typeof source !== 'object') return out;
  for (const key of keys) {
    if (source[key] !== undefined && source[key] !== null) {
      out[key] = String(source[key]).trim().slice(0, maxLength);
    }
  }
  return out;
}

// Agrupa ítems repetidos del mismo producto y valida cantidades
function normalizeItems(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new CustomError('EMPTY_ORDER');
  }
  if (items.length > ORDER_LIMITS.MAX_ITEMS) {
    throw new CustomError('VALIDATION_ERROR', `El pedido no puede tener más de ${ORDER_LIMITS.MAX_ITEMS} productos distintos.`);
  }

  const grouped = new Map();
  for (const item of items) {
    const productId = item && (item.productId || item.product);
    const qty = Number(item && item.qty);

    if (!Number.isInteger(qty) || qty <= 0 || qty > ORDER_LIMITS.MAX_QTY_PER_ITEM) {
      throw new CustomError('INVALID_QUANTITY', `La cantidad de cada producto debe ser un entero entre 1 y ${ORDER_LIMITS.MAX_QTY_PER_ITEM}.`);
    }
    assertValidObjectId(productId, 'productId');

    const key = String(productId);
    const prev = grouped.get(key);
    grouped.set(key, {
      productId: key,
      qty: (prev ? prev.qty : 0) + qty,
      size: (prev && prev.size) || (typeof item.size === 'string' ? item.size.slice(0, 20) : undefined)
    });
  }

  for (const entry of grouped.values()) {
    if (entry.qty > ORDER_LIMITS.MAX_QTY_PER_ITEM) {
      throw new CustomError('INVALID_QUANTITY', `La cantidad de cada producto no puede superar ${ORDER_LIMITS.MAX_QTY_PER_ITEM} unidades.`);
    }
  }
  return [...grouped.values()];
}

async function resolveOrder(identifier) {
  let order = null;
  if (/^[0-9a-fA-F]{24}$/.test(String(identifier))) {
    order = await orderRepository.findById(identifier);
  }
  if (!order) {
    order = await orderRepository.findByCode(identifier);
  }
  if (!order) throw new CustomError('ORDER_NOT_FOUND');
  return order;
}

function orderOwnerId(order) {
  if (!order.user) return null;
  return order.user._id ? order.user._id : order.user;
}

// Vista pública de seguimiento: sin datos personales del cliente
function toPublicTracking(order, delivery) {
  return {
    orderCode: order.orderCode,
    status: order.status,
    statusLabel: ORDER_STATUS_LABELS[order.status] || order.status,
    paymentStatus: order.paymentStatus,
    paymentMethod: order.paymentMethod,
    shippingMethod: order.shippingMethod,
    items: (order.items || []).map(i => ({
      name: i.name,
      brandName: i.brandName,
      size: i.size,
      qty: i.qty,
      price: i.price,
      imageFile: i.imageFile
    })),
    subtotal: order.subtotal,
    discount: order.discount,
    shippingCost: order.shippingCost,
    total: order.total,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    delivery: delivery
      ? {
          status: delivery.status,
          trackingCode: delivery.trackingCode,
          dispatchedAt: delivery.dispatchedAt,
          deliveredAt: delivery.deliveredAt
        }
      : null
  };
}

async function createWithUniqueCode(data, attempts = 3) {
  for (let i = 1; i <= attempts; i++) {
    try {
      return await orderRepository.create({ ...data });
    } catch (err) {
      const duplicatedCode = err && err.code === 11000 && err.keyPattern && err.keyPattern.orderCode;
      if (!duplicatedCode || i === attempts) throw err;
    }
  }
  return null;
}

const orderService = {
  async getAll(filters = {}, pagination = {}) {
    return orderRepository.findAll(filters, pagination);
  },

  async getById(id, actor) {
    const order = await orderRepository.findById(id);
    if (!order) throw new CustomError('ORDER_NOT_FOUND');
    assertSelfOrStaff(actor, orderOwnerId(order));
    return order;
  },

  // El dueño y el staff ven el pedido completo; el resto, solo el seguimiento
  async getByCode(code, actor) {
    const order = await orderRepository.findByCode(code);
    if (!order) throw new CustomError('ORDER_NOT_FOUND');

    if (actor && (isStaff(actor) || sameId(actor._id, orderOwnerId(order)))) {
      return order;
    }
    const delivery = await deliveryRepository.findByOrderId(order._id);
    return toPublicTracking(order, delivery);
  },

  async getByUser(userId, pagination = {}) {
    return orderRepository.findByUserId(userId, pagination);
  },

  async create(orderData, actor = null) {
    const { paymentMethod, shippingMethod, notes } = orderData;

    if (!PAYMENT_METHOD_VALUES.includes(paymentMethod)) {
      throw new CustomError('VALIDATION_ERROR', `Método de pago inválido. Permitidos: ${PAYMENT_METHOD_VALUES.join(', ')}.`);
    }
    if (!SHIPPING_METHOD_VALUES.includes(shippingMethod)) {
      throw new CustomError('VALIDATION_ERROR', `Método de envío inválido. Permitidos: ${SHIPPING_METHOD_VALUES.join(', ')}.`);
    }

    const requested = normalizeItems(orderData.items);

    // Se guarda nombre y precio del momento de la compra
    const processedItems = [];
    for (const item of requested) {
      const product = await productRepository.findById(item.productId);
      if (!product) {
        throw new CustomError('PRODUCT_NOT_FOUND', `Producto con ID ${item.productId} no encontrado.`);
      }
      if (product.status === PRODUCT_STATUS.INACTIVE) {
        throw new CustomError('PRODUCT_NOT_AVAILABLE', `"${product.name}" no está disponible para la venta.`);
      }
      if (product.stock < item.qty) {
        throw new CustomError('INSUFFICIENT_STOCK', `Stock insuficiente para "${product.name}". Solicitado: ${item.qty}, Disponible: ${product.stock}`);
      }
      processedItems.push({
        product: product._id,
        name: product.name,
        brandName: product.brand || '',
        sku: product.sku || '',
        size: item.size || (product.sizes && product.sizes[0]) || '100ml',
        price: Number(product.price),
        qty: item.qty,
        imageFile: product.imageFile || ''
      });
    }

    // Si falla un producto se devuelve lo ya reservado
    const reserved = [];
    try {
      for (const item of processedItems) {
        const updated = await productRepository.reserveStock(item.product, item.qty);
        if (!updated) {
          throw new CustomError('INSUFFICIENT_STOCK', `Stock insuficiente para "${item.name}". Otro cliente acaba de comprar las últimas unidades.`);
        }
        reserved.push(item);
      }
    } catch (err) {
      await Promise.all(reserved.map(r => productRepository.releaseStock(r.product, r.qty)));
      throw err;
    }

    const totals = calculateTotals(processedItems, paymentMethod, shippingMethod);
    const customerSnapshot = pickStrings(orderData.customerSnapshot, ['name', 'email', 'phone', 'dni']);
    if (actor && !customerSnapshot.email) {
      customerSnapshot.name = customerSnapshot.name || `${actor.name} ${actor.lastName}`.trim();
      customerSnapshot.email = actor.email;
      customerSnapshot.phone = customerSnapshot.phone || actor.phone || '';
    }
    const deliveryAddress = pickStrings(orderData.deliveryAddress, ['name', 'street', 'city', 'province', 'postalCode', 'phone']);

    let newOrder;
    try {
      newOrder = await createWithUniqueCode({
        user: actor ? actor._id : null,
        customerSnapshot,
        items: processedItems,
        ...totals,
        paymentMethod,
        paymentStatus: paymentMethod === PAYMENT_METHODS.CASH ? PAYMENT_STATUS.PENDING : PAYMENT_STATUS.PAID,
        shippingMethod,
        deliveryAddress,
        status: ORDER_STATUS.PENDING,
        notes: typeof notes === 'string' ? notes.slice(0, 500) : ''
      });
    } catch (err) {
      await Promise.all(processedItems.map(r => productRepository.releaseStock(r.product, r.qty)));
      throw err;
    }

    logger.info(`Pedido creado: ${newOrder.orderCode} (Total: $${newOrder.total}, ítems: ${processedItems.length})`);

    // Los envíos a domicilio generan su entrega
    if (shippingMethod !== SHIPPING_METHODS.PICKUP) {
      try {
        await deliveryRepository.create({
          order: newOrder._id,
          courier: null,
          shippingMethod,
          address: deliveryAddress,
          status: DELIVERY_STATUS.PENDING,
          priority: shippingMethod === SHIPPING_METHODS.EXPRESS ? PRIORITY.HIGH : PRIORITY.NORMAL,
          notes: newOrder.notes
        });
      } catch (err) {
        logger.warning(`No se pudo crear automáticamente la entrega del pedido ${newOrder.orderCode}: ${err.message}`);
      }
    }

    return newOrder;
  },

  async updateStatus(id, newStatus) {
    if (!Object.values(ORDER_STATUS).includes(newStatus)) {
      throw new CustomError('INVALID_ORDER_STATUS', `El estado "${newStatus}" no es válido. Permitidos: ${Object.values(ORDER_STATUS).join(', ')}.`);
    }

    const order = await orderRepository.findRawById(id);
    if (!order) throw new CustomError('ORDER_NOT_FOUND');

    const allowed = ORDER_STATUS_TRANSITIONS[order.status] || [];
    if (!allowed.includes(newStatus)) {
      throw new CustomError(
        'INVALID_STATUS_TRANSITION',
        `No se puede pasar un pedido de "${order.status}" a "${newStatus}". Siguientes estados permitidos: ${allowed.join(', ') || 'ninguno'}.`
      );
    }

    const updates = { status: newStatus };
    if (newStatus === ORDER_STATUS.PAID) {
      updates.paymentStatus = PAYMENT_STATUS.PAID;
    }

    const updated = await orderRepository.updateStatusIfCurrent(id, order.status, updates);
    if (!updated) {
      throw new CustomError('INVALID_STATUS_TRANSITION', 'El pedido fue modificado por otra operación. Volvé a consultarlo.');
    }

    if (newStatus === ORDER_STATUS.CANCELLED) {
      // Reponer stock y cancelar las entregas que todavía no salieron
      await Promise.all(order.items.map(item => productRepository.releaseStock(item.product, item.qty)));
      await deliveryRepository.updateManyByOrder(
        order._id,
        { status: { $in: [DELIVERY_STATUS.PENDING, DELIVERY_STATUS.ASSIGNED, DELIVERY_STATUS.FAILED] } },
        { status: DELIVERY_STATUS.CANCELLED }
      );
      logger.info(`Pedido cancelado ${order.orderCode}: stock restituido.`);
    }

    logger.info(`Estado del pedido ${order.orderCode} actualizado: ${order.status} → ${newStatus}`);
    return orderRepository.findById(id);
  },

  async uploadReceipt(orderIdentifier, file, documentType, actor = null) {
    if (!file) throw new CustomError('FILE_REQUIRED');

    const order = await resolveOrder(orderIdentifier);

    // Pedido de un cliente registrado: solo el dueño o el personal.
    // Pedido de invitado: se permite con el ID o el código del pedido.
    const ownerId = orderOwnerId(order);
    if (ownerId) assertSelfOrStaff(actor, ownerId);

    const type = (documentType || 'payment_receipt').toLowerCase();
    if (!ORDER_RECEIPT_TYPES.includes(type)) {
      throw new CustomError('INVALID_DOCUMENT_TYPE', `Tipo de comprobante inválido. Permitidos: ${ORDER_RECEIPT_TYPES.join(', ')}.`);
    }
    if (order.status === ORDER_STATUS.CANCELLED) {
      throw new CustomError('INVALID_ORDER_STATUS', 'No se pueden cargar comprobantes en un pedido cancelado.');
    }

    const receiptMetadata = {
      originalName: file.originalname,
      filename: file.filename,
      path: toStoredPath(file.path),
      mimetype: file.mimetype,
      size: file.size,
      documentType: type,
      uploadedBy: actor ? actor._id : null,
      uploadedAt: new Date()
    };

    const updatedOrder = await orderRepository.addReceipt(order._id, receiptMetadata);
    const savedReceipt = updatedOrder.receipts[updatedOrder.receipts.length - 1];
    logger.info(`Comprobante cargado para pedido ${order.orderCode}: ${file.filename}`);

    return {
      order: { _id: updatedOrder._id, orderCode: updatedOrder.orderCode, status: updatedOrder.status, receiptsCount: updatedOrder.receipts.length },
      receipt: savedReceipt
    };
  },

  async getReceipts(orderIdentifier, actor) {
    const order = await resolveOrder(orderIdentifier);
    assertSelfOrStaff(actor, orderOwnerId(order));
    return order.receipts || [];
  }
};

module.exports = orderService;
