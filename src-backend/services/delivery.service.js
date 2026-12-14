'use strict';

const deliveryRepository = require('../repositories/delivery.repository');
const orderRepository = require('../repositories/order.repository');
const userRepository = require('../repositories/user.repository');
const CustomError = require('../errors/CustomError');
const { toStoredPath } = require('../config/multer.config');
const { isStaff, sameId, assertValidObjectId } = require('../utils/access');
const {
  DELIVERY_STATUS,
  DELIVERY_STATUS_TRANSITIONS,
  ORDER_STATUS,
  PRIORITY,
  ROLES,
  USER_STATUS,
  SHIPPING_METHODS,
  DELIVERY_RECEIPT_TYPES
} = require('../constants');
const logger = require('../logger/logger');

const SHIPPABLE_METHODS = [SHIPPING_METHODS.STANDARD, SHIPPING_METHODS.EXPRESS];

// Staff: todas. Repartidor: las suyas. Cliente: las de sus pedidos.
function assertCanView(actor, delivery) {
  if (!actor) throw new CustomError('UNAUTHORIZED');
  if (isStaff(actor)) return;
  if (actor.role === ROLES.COURIER && delivery.courier && sameId(actor._id, delivery.courier)) return;
  const orderUser = delivery.order && delivery.order.user;
  if (orderUser && sameId(actor._id, orderUser)) return;
  throw new CustomError('FORBIDDEN');
}

function assertCanOperate(actor, delivery) {
  if (isStaff(actor)) return;
  if (actor && actor.role === ROLES.COURIER && delivery.courier && sameId(actor._id, delivery.courier)) return;
  throw new CustomError('FORBIDDEN', 'Solo el repartidor asignado o el personal de la tienda pueden operar esta entrega.');
}

async function findCourierOrFail(courierId) {
  assertValidObjectId(courierId, 'courierId');
  const courier = await userRepository.findById(courierId);
  if (!courier || courier.role !== ROLES.COURIER || courier.status !== USER_STATUS.ACTIVE) {
    throw new CustomError('INVALID_COURIER');
  }
  return courier;
}

// Mantiene el pedido coherente con el avance de la entrega
async function syncOrderWithDelivery(orderId, deliveryStatus) {
  const order = await orderRepository.findRawById(orderId);
  if (!order) return;

  if (deliveryStatus === DELIVERY_STATUS.IN_TRANSIT && order.status === ORDER_STATUS.READY) {
    await orderRepository.updateStatusIfCurrent(order._id, ORDER_STATUS.READY, { status: ORDER_STATUS.SHIPPED });
    logger.info(`Pedido ${order.orderCode} marcado como enviado al despacharse la entrega.`);
  }
  if (deliveryStatus === DELIVERY_STATUS.DELIVERED && [ORDER_STATUS.READY, ORDER_STATUS.SHIPPED].includes(order.status)) {
    await orderRepository.updateStatusIfCurrent(order._id, order.status, { status: ORDER_STATUS.DELIVERED });
    logger.info(`Pedido ${order.orderCode} marcado como entregado.`);
  }
}

const deliveryService = {
  async getAll(filters = {}, pagination = {}, actor = null) {
    const effective = { ...filters };
    // Un repartidor solo lista las entregas asignadas a él
    if (actor && actor.role === ROLES.COURIER) {
      effective.courier = actor._id;
    }
    return deliveryRepository.findAll(effective, pagination);
  },

  async getById(id, actor) {
    const delivery = await deliveryRepository.findById(id);
    if (!delivery) throw new CustomError('DELIVERY_NOT_FOUND');
    assertCanView(actor, delivery);
    return delivery;
  },

  async getByOrderId(orderId, actor) {
    assertValidObjectId(orderId, 'orderId');
    const delivery = await deliveryRepository.findByOrderId(orderId);
    if (!delivery) throw new CustomError('DELIVERY_NOT_FOUND');
    assertCanView(actor, delivery);
    return delivery;
  },

  async create(data = {}) {
    const { order: orderId, courier: courierId, shippingMethod, address, priority, notes } = data;

    assertValidObjectId(orderId, 'order');
    const order = await orderRepository.findRawById(orderId);
    if (!order) {
      throw new CustomError('ORDER_NOT_FOUND', `El pedido asociado ${orderId} no existe.`);
    }
    if (order.status === ORDER_STATUS.CANCELLED || order.status === ORDER_STATUS.DELIVERED) {
      throw new CustomError('INVALID_ORDER_STATUS', `No se puede crear una entrega para un pedido en estado "${order.status}".`);
    }

    const method = shippingMethod || order.shippingMethod;
    if (!SHIPPABLE_METHODS.includes(method)) {
      throw new CustomError('VALIDATION_ERROR', `Método de envío inválido para una entrega. Permitidos: ${SHIPPABLE_METHODS.join(', ')}.`);
    }
    if (priority && !Object.values(PRIORITY).includes(priority)) {
      throw new CustomError('VALIDATION_ERROR', `Prioridad inválida. Permitidas: ${Object.values(PRIORITY).join(', ')}.`);
    }

    const existing = await deliveryRepository.findByOrderId(orderId);
    if (existing && existing.status !== DELIVERY_STATUS.CANCELLED) {
      throw new CustomError('DUPLICATE_KEY', `El pedido ${order.orderCode} ya tiene una entrega activa.`);
    }

    if (courierId) await findCourierOrFail(courierId);

    const delivery = await deliveryRepository.create({
      order: orderId,
      courier: courierId || null,
      shippingMethod: method,
      address: address || order.deliveryAddress,
      priority: priority || PRIORITY.NORMAL,
      notes: typeof notes === 'string' ? notes.slice(0, 500) : '',
      status: courierId ? DELIVERY_STATUS.ASSIGNED : DELIVERY_STATUS.PENDING,
      assignedAt: courierId ? new Date() : null
    });

    logger.info(`Entrega creada para pedido ${order.orderCode} (ID: ${delivery._id})`);
    return delivery;
  },

  async assignCourier(deliveryId, courierId) {
    const delivery = await deliveryRepository.findById(deliveryId);
    if (!delivery) throw new CustomError('DELIVERY_NOT_FOUND');

    const assignable = [DELIVERY_STATUS.PENDING, DELIVERY_STATUS.ASSIGNED, DELIVERY_STATUS.FAILED];
    if (!assignable.includes(delivery.status)) {
      throw new CustomError('INVALID_STATUS_TRANSITION', `No se puede asignar repartidor a una entrega en estado "${delivery.status}".`);
    }

    const courier = await findCourierOrFail(courierId);

    // Si no tenía código de seguimiento, el modelo lo genera al guardar
    delivery.courier = courier._id;
    delivery.status = DELIVERY_STATUS.ASSIGNED;
    delivery.assignedAt = new Date();
    await delivery.save();

    logger.info(`Repartidor ${courier._id} asignado a la entrega ${deliveryId}`);
    return deliveryRepository.findRawById(deliveryId);
  },

  async updateStatus(deliveryId, newStatus, actor) {
    if (!Object.values(DELIVERY_STATUS).includes(newStatus)) {
      throw new CustomError('INVALID_DELIVERY_STATUS', `El estado "${newStatus}" no es válido. Permitidos: ${Object.values(DELIVERY_STATUS).join(', ')}.`);
    }

    const delivery = await deliveryRepository.findById(deliveryId);
    if (!delivery) throw new CustomError('DELIVERY_NOT_FOUND');
    assertCanOperate(actor, delivery);

    const allowed = DELIVERY_STATUS_TRANSITIONS[delivery.status] || [];
    if (!allowed.includes(newStatus)) {
      throw new CustomError(
        'INVALID_STATUS_TRANSITION',
        `No se puede pasar una entrega de "${delivery.status}" a "${newStatus}". Siguientes estados permitidos: ${allowed.join(', ') || 'ninguno'}.`
      );
    }

    const needsCourier = [DELIVERY_STATUS.ASSIGNED, DELIVERY_STATUS.PICKED_UP, DELIVERY_STATUS.IN_TRANSIT, DELIVERY_STATUS.DELIVERED];
    if (needsCourier.includes(newStatus) && !delivery.courier) {
      throw new CustomError('INVALID_COURIER', 'La entrega necesita un repartidor asignado para avanzar a ese estado.');
    }

    const updates = { status: newStatus };
    if (newStatus === DELIVERY_STATUS.IN_TRANSIT && !delivery.dispatchedAt) updates.dispatchedAt = new Date();
    if (newStatus === DELIVERY_STATUS.DELIVERED) updates.deliveredAt = new Date();
    if (newStatus === DELIVERY_STATUS.PENDING) {
      updates.courier = null;
      updates.assignedAt = null;
    }

    const updated = await deliveryRepository.updateById(deliveryId, updates);
    const orderId = delivery.order && delivery.order._id ? delivery.order._id : delivery.order;
    await syncOrderWithDelivery(orderId, newStatus);

    logger.info(`Entrega ${deliveryId}: ${delivery.status} → ${newStatus}`);
    return updated;
  },

  async uploadReceipt(deliveryId, file, documentType, actor) {
    if (!file) throw new CustomError('FILE_REQUIRED');

    const delivery = await deliveryRepository.findById(deliveryId);
    if (!delivery) throw new CustomError('DELIVERY_NOT_FOUND');
    assertCanOperate(actor, delivery);

    const type = (documentType || 'delivery_receipt').toLowerCase();
    if (!DELIVERY_RECEIPT_TYPES.includes(type)) {
      throw new CustomError('INVALID_DOCUMENT_TYPE', `Tipo de comprobante inválido. Permitidos: ${DELIVERY_RECEIPT_TYPES.join(', ')}.`);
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

    const updatedDelivery = await deliveryRepository.addReceipt(deliveryId, receiptMetadata);
    const savedReceipt = updatedDelivery.receipts[updatedDelivery.receipts.length - 1];
    logger.info(`Comprobante de entrega registrado para ${delivery.trackingCode || deliveryId}: ${file.filename}`);

    return { delivery: updatedDelivery, receipt: savedReceipt };
  },

  async getReceipts(deliveryId, actor) {
    const delivery = await deliveryRepository.findById(deliveryId);
    if (!delivery) throw new CustomError('DELIVERY_NOT_FOUND');
    assertCanView(actor, delivery);
    return delivery.receipts || [];
  }
};

module.exports = deliveryService;
